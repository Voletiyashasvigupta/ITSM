package com.northstar.request.integration;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.OctetSequenceKey;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Client component for dispatching service catalog request creations to the ServiceNow integration boundary.
 *
 * <p>Propagates the authenticated user's Bearer JWT from {@link SecurityContextHolder} (or issues
 * a short-lived {@code INTERNAL_SERVICE} JWT during background retry execution).
 */
@Component
public class ServiceNowRequestClient {
    private static final Logger log = LoggerFactory.getLogger(ServiceNowRequestClient.class);
    private final RestClient restClient;
    private final JwtEncoder serviceTokenEncoder;
    private final String issuer;
    private final String audience;

    /**
     * Initializes the client with target integration endpoint and JWT propagation support.
     */
    @Autowired
    public ServiceNowRequestClient(
            @Value("${SERVICENOW_INTEGRATION_URL:http://localhost:8089/integration}") String baseUrl,
            @Value("${security.jwt.secret:}") String jwtSecret,
            @Value("${security.jwt.issuer:northstar-auth}") String issuer,
            @Value("${security.jwt.audience:northstar-portal}") String audience) {
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
        factory.setReadTimeout(Duration.ofSeconds(15));
        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(factory)
                .build();
        this.issuer = issuer;
        this.audience = audience;
        this.serviceTokenEncoder = buildEncoder(jwtSecret);
    }

    /**
     * Backward-compatible constructor for unit tests.
     */
    public ServiceNowRequestClient(String baseUrl) {
        this(baseUrl, "", "northstar-auth", "northstar-portal");
    }

    private static JwtEncoder buildEncoder(String secret) {
        if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            return null;
        }
        SecretKeySpec key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        OctetSequenceKey jwk = new OctetSequenceKey.Builder(key).keyID("northstar-hs256").algorithm(JWSAlgorithm.HS256).build();
        return new NimbusJwtEncoder(new ImmutableJWKSet<>(new JWKSet(jwk)));
    }

    /**
     * Resolves the active user's Bearer JWT or mints an internal service JWT for background schedulers.
     */
    private String resolveBearerToken() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth instanceof JwtAuthenticationToken jwtAuth && jwtAuth.getToken() != null) {
            return jwtAuth.getToken().getTokenValue();
        }
        if (serviceTokenEncoder != null) {
            Instant now = Instant.now();
            JwtClaimsSet claims = JwtClaimsSet.builder()
                    .issuer(issuer)
                    .audience(List.of(audience))
                    .issuedAt(now)
                    .expiresAt(now.plus(2, ChronoUnit.MINUTES))
                    .subject("request-service")
                    .claim("username", "request-service")
                    .claim("roles", List.of("INTERNAL_SERVICE"))
                    .build();
            JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).keyId("northstar-hs256").build();
            return serviceTokenEncoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
        }
        return null;
    }

    /**
     * Submits a request payload to ServiceNow.
     */
    public Map<String, Object> createRequest(Map<String, Object> payload) {
        try {
            String token = resolveBearerToken();
            var spec = restClient.post()
                    .uri("/requests")
                    .contentType(MediaType.APPLICATION_JSON);
            if (token != null) spec = spec.header("Authorization", "Bearer " + token);
            Map<String, Object> response = spec.body(payload)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
            if (response == null || response.isEmpty()) {
                throw new IllegalStateException("ServiceNow returned an empty request response");
            }
            return response;
        } catch (Exception ex) {
            log.warn("ServiceNow request creation skipped or failed (falling back to local): {}", ex.getMessage());
            throw new IllegalStateException("ServiceNow request creation failed", ex);
        }
    }

    /**
     * Retrieves an existing request record from ServiceNow by sys_id.
     */
    public Map<String, Object> getRequest(String sysId) {
        try {
            String token = resolveBearerToken();
            var spec = restClient.get().uri("/requests/" + sysId);
            if (token != null) spec = spec.header("Authorization", "Bearer " + token);
            Map<String, Object> response = spec.retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
            if (response == null || response.isEmpty()) throw new IllegalStateException("ServiceNow returned an empty request lookup response");
            return response;
        } catch (Exception ex) {
            log.warn("ServiceNow request lookup failed for {}: {}", sysId, ex.getMessage());
            throw new IllegalStateException("ServiceNow request lookup failed", ex);
        }
    }

    /**
     * Updates an existing request in ServiceNow.
     */
    public Map<String, Object> updateRequest(String sysId, Map<String, Object> payload) {
        try {
            String token = resolveBearerToken();
            var spec = restClient.patch()
                    .uri("/requests/" + sysId)
                    .contentType(MediaType.APPLICATION_JSON);
            if (token != null) spec = spec.header("Authorization", "Bearer " + token);
            Map<String, Object> response = spec.body(payload)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
            if (response == null || response.isEmpty()) throw new IllegalStateException("ServiceNow returned an empty request update response");
            return response;
        } catch (Exception ex) {
            log.warn("ServiceNow request update failed for {}: {}", sysId, ex.getMessage());
            throw new IllegalStateException("ServiceNow request update failed", ex);
        }
    }
}
