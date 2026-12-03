package com.northstar.incident.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.northstar.incident.config.IncidentSecurityConfiguration;
import com.northstar.incident.dto.IncidentResponse;
import com.northstar.incident.entity.IncidentCommentEntity;
import com.northstar.incident.service.LocalIncidentService;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.security.autoconfigure.SecurityAutoConfiguration;
import org.springframework.boot.security.autoconfigure.web.servlet.ServletWebSecurityAutoConfiguration;
import org.springframework.boot.security.oauth2.server.resource.autoconfigure.OAuth2ResourceServerAutoConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(
        value = IncidentsController.class,
        properties = {
                "security.jwt.secret=test-secret-that-is-at-least-thirty-two-bytes-long",
                "security.jwt.issuer=northstar-auth",
                "security.jwt.audience=northstar-portal"
        })
@Import(IncidentSecurityConfiguration.class)
@ImportAutoConfiguration({
        SecurityAutoConfiguration.class,
        ServletWebSecurityAutoConfiguration.class,
        OAuth2ResourceServerAutoConfiguration.class
})
class IncidentsControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private LocalIncidentService incidents;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Test
    void list_unauthenticated_returns401() throws Exception {
        mockMvc.perform(get("/api/incidents"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void list_employeeVsAdminRole_passesExpectedSupportFlag() throws Exception {
        when(incidents.list("alex", false)).thenReturn(List.of());
        when(incidents.list("yashasvi", true)).thenReturn(List.of());

        mockMvc.perform(get("/api/incidents")
                        .with(jwt().jwt(j -> j.subject("alex").claim("roles", List.of("EMPLOYEE")))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/incidents")
                        .with(jwt().jwt(j -> j.subject("yashasvi").claim("roles", List.of("MANAGER_ADMIN")))))
                .andExpect(status().isOk());

        verify(incidents).list("alex", false);
        verify(incidents).list("yashasvi", true);
    }

    @Test
    void create_validInput_returns201Created() throws Exception {
        UUID id = UUID.randomUUID();
        when(incidents.create(eq("alex"), any())).thenReturn(new IncidentResponse(
                id, "INC0010200", "alex", "Network", "VPN", "Network", null, "Portal",
                "New", "2 - High", "2 - High", "3 - Moderate", null,
                "VPN unreachable", "Unable to connect", "VPN unreachable", "NEW",
                "alex", null, null, "local", Instant.now(), Instant.now(),
                "Network Operations Lead", "SYNCED", null, null, null));

        String payload = """
                {
                  "category": "Network",
                  "shortDescription": "VPN unreachable",
                  "description": "Unable to connect"
                }
                """;

        mockMvc.perform(post("/api/incidents")
                        .with(jwt().jwt(j -> j.subject("alex").claim("roles", List.of("EMPLOYEE"))))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.incidentNumber").value("INC0010200"));
    }

    @Test
    void updateAndComment_authenticatedCaller_delegatesProperly() throws Exception {
        UUID id = UUID.randomUUID();
        when(incidents.update(eq(id), eq("neha"), eq(true), any())).thenReturn(new IncidentResponse(
                id, "INC0010201", "alex", "Database", null, null, null, "Portal",
                "In Progress", "2 - High", "2 - High", "3 - Moderate", "neha",
                "DB slow", "Slow query", "DB slow", "IN_PROGRESS",
                "alex", "neha", null, "servicenow", Instant.now(), Instant.now(),
                "Core Banking DBA", "SYNCED", null, null, null));
        when(incidents.comment(id, "neha", true, "Investigating cursor contention"))
                .thenReturn(new IncidentCommentEntity(id, "neha", "Investigating cursor contention"));

        mockMvc.perform(patch("/api/incidents/{id}/status", id)
                        .with(jwt().jwt(j -> j.subject("neha").claim("roles", List.of("MANAGER_ADMIN"))))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"state\":\"In Progress\",\"assignedTo\":\"neha\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("In Progress"));

        mockMvc.perform(post("/api/incidents/{id}/comments", id)
                        .with(jwt().jwt(j -> j.subject("neha").claim("roles", List.of("MANAGER_ADMIN"))))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"comment\":\"Investigating cursor contention\"}"))
                .andExpect(status().isCreated());
    }
}
