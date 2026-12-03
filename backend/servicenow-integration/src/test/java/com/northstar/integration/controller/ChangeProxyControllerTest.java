package com.northstar.integration.controller;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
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

@WebMvcTest(ChangeProxyController.class)
class ChangeProxyControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ServiceNowApiClient client;

    @Test
    void createChange_employeeRole_returns403Forbidden() throws Exception {
        mockMvc.perform(post("/integration/changes")
                        .header("X-Authenticated-Roles", "EMPLOYEE")
                        .header("X-Authenticated-Username", "alex")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"short_description\":\"Unauthorized change\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void createChange_managerRole_resolvesRequesterAndDelegatesToServiceNow() throws Exception {
        when(client.resolveUserSysId("sarah")).thenReturn("83ffea862f3817107528118a6fa4e310");
        when(client.createChange(any())).thenReturn(Map.of("sys_id", "chg-1", "number", "CHG0040999"));

        mockMvc.perform(post("/integration/changes")
                        .header("X-Authenticated-Roles", "MANAGER")
                        .header("X-Authenticated-Username", "sarah")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"short_description\":\"Core patch\",\"category\":\"Hardware\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.number").value("CHG0040999"));

        verify(client).createChange(argThat(map ->
                "4a3a63ce2fbc17107528118a6fa4e326".equals(map.get("assignment_group"))
                        && "Hardware".equals(map.get("category"))));
    }

    @Test
    void decideCabApproval_nonDesignatedCabUser_returns403Forbidden() throws Exception {
        mockMvc.perform(post("/integration/changes/chg-1/approvals/appr-1/decision")
                        .header("X-Authenticated-Username", "sarah")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"approved\",\"comments\":\"LGTM\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void decideCabApproval_separationOfDutiesSelfApproval_returns403Forbidden() throws Exception {
        when(client.getRecord("change_request", "chg-1", true)).thenReturn(Map.of(
                "sys_id", "chg-1",
                "requested_by", Map.of("value", "sn-sanchit", "display_value", "Sanchit CAB")));

        mockMvc.perform(post("/integration/changes/chg-1/approvals/appr-1/decision")
                        .header("X-Authenticated-Username", "sanchit")
                        .header("X-ServiceNow-User-SysId", "sn-sanchit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"approved\",\"comments\":\"Self approve\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void decideCabApproval_mismatchedApproverRecord_returns403Forbidden() throws Exception {
        when(client.getRecord("change_request", "chg-1", true)).thenReturn(Map.of(
                "sys_id", "chg-1",
                "requested_by", Map.of("value", "sn-neha", "display_value", "Neha Kulkarni")));
        when(client.getRecord("sysapproval_approver", "appr-other", true)).thenReturn(Map.of(
                "sys_id", "appr-other",
                "approver", Map.of("value", "sn-sravanthi", "display_value", "Sravanthi CAB")));

        mockMvc.perform(post("/integration/changes/chg-1/approvals/appr-other/decision")
                        .header("X-Authenticated-Username", "sanchit")
                        .header("X-ServiceNow-User-SysId", "sn-sanchit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"approved\",\"comments\":\"Wrong record\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void decideCabApproval_rejectedWithoutComments_returns400BadRequest() throws Exception {
        mockMvc.perform(post("/integration/changes/chg-1/approvals/appr-1/decision")
                        .header("X-Authenticated-Username", "sanchit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"rejected\",\"comments\":\"   \"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void decideCabApproval_designatedApproverNotRequester_updatesApprovalAndReturnsBundle() throws Exception {
        when(client.getRecord("change_request", "chg-1", true)).thenReturn(Map.of(
                "sys_id", "chg-1",
                "requested_by", Map.of("value", "sn-neha", "display_value", "Neha Kulkarni")));
        when(client.getRecord("sysapproval_approver", "appr-1", true)).thenReturn(Map.of(
                "sys_id", "appr-1",
                "approver", Map.of("value", "sn-sravanthi", "display_value", "Sravanthi CAB")));
        when(client.queryRecords(eq("sys_flow_context"), contains("chg-1"), eq(1), eq(false)))
                .thenReturn(List.of(Map.of("state", "COMPLETE")));
        when(client.queryRecords(anyString(), anyString(), anyInt(), eq(true)))
                .thenReturn(List.of());

        mockMvc.perform(post("/integration/changes/chg-1/approvals/appr-1/decision")
                        .header("X-Authenticated-Username", "sravanthi")
                        .header("X-ServiceNow-User-SysId", "sn-sravanthi")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"approved\",\"comments\":\"CAB approved\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.change.sys_id").value("chg-1"));

        verify(client).updateRecord(eq("sysapproval_approver"), eq("appr-1"), argThat(map ->
                "approved".equals(map.get("state")) && "CAB approved".equals(map.get("comments"))));
    }

    @Test
    void transitionChange_nonAdminOrUnapprovedCab_returns403Forbidden() throws Exception {
        mockMvc.perform(post("/integration/changes/chg-1/transition")
                        .header("X-Authenticated-Username", "sarah")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetState\":\"-2\"}"))
                .andExpect(status().isForbidden());

        when(client.getRecord("change_request", "chg-1", true)).thenReturn(Map.of(
                "sys_id", "chg-1",
                "approval", Map.of("value", "requested"),
                "u_cab_status", Map.of("value", "pending")));

        mockMvc.perform(post("/integration/changes/chg-1/transition")
                        .header("X-Authenticated-Username", "admin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetState\":\"-2\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void transitionChange_managerAdminRolePermitted_whileRegularManagerDenied() throws Exception {
        when(client.getRecord("change_request", "chg-1", true)).thenReturn(Map.of(
                "sys_id", "chg-1",
                "approval", Map.of("value", "approved"),
                "u_cab_status", Map.of("value", "approved")));
        when(client.queryRecords(anyString(), anyString(), anyInt(), eq(true)))
                .thenReturn(List.of());

        mockMvc.perform(post("/integration/changes/chg-1/transition")
                        .header("X-Authenticated-Roles", "MANAGER")
                        .header("X-Authenticated-Username", "sanchit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetState\":\"-1\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/integration/changes/chg-1/transition")
                        .header("X-Authenticated-Roles", "MANAGER_ADMIN")
                        .header("X-Authenticated-Username", "yashasvi")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetState\":\"-1\",\"workNotes\":\"Starting implementation\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.change.sys_id").value("chg-1"));

        verify(client).updateRecord(eq("change_request"), eq("chg-1"), argThat(map ->
                "-1".equals(map.get("state")) && "Starting implementation".equals(map.get("work_notes"))));
    }
}
