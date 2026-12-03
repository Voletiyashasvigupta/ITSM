package com.northstar.integration.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.northstar.integration.client.ServiceNowApiClient;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(IncidentProxyController.class)
class IncidentProxyControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ServiceNowApiClient client;

    @Test
    void transitionIncident_adminNotAssigned_returns403Forbidden() throws Exception {
        when(client.getRecord("incident", "inc-1", true)).thenReturn(Map.of(
                "sys_id", "inc-1",
                "assigned_to", Map.of("value", "dad7ed032ff4db107528118a6fa4e3a7", "display_value", "Aarav Sharma"),
                "assignment_group", Map.of("value", "b03a23ce2fbc17107528118a6fa4e371", "display_value", "Service Desk Tier 1")));

        mockMvc.perform(post("/integration/incidents/inc-1/transition")
                        .header("X-Authenticated-Username", "yashasvi")
                        .header("X-ServiceNow-User-SysId", "589f9cfb2fb053507528118a6fa4e34c")
                        .header("X-Authenticated-Roles", "MANAGER_ADMIN")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"state\":\"On Hold\"}"))
                .andExpect(status().isForbidden());

        verify(client, never()).updateRecord(eq("incident"), eq("inc-1"), any());
    }

    @Test
    void transitionIncident_assignedManager_succeeds() throws Exception {
        Map<String, Object> incRecord = Map.of(
                "sys_id", "inc-1",
                "state", Map.of("value", "3", "display_value", "On Hold"),
                "assigned_to", Map.of("value", "dad7ed032ff4db107528118a6fa4e3a7", "display_value", "Aarav Sharma"),
                "assignment_group", Map.of("value", "b03a23ce2fbc17107528118a6fa4e371", "display_value", "Service Desk Tier 1"));
        when(client.getRecord("incident", "inc-1", true)).thenReturn(incRecord);
        when(client.queryRecords(eq("sys_journal_field"), any(), eq(50), eq(true))).thenReturn(List.of());
        when(client.queryRecords(eq("sys_flow_context"), any(), eq(10), eq(true))).thenReturn(List.of());

        mockMvc.perform(post("/integration/incidents/inc-1/transition")
                        .header("X-Authenticated-Username", "aarav")
                        .header("X-ServiceNow-User-SysId", "dad7ed032ff4db107528118a6fa4e3a7")
                        .header("X-Authenticated-Roles", "MANAGER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"state\":\"On Hold\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.incident.sys_id").value("inc-1"));

        verify(client).updateRecord(eq("incident"), eq("inc-1"), eq(Map.of("state", "3")));
    }

    @Test
    void updateIncident_otherManagerOnAssignedTicket_returns403Forbidden() throws Exception {
        when(client.getRecord("incident", "inc-2", true)).thenReturn(Map.of(
                "sys_id", "inc-2",
                "assigned_to", Map.of("value", "4cd72d032ff4db107528118a6fa4e30a", "display_value", "Rohan Mehta"),
                "assignment_group", Map.of("value", "653a23ce2fbc17107528118a6fa4e3b0", "display_value", "Network Operations Lead")));

        mockMvc.perform(patch("/integration/incidents/inc-2")
                        .header("X-Authenticated-Username", "yashasvi")
                        .header("X-ServiceNow-User-SysId", "589f9cfb2fb053507528118a6fa4e34c")
                        .header("X-Authenticated-Roles", "MANAGER_ADMIN")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"state\":\"3\"}"))
                .andExpect(status().isForbidden());

        verify(client, never()).updateRecord(eq("incident"), eq("inc-2"), any());
    }

    @Test
    void transitionIncident_employeeRole_returns403Forbidden() throws Exception {
        mockMvc.perform(post("/integration/incidents/inc-3/transition")
                        .header("X-Authenticated-Username", "alex")
                        .header("X-Authenticated-Roles", "EMPLOYEE")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"state\":\"On Hold\"}"))
                .andExpect(status().isForbidden());

        verify(client, never()).updateRecord(eq("incident"), eq("inc-3"), any());
    }
}
