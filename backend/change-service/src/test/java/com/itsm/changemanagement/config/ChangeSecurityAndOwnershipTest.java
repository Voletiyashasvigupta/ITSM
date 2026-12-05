package com.itsm.changemanagement.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.itsm.changemanagement.controller.ChangeController;
import com.itsm.changemanagement.entity.ChangeRequest;
import com.itsm.changemanagement.repository.ChangeHistoryRepository;
import com.itsm.changemanagement.repository.ChangeRequestRepository;
import com.itsm.changemanagement.service.ChangeService;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;
import javax.crypto.SecretKey;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Security, JWT validation, and ownership tests for {@code change-service}.
 */
@WebMvcTest(
        value = ChangeController.class,
        properties = {
                "app.security.open-access=false",
                "security.jwt.secret=test-secret-that-is-at-least-thirty-two-bytes-long",
                "security.jwt.issuer=northstar-auth",
                "security.jwt.audience=northstar-portal"
        })
@Import({SecurityConfig.class, ChangeSecurityAndOwnershipTest.StubConfig.class})
class ChangeSecurityAndOwnershipTest {

    private static final String SECRET = "test-secret-that-is-at-least-thirty-two-bytes-long";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JwtDecoder changeJwtDecoder;

    @MockitoBean
    private ChangeHistoryRepository historyRepository;

    @MockitoBean
    private ChangeRequestRepository requestRepository;

    /**
     * Provides a stub {@link ChangeService} without Mockito bytecode proxying so ownership
     * derivation in {@link ChangeController} is verified directly.
     */
    @TestConfiguration
    static class StubConfig {
        @Bean
        ChangeService changeService() {
            return new ChangeService(null, null, null) {
                @Override
                public ChangeRequest create(Map<String, Object> payload) {
                    ChangeRequest created = new ChangeRequest();
                    created.setRequestedBy(String.valueOf(payload.get("requestedBy")));
                    created.setRequesterEmail(String.valueOf(payload.get("requesterEmail")));
                    created.setShortDescription(String.valueOf(payload.get("shortDescription")));
                    return created;
                }
            };
        }
    }

    /**
     * Verifies unauthenticated calls are rejected with 401 and EMPLOYEE callers are denied
     * Change creation with 403 Forbidden.
     */
    @Test
    void rejectsUnauthenticatedAndEmployeeChangeCreation() throws Exception {
        mvc.perform(get("/api/changes"))
                .andExpect(status().isUnauthorized());

        String employeeToken = signToken("northstar-auth", List.of("northstar-portal"),
                Instant.now().plusSeconds(300), "userx", "User X", "userx@northstar.local", List.of("EMPLOYEE"));

        mvc.perform(post("/api/changes")
                        .header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validChangeBody()))
                .andExpect(status().isForbidden());
    }

    /**
     * Verifies a MANAGER JWT creates a change with requester identity stamped from the JWT
     * rather than spoofed JSON request fields.
     */
    @Test
    void managerChangeCreation_overridesSpoofedRequesterWithJwtClaims() throws Exception {
        String managerToken = signToken("northstar-auth", List.of("northstar-portal"),
                Instant.now().plusSeconds(300), "sarah", "Sarah Jenkins", "sarah.jenkins@northstar.local", List.of("MANAGER"));

        mvc.perform(post("/api/changes")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validChangeBody()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.requestedBy").value("Sarah Jenkins"))
                .andExpect(jsonPath("$.requesterEmail").value("sarah.jenkins@northstar.local"));
    }

    /**
     * Verifies {@link SecurityConfig#changeJwtDecoder(SecretKey, String, String)} rejects expired,
     * wrong-issuer, and wrong-audience tokens.
     */
    @Test
    void changeJwtDecoder_rejectsInvalidClaimsAndExpiry() throws Exception {
        String valid = signToken("northstar-auth", List.of("northstar-portal"), Instant.now().plusSeconds(300),
                "sarah", "Sarah Jenkins", "sarah@northstar.local", List.of("MANAGER"));
        Jwt decoded = changeJwtDecoder.decode(valid);
        assertNotNull(decoded);
        assertEquals("sarah", decoded.getClaimAsString("username"));

        String expired = signToken("northstar-auth", List.of("northstar-portal"), Instant.now().minusSeconds(60),
                "sarah", "Sarah Jenkins", "sarah@northstar.local", List.of("MANAGER"));
        assertThrows(JwtException.class, () -> changeJwtDecoder.decode(expired));

        String wrongIssuer = signToken("bad-issuer", List.of("northstar-portal"), Instant.now().plusSeconds(300),
                "sarah", "Sarah Jenkins", "sarah@northstar.local", List.of("MANAGER"));
        assertThrows(JwtException.class, () -> changeJwtDecoder.decode(wrongIssuer));

        String wrongAudience = signToken("northstar-auth", List.of("bad-aud"), Instant.now().plusSeconds(300),
                "sarah", "Sarah Jenkins", "sarah@northstar.local", List.of("MANAGER"));
        assertThrows(JwtException.class, () -> changeJwtDecoder.decode(wrongAudience));
    }

    private static String validChangeBody() {
        return """
                {
                  "shortDescription": "Upgrade firewall firmware",
                  "detailedDescription": "Planned security firmware patch",
                  "requestedBy": "Spoofed User",
                  "requesterEmail": "spoof@evil.local",
                  "department": "IT Security",
                  "changeType": "NORMAL",
                  "category": "SECURITY",
                  "priority": "MEDIUM",
                  "riskLevel": "LOW"
                }
                """;
    }

    private static String signToken(
            String issuer,
            List<String> audience,
            Instant expiry,
            String username,
            String name,
            String email,
            List<String> roles) throws Exception {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .issuer(issuer)
                .audience(audience)
                .subject("mgr-1")
                .claim("username", username)
                .claim("name", name)
                .claim("email", email)
                .claim("roles", roles)
                .issueTime(new Date())
                .expirationTime(Date.from(expiry))
                .build();
        SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claims);
        jwt.sign(new MACSigner(SECRET.getBytes(StandardCharsets.UTF_8)));
        return jwt.serialize();
    }
}
