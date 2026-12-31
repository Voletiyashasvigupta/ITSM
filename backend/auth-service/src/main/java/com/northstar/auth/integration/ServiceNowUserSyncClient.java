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
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientResponseException;

/**
 * Client for synchronizing registered and updated portal users with ServiceNow.
 *
 * <p>Authenticates service-to-service calls to {@code servicenow-integration} using
 * short-lived HS256 service JWTs signed by {@link JwtEncoder}.
 */
@Component
public class ServiceNowUserSyncClient {
    private static final Logger log = LoggerFactory.getLogger(ServiceNowUserSyncClient.class);
    private static final int MAX_TRANSIENT_ATTEMPTS = 3;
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

    ServiceNowUserSyncClient(RestClient restClient) {
        this.restClient = restClient;
        this.jwtEncoder = null;
        this.issuer = "northstar-auth";
        this.audience = "northstar-portal";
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
        return syncUser(username, fullName, email, employeeId, role, orgGroup, managerUsername, null);
    }

    /**
     * Synchronously provisions or updates a user in ServiceNow {@code sys_user} and group/role tables,
     * optionally passing the user's password during initial registration (never logged).
     */
    public Map<String, Object> syncUser(
            String username,
            String fullName,
            String email,
            String employeeId,
            String role,
            String orgGroup,
            String managerUsername,
            String password) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("username", username);
        payload.put("fullName", fullName != null ? fullName : username);
        payload.put("email", email != null ? email : "");
        payload.put("employeeId", employeeId != null ? employeeId : "");
        payload.put("role", role != null ? role : "EMPLOYEE");
        payload.put("orgGroup", orgGroup != null ? orgGroup : "GENERAL");
        payload.put("managerUsername", managerUsername != null ? managerUsername : "");
        if (password != null && !password.isBlank()) {
            payload.put("password", password);
        }

        String token = buildServiceToken();
        for (int attempt = 1; attempt <= MAX_TRANSIENT_ATTEMPTS; attempt++) {
            try {
                var spec = restClient.post()
                        .uri("/users")
                        .contentType(MediaType.APPLICATION_JSON);
                if (token != null) spec = spec.header("Authorization", "Bearer " + token);
                Map<String, Object> resp = spec.body(payload)
                        .retrieve()
                        .body(new ParameterizedTypeReference<Map<String, Object>>() {});
                String status = resp == null ? "FAILED" : String.valueOf(resp.getOrDefault("status", "FAILED"));
                log.info("ServiceNow user sync completed with status {}", status);
                return resp != null ? resp : Collections.emptyMap();
            } catch (RestClientResponseException ex) {
                if (!ex.getStatusCode().is5xxServerError() || attempt == MAX_TRANSIENT_ATTEMPTS) {
                    log.warn("ServiceNow user sync stopped after HTTP {}", ex.getStatusCode().value());
                    return Map.of("status", "FAILED", "error",
                            "ServiceNow user sync returned HTTP " + ex.getStatusCode().value());
                }
                log.warn("ServiceNow user sync received transient HTTP {}; retry {}/{}",
                        ex.getStatusCode().value(), attempt, MAX_TRANSIENT_ATTEMPTS - 1);
            } catch (ResourceAccessException ex) {
                if (attempt == MAX_TRANSIENT_ATTEMPTS) {
                    log.warn("ServiceNow user sync exhausted transient connection retries");
                    return Map.of("status", "FAILED", "error", "ServiceNow user sync connection failed");
                }
                log.warn("ServiceNow user sync connection failed; retry {}/{}", attempt, MAX_TRANSIENT_ATTEMPTS - 1);
            } catch (Exception ex) {
                log.warn("ServiceNow user sync stopped after {}", ex.getClass().getSimpleName());
                return Map.of("status", "FAILED", "error", "ServiceNow user sync failed");
            }
            try {
                Thread.sleep(150L * attempt);
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                return Map.of("status", "FAILED", "error", "ServiceNow user sync retry interrupted");
            }
        }
        return Map.of("status", "FAILED", "error", "ServiceNow user sync failed");
    }

    /**
     * Verifies user credentials against ServiceNow via servicenow-integration using an internal service JWT.
     * Never logs or persists the supplied password.
     */
    public boolean verifyUserCredentials(String username, String email, String password) {
        String cleanUser = username == null ? "" : username.trim();
        String cleanEmail = email == null ? "" : email.trim();
        if ((cleanUser.isBlank() && cleanEmail.isBlank()) || password == null || password.isBlank()) {
            return false;
        }
        String token = buildServiceToken();
        try {
            var spec = restClient.post()
                    .uri("/users/verify-credentials")
                    .contentType(MediaType.APPLICATION_JSON);
            if (token != null) spec = spec.header("Authorization", "Bearer " + token);
            Map<String, Object> resp = spec.body(Map.of(
                            "username", cleanUser,
                            "email", cleanEmail,
                            "password", password))
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
            return resp != null && Boolean.TRUE.equals(resp.get("authenticated"));
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 401 || ex.getStatusCode().value() == 403) {
                return false;
            }
            log.warn("ServiceNow credential check failed with HTTP {}", ex.getStatusCode().value());
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
                    "ServiceNow authentication service is unavailable");
        } catch (Exception ex) {
            log.warn("ServiceNow credential check failed: {}", ex.getClass().getSimpleName());
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
                    "ServiceNow authentication service is unavailable");
        }
    }

    /**
     * Asynchronously provisions a registered or updated user in ServiceNow sys_user and sys_user_grmember.
     */
    public void syncUserAsync(String username, String fullName, String email, String orgGroup, String managerUsername) {
        CompletableFuture.runAsync(() -> syncUser(username, fullName, email, null, "EMPLOYEE", orgGroup, managerUsername));
    }
}
