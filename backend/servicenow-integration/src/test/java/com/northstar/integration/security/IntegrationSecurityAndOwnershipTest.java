package com.northstar.integration.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.northstar.integration.client.ServiceNowApiClient;
import com.northstar.integration.config.IntegrationSecurityConfiguration;
import com.northstar.integration.controller.ChangeProxyController;
import com.northstar.integration.controller.IncidentProxyController;
import com.northstar.integration.controller.ProblemProxyController;
import com.northstar.integration.controller.RequestProxyController;
import com.northstar.integration.controller.UserProxyController;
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
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.security.autoconfigure.SecurityAutoConfiguration;
import org.springframework.boot.security.autoconfigure.web.servlet.ServletWebSecurityAutoConfiguration;
import org.springframework.boot.security.oauth2.server.resource.autoconfigure.OAuth2ResourceServerAutoConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Security, JWT validation, and header-spoofing protection tests for {@code servicenow-integration}.
 */
@WebMvcTest(
        value = {
                IncidentProxyController.class,
                ProblemProxyController.class,
                RequestProxyController.class,
                ChangeProxyController.class,
                UserProxyController.class
        },
        properties = {
                "security.jwt.secret=test-secret-that-is-at-least-thirty-two-bytes-long",
                "security.jwt.issuer=northstar-auth",
                "security.jwt.audience=northstar-portal"
        })
@Import(IntegrationSecurityConfiguration.class)
@ImportAutoConfiguration({
        SecurityAutoConfiguration.class,
        ServletWebSecurityAutoConfiguration.class,
        OAuth2ResourceServerAutoConfiguration.class
})
class IntegrationSecurityAndOwnershipTest {

    private static final String SECRET = "test-secret-that-is-at-least-thirty-two-bytes-long";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JwtDecoder jwtDecoder;

    @MockitoBean
    private ServiceNowApiClient client;

    /**
     * Verifies unauthenticated calls to ServiceNow integration endpoints are rejected with 401
     * even when spoofed identity headers are supplied.
     */
    @Test
    void unauthenticatedRequestsWithSpoofedHeaders_return401() throws Exception {
        mvc.perform(get("/integration/incidents")
                        .header("X-User-Name", "admin")
                        .header("X-User-Roles", "ADMIN"))
                .andExpect(status().isUnauthorized());

        mvc.perform(get("/integration/problems")
                        .header("X-User-Id", "00000000-0000-0000-0000-000000000001"))
                .andExpect(status().isUnauthorized());

        mvc.perform(post("/integration/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"spoof\"}"))
                .andExpect(status().isUnauthorized());
    }

    /**
     * Verifies {@link IntegrationSecurityConfiguration}'s {@link JwtDecoder} accepts valid tokens
     * and rejects expired, wrong-issuer, wrong-audience, and tampered-signature tokens.
     */
    @Test
    void jwtDecoder_validatesSignatureExpiryIssuerAndAudience() throws Exception {
        String validToken = buildToken(SECRET, "northstar-auth", List.of("northstar-portal"), Instant.now().plusSeconds(300));
        Jwt decoded = jwtDecoder.decode(validToken);
        assertNotNull(decoded);
        assertEquals("user-x", decoded.getClaimAsString("username"));

        String expiredToken = buildToken(SECRET, "northstar-auth", List.of("northstar-portal"), Instant.now().minusSeconds(60));
        assertThrows(JwtException.class, () -> jwtDecoder.decode(expiredToken));

        String wrongIssuer = buildToken(SECRET, "evil-issuer", List.of("northstar-portal"), Instant.now().plusSeconds(300));
        assertThrows(JwtException.class, () -> jwtDecoder.decode(wrongIssuer));

        String wrongAudience = buildToken(SECRET, "northstar-auth", List.of("other-app"), Instant.now().plusSeconds(300));
        assertThrows(JwtException.class, () -> jwtDecoder.decode(wrongAudience));

        String wrongSecret = buildToken("wrong-secret-that-is-also-at-least-32-bytes", "northstar-auth",
                List.of("northstar-portal"), Instant.now().plusSeconds(300));
        assertThrows(JwtException.class, () -> jwtDecoder.decode(wrongSecret));
    }

    /**
     * Verifies non-manager EMPLOYEE callers cannot spoof {@code caller_id}/{@code opened_by} when
     * creating incidents and cannot invoke Manager-only Change creation.
     */
    @Test
    void employeeCannotSpoofIncidentOwnerOrCreateChange() throws Exception {
        when(client.createIncidentInUnifiedItsm(anyMap(), any()))
                .thenReturn(Map.of("sys_id", "inc-employee-1"));
        when(client.queryRecords(eq("sys_flow_context"), anyString(), anyInt(), anyBoolean()))
                .thenReturn(List.of(Map.of("state", "COMPLETE")));
        when(client.invokeUnifiedItsmGet(eq("/incidents/inc-employee-1"), any()))
                .thenReturn(Map.of("sys_id", "inc-employee-1"));

        mvc.perform(post("/integration/incidents")
                        .with(jwt()
                                .jwt(j -> j
                                        .subject("user-x-uuid")
                                        .claim("username", "userx")
                                        .claim("roles", List.of("EMPLOYEE")))
                                .authorities(new SimpleGrantedAuthority("ROLE_EMPLOYEE")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"short_description\":\"Printer down\",\"caller_id\":\"admin\",\"opened_by\":\"admin\"}"))
                .andExpect(status().isOk());

        verify(client).createIncidentInUnifiedItsm(
                argThat(map -> !map.containsKey("caller_id") && !map.containsKey("opened_by")),
                any());

        mvc.perform(post("/integration/changes")
                        .with(jwt()
                                .jwt(j -> j
                                        .subject("user-x-uuid")
                                        .claim("username", "userx")
                                        .claim("roles", List.of("EMPLOYEE")))
                                .authorities(new SimpleGrantedAuthority("ROLE_EMPLOYEE")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"short_description\":\"Unauthorized change\",\"type\":\"normal\"}"))
                .andExpect(status().isForbidden());
    }

    /**
     * Verifies a Manager caller is permitted to create a Change Request and client-supplied
     * {@code requested_by}/{@code opened_by} fields are stripped so ServiceNow derives them from JWT.
     */
    @Test
    void managerCanCreateChange_andOwnershipFieldsAreStrippedBeforeForwarding() throws Exception {
        when(client.createChange(anyMap(), any()))
                .thenReturn(Map.of("sys_id", "chg-123"));
        when(client.invokeUnifiedItsmGet(eq("/changes/chg-123"), any()))
                .thenReturn(Map.of("sys_id", "chg-123"));

        mvc.perform(post("/integration/changes")
                        .with(jwt()
                                .jwt(j -> j
                                        .subject("mgr-uuid")
                                        .claim("username", "sarah")
                                        .claim("roles", List.of("MANAGER")))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"short_description\":\"Firewall update\",\"requested_by\":\"other\",\"opened_by\":\"other\"}"))
                .andExpect(status().isOk());

        verify(client).createChange(
                argThat(map -> !map.containsKey("requested_by") && !map.containsKey("opened_by")),
                any());
    }

    private static String buildToken(String secret, String issuer, List<String> audience, Instant expiry) throws Exception {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .issuer(issuer)
                .audience(audience)
                .subject("11111111-1111-1111-1111-111111111111")
                .claim("username", "user-x")
                .claim("roles", List.of("EMPLOYEE"))
                .issueTime(new Date())
                .expirationTime(Date.from(expiry))
                .build();
        SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claims);
        jwt.sign(new MACSigner(secret.getBytes(StandardCharsets.UTF_8)));
        return jwt.serialize();
    }
}
