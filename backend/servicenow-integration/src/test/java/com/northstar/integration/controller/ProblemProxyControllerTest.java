package com.northstar.integration.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.northstar.integration.client.ServiceNowApiClient;
import com.northstar.integration.config.IntegrationSecurityConfiguration;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;

@WebMvcTest(
        value = ProblemProxyController.class,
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
class ProblemProxyControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ServiceNowApiClient client;

    @Test
    @SuppressWarnings("unchecked")
    void transitionProblem_multiStep_preservesCauseNotesWithoutDuplicatingWorkNotes() throws Exception {
        when(client.invokeUnifiedItsmGet(eq("/problems/prb-1"), any()))
                .thenReturn(Map.of("sys_id", "prb-1", "state", "101", "assigned_to", "11111111111111111111111111111111"))
                .thenReturn(Map.of("sys_id", "prb-1", "state", "103", "cause_notes", "Pool leak"));
        when(client.transitionProblem(eq("prb-1"), anyMap(), any()))
                .thenReturn(Map.of("sys_id", "prb-1", "state", "102"))
                .thenReturn(Map.of("sys_id", "prb-1", "state", "103"));
        when(client.queryRecords(eq("sys_flow_context"), any(), eq(1), eq(false)))
                .thenReturn(List.of(Map.of("state", "COMPLETE")));
        when(client.invokeUnifiedItsmGet(eq("/problems/prb-1/lifecycle"), any()))
                .thenReturn(Map.of("problem", Map.of("sys_id", "prb-1", "state", "103", "cause_notes", "Pool leak")));

        mockMvc.perform(post("/integration/problems/prb-1/transition")
                        .with(jwt()
                                .jwt(j -> j.subject("neha").claim("username", "neha").claim("servicenow_sys_id", "11111111111111111111111111111111").claim("roles", List.of("MANAGER")))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"state\":\"103\",\"cause_notes\":\"Pool leak\",\"work_notes\":\"Moving to RCA\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stateTransitionApplied").value(true))
                .andExpect(jsonPath("$.problem.state").value("103"));

        ArgumentCaptor<Map<String, Object>> captor = ArgumentCaptor.forClass(Map.class);
        InOrder order = inOrder(client);
        order.verify(client, org.mockito.Mockito.times(2)).transitionProblem(eq("prb-1"), captor.capture(), any());

        List<Map<String, Object>> calls = captor.getAllValues();
        assertEquals("102", calls.get(0).get("state"));
        assertEquals("Pool leak", calls.get(0).get("cause_notes"));
        assertEquals("Moving to RCA", calls.get(0).get("work_notes"));

        assertEquals("103", calls.get(1).get("state"));
        assertEquals("Pool leak", calls.get(1).get("cause_notes"));
        assertFalse(calls.get(1).containsKey("work_notes"));
        assertNull(calls.get(1).get("resolution_code"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void transitionProblem_multiStepToResolved_includesResolutionCodeOnlyOn106() throws Exception {
        when(client.invokeUnifiedItsmGet(eq("/problems/prb-2"), any()))
                .thenReturn(Map.of("sys_id", "prb-2", "state", "103", "assigned_to", "11111111111111111111111111111111", "cause_notes", "Bug"))
                .thenReturn(Map.of("sys_id", "prb-2", "state", "106", "resolution_code", "fix_applied"));
        when(client.transitionProblem(eq("prb-2"), anyMap(), any()))
                .thenReturn(Map.of("sys_id", "prb-2", "state", "104"))
                .thenReturn(Map.of("sys_id", "prb-2", "state", "106"));
        when(client.queryRecords(eq("sys_flow_context"), any(), eq(1), eq(false)))
                .thenReturn(List.of(Map.of("state", "COMPLETE")));
        when(client.invokeUnifiedItsmGet(eq("/problems/prb-2/lifecycle"), any()))
                .thenReturn(Map.of("problem", Map.of("sys_id", "prb-2", "state", "106", "resolution_code", "fix_applied")));

        mockMvc.perform(post("/integration/problems/prb-2/transition")
                        .with(jwt()
                                .jwt(j -> j.subject("neha").claim("username", "neha").claim("servicenow_sys_id", "11111111111111111111111111111111").claim("roles", List.of("MANAGER")))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"state\":\"106\",\"fix_notes\":\"Patched\",\"resolution_code\":\"fix_applied\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stateTransitionApplied").value(true));

        ArgumentCaptor<Map<String, Object>> captor = ArgumentCaptor.forClass(Map.class);
        InOrder order = inOrder(client);
        order.verify(client, org.mockito.Mockito.times(2)).transitionProblem(eq("prb-2"), captor.capture(), any());

        List<Map<String, Object>> calls = captor.getAllValues();
        assertEquals("104", calls.get(0).get("state"));
        assertEquals("Patched", calls.get(0).get("fix_notes"));
        assertFalse(calls.get(0).containsKey("resolution_code"));

        assertEquals("106", calls.get(1).get("state"));
        assertEquals("Patched", calls.get(1).get("fix_notes"));
        assertEquals("fix_applied", calls.get(1).get("resolution_code"));
    }

    @Test
    void transitionProblem_assignedToDifferentManager_returns403ForUnassignedAdmin() throws Exception {
        when(client.invokeUnifiedItsmGet(eq("/problems/prb-3"), any()))
                .thenReturn(Map.of("sys_id", "prb-3", "state", "102",
                        "assigned_to", Map.of("value", "7eca68b78359975001e0b9c6feaad37e", "display_value", "Daniel Hayes")));

        mockMvc.perform(post("/integration/problems/prb-3/transition")
                        .with(jwt()
                                .jwt(j -> j.subject("yashasvi").claim("username", "yashasvi")
                                        .claim("servicenow_sys_id", "baca68b78359975001e0b9c6feaad363")
                                        .claim("roles", List.of("MANAGER_ADMIN", "ADMIN")))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"state\":\"103\",\"cause_notes\":\"Should be denied\"}"))
                .andExpect(status().isForbidden());
    }
}
