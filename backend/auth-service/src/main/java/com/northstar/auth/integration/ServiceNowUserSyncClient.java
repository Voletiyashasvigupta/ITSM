package com.northstar.auth.integration;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Client for synchronizing registered and updated portal users with ServiceNow.
 *
 * <p>Authenticates service-to-service calls to {@code servicenow-integration} using
 * short-lived HS256 service JWTs signed by {@link JwtEncoder}.
 */
@Component
public class ServiceNowUserSyncClient {
    private static final Logger log = LoggerFactory.getLogger(ServiceNowUserSyncClient.class);
    private final RestClient restClient;
    private final JwtEncoder jwtEncoder;
    private final String issuer;
    private final String audience;

    /**
     * Constructs a ServiceNowUserSyncClient with JWT signing support for service-to-service calls.
     */
    @Autowired
    public ServiceNowUserSyncClient(
            @Value("${SERVICENOW_INTEGRATION_URL:http://servicenow-integration:8089/integration}") String baseUrl,
            JwtEncoder jwtEncoder,
            @Value("${security.jwt.issuer:northstar-auth}") String issuer,
            @Value("${security.jwt.audience:northstar-portal}") String audience) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(15));
        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(factory)
                .build();
        this.jwtEncoder = jwtEncoder;
        this.issuer = issuer;
        this.audience = audience;
    }

    /**
     * Backward-compatible constructor for unit tests without a JwtEncoder.
     */
    public ServiceNowUserSyncClient(String baseUrl) {
        this(baseUrl, null, "northstar-auth", "northstar-portal");
    }

    /**
     * Generates a short-lived internal service JWT for authenticating requests to servicenow-integration.
     */
    private String buildServiceToken() {
        if (jwtEncoder == null) {
            return null;
        }
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(issuer)
                .audience(List.of(audience))
                .issuedAt(now)
                .expiresAt(now.plus(2, ChronoUnit.MINUTES))
                .subject("auth-service")
                .claim("username", "auth-service")
                .claim("roles", List.of("INTERNAL_SERVICE"))
                .build();
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).keyId("northstar-hs256").build();
        return jwtEncoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }

    /**
     * Retrieves user identity, group memberships, and effective roles directly from ServiceNow.
     */
    public Map<String, Object> getUserIdentity(String identifier) {
        if (identifier == null || identifier.isBlank()) return Collections.emptyMap();
        try {
            String token = buildServiceToken();
            var spec = restClient.get()
                    .uri("/users/{identifier}/identity", identifier.trim());
            if (token != null) {
                spec = spec.header("Authorization", "Bearer " + token);
            }
            Map<String, Object> body = spec.retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
            return body != null ? body : Collections.emptyMap();
        } catch (Exception ex) {
            log.warn("Could not retrieve ServiceNow identity for {}: {}", identifier, ex.getMessage());
            return Collections.emptyMap();
        }
    }

    /**
     * Synchronously provisions or updates a user in ServiceNow {@code sys_user} and group/role tables,
     * returning the mapped ServiceNow {@code userSysId} and sync status.
     */
    public Map<String, Object> syncUser(
            String username,
            String fullName,
            String email,
            String employeeId,
            String role,
            String orgGroup,
            String managerUsername) {
        try {
            Map<String, Object> payload = new HashMap<>();
            payload.put("username", username);
            payload.put("fullName", fullName != null ? fullName : username);
            payload.put("email", email != null ? email : "");
            payload.put("employeeId", employeeId != null ? employeeId : "");
            payload.put("role", role != null ? role : "EMPLOYEE");
            payload.put("orgGroup", orgGroup != null ? orgGroup : "GENERAL");
            payload.put("managerUsername", managerUsername != null ? managerUsername : "");

            String token = buildServiceToken();
            var spec = restClient.post()
                    .uri("/users")
                    .contentType(MediaType.APPLICATION_JSON);
            if (token != null) {
                spec = spec.header("Authorization", "Bearer " + token);
            }
            Map<String, Object> resp = spec
                    .body(payload)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
            log.info("ServiceNow user sync succeeded for {}: {}", username, resp);
            return resp != null ? resp : Collections.emptyMap();
        } catch (Exception ex) {
            log.warn("Could not sync user {} to ServiceNow: {}", username, ex.getMessage());
            return Map.of("status", "FAILED", "error", ex.getMessage() != null ? ex.getMessage() : "Sync failed");
        }
    }

    /**
     * Asynchronously provisions a registered or updated user in ServiceNow sys_user and sys_user_grmember.
     */
    public void syncUserAsync(String username, String fullName, String email, String orgGroup, String managerUsername) {
        CompletableFuture.runAsync(() -> syncUser(username, fullName, email, null, "EMPLOYEE", orgGroup, managerUsername));
    }
}
