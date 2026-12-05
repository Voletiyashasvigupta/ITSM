package com.northstar.integration.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.northstar.integration.client.ServiceNowApiClient;
import com.northstar.integration.config.IntegrationSecurityConfiguration;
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
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Controller and JWT security tests for {@link IncidentProxyController}.
 */
@WebMvcTest(
        value = IncidentProxyController.class,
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
class IncidentProxyControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ServiceNowApiClient client;

    @Test
    void transitionIncident_adminNotAssigned_returns403Forbidden() throws Exception {
        when(client.invokeUnifiedItsmGet(eq("/incidents/inc-1"), any())).thenReturn(Map.of(
                "sys_id", "inc-1",
                "assigned_to", Map.of("value", "dad7ed032ff4db107528118a6fa4e3a7", "display_value", "Aarav Sharma"),
                "assignment_group", Map.of("value", "b03a23ce2fbc17107528118a6fa4e371", "display_value", "Service Desk Tier 1")));

        mockMvc.perform(post("/integration/incidents/inc-1/transition")
                        .with(jwt()
                                .jwt(j -> j
                                        .subject("yashasvi-id")
                                        .claim("username", "yashasvi")
                                        .claim("servicenow_sys_id", "589f9cfb2fb053507528118a6fa4e34c")
                                        .claim("roles", List.of("MANAGER_ADMIN")))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"state\":\"On Hold\"}"))
                .andExpect(status().isForbidden());

        verify(client, never()).invokeUnifiedItsmWrite(eq("POST"), eq("/incidents/inc-1/transition"), anyMap(), any());
    }

    @Test
    void transitionIncident_assignedManager_succeeds() throws Exception {
        Map<String, Object> incRecord = Map.of(
                "sys_id", "inc-1",
                "state", Map.of("value", "3", "display_value", "On Hold"),
                "assigned_to", Map.of("value", "dad7ed032ff4db107528118a6fa4e3a7", "display_value", "Aarav Sharma"),
                "assignment_group", Map.of("value", "b03a23ce2fbc17107528118a6fa4e371", "display_value", "Service Desk Tier 1"));
        when(client.invokeUnifiedItsmGet(eq("/incidents/inc-1"), any())).thenReturn(incRecord);
        when(client.invokeUnifiedItsmWrite(eq("POST"), eq("/incidents/inc-1/transition"), anyMap(), any()))
                .thenReturn(Map.of("incident", incRecord, "journal", List.of(), "flowExecutions", List.of()));

        mockMvc.perform(post("/integration/incidents/inc-1/transition")
                        .with(jwt()
                                .jwt(j -> j
                                        .subject("aarav-id")
                                        .claim("username", "aarav")
                                        .claim("servicenow_sys_id", "dad7ed032ff4db107528118a6fa4e3a7")
                                        .claim("roles", List.of("MANAGER")))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"state\":\"On Hold\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.incident.sys_id").value("inc-1"));

        verify(client).invokeUnifiedItsmWrite(eq("POST"), eq("/incidents/inc-1/transition"), eq(Map.of("state", "3")), any());
    }

    @Test
    void updateIncident_otherManagerOnAssignedTicket_returns403Forbidden() throws Exception {
        when(client.invokeUnifiedItsmGet(eq("/incidents/inc-2"), any())).thenReturn(Map.of(
                "sys_id", "inc-2",
                "assigned_to", Map.of("value", "4cd72d032ff4db107528118a6fa4e30a", "display_value", "Rohan Mehta"),
                "assignment_group", Map.of("value", "653a23ce2fbc17107528118a6fa4e3b0", "display_value", "Network Operations Lead")));

        mockMvc.perform(patch("/integration/incidents/inc-2")
                        .with(jwt()
                                .jwt(j -> j
                                        .subject("yashasvi-id")
                                        .claim("username", "yashasvi")
                                        .claim("servicenow_sys_id", "589f9cfb2fb053507528118a6fa4e34c")
                                        .claim("roles", List.of("MANAGER_ADMIN")))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"state\":\"3\"}"))
                .andExpect(status().isForbidden());

        verify(client, never()).invokeUnifiedItsmWrite(eq("PATCH"), eq("/incidents/inc-2"), anyMap(), any());
    }

    @Test
    void transitionIncident_employeeRole_returns403Forbidden() throws Exception {
        mockMvc.perform(post("/integration/incidents/inc-3/transition")
                        .with(jwt()
                                .jwt(j -> j.subject("alex-id").claim("username", "alex").claim("roles", List.of("EMPLOYEE")))
                                .authorities(new SimpleGrantedAuthority("ROLE_EMPLOYEE")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"state\":\"On Hold\"}"))
                .andExpect(status().isForbidden());

        verify(client, never()).invokeUnifiedItsmWrite(eq("POST"), eq("/incidents/inc-3/transition"), anyMap(), any());
    }
}
