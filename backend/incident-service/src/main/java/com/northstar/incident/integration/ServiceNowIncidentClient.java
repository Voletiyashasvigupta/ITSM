package com.northstar.incident.integration;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.OctetSequenceKey;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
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
import org.springframework.http.client.SimpleClientHttpRequestFactory;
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
 * Client component for dispatching incident operations to the ServiceNow integration boundary.
 *
 * <p>Propagates the authenticated user's Bearer JWT from {@link SecurityContextHolder} (or issues
 * a short-lived {@code INTERNAL_SERVICE} JWT during background retry execution).
 */
@Component
public class ServiceNowIncidentClient {
    private static final Logger log = LoggerFactory.getLogger(ServiceNowIncidentClient.class);
    private final RestClient restClient;
    private final JwtEncoder serviceTokenEncoder;
    private final String issuer;
    private final String audience;

    /**
     * Initializes the client with target integration endpoint, JWT propagation, and timeouts.
     */
    @Autowired
    public ServiceNowIncidentClient(
            @Value("${SERVICENOW_INTEGRATION_URL:http://servicenow-integration:8089/integration}") String baseUrl,
            @Value("${security.jwt.secret:}") String jwtSecret,
            @Value("${security.jwt.issuer:northstar-auth}") String issuer,
            @Value("${security.jwt.audience:northstar-portal}") String audience) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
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
    public ServiceNowIncidentClient(String baseUrl) {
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
     * Resolves the caller's Bearer JWT from the active SecurityContext, falling back to an internal
     * service JWT only for background schedulers.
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
                    .subject("incident-service")
                    .claim("username", "incident-service")
                    .claim("roles", List.of("INTERNAL_SERVICE"))
                    .build();
            JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).keyId("northstar-hs256").build();
            return serviceTokenEncoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
        }
        return null;
    }

    /**
     * Submits an incident payload to ServiceNow.
     */
    public Map<String, Object> createIncident(Map<String, Object> payload) {
        try {
            String token = resolveBearerToken();
            var spec = restClient.post()
                    .uri("/incidents")
                    .contentType(MediaType.APPLICATION_JSON);
            if (token != null) spec = spec.header("Authorization", "Bearer " + token);
            return spec.body(payload)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
        } catch (Exception ex) {
            log.warn("ServiceNow incident creation skipped or failed (falling back to local): {}", ex.getMessage());
            return null;
        }
    }

    /**
     * Retrieves an incident from ServiceNow by sys_id.
     */
    public Map<String, Object> getIncident(String sysId) {
        try {
            String token = resolveBearerToken();
            var spec = restClient.get().uri("/incidents/" + sysId);
            if (token != null) spec = spec.header("Authorization", "Bearer " + token);
            return spec.retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
        } catch (Exception ex) {
            log.warn("ServiceNow incident lookup failed for {}: {}", sysId, ex.getMessage());
            return null;
        }
    }

    /**
     * Updates an incident in ServiceNow by sys_id.
     */
    public Map<String, Object> updateIncident(String sysId, Map<String, Object> payload) {
        try {
            String token = resolveBearerToken();
            var spec = restClient.patch()
                    .uri("/incidents/" + sysId)
                    .contentType(MediaType.APPLICATION_JSON);
            if (token != null) spec = spec.header("Authorization", "Bearer " + token);
            return spec.body(payload)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
        } catch (Exception ex) {
            log.warn("ServiceNow incident update failed for {}: {}", sysId, ex.getMessage());
            return null;
        }
    }
}
