package com.northstar.integration.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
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
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.security.autoconfigure.SecurityAutoConfiguration;
import org.springframework.boot.security.autoconfigure.web.servlet.ServletWebSecurityAutoConfiguration;
import org.springframework.boot.security.oauth2.server.resource.autoconfigure.OAuth2ResourceServerAutoConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

/**
 * Controller and JWT security tests for {@link ChangeProxyController}.
 */
@WebMvcTest(
        value = ChangeProxyController.class,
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
class ChangeProxyControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ServiceNowApiClient client;

    @Test
    void createChange_employeeRole_returns403Forbidden() throws Exception {
        mockMvc.perform(post("/integration/changes")
                        .with(jwt()
                                .jwt(j -> j.subject("alex-id").claim("username", "alex").claim("roles", List.of("EMPLOYEE")))
                                .authorities(new SimpleGrantedAuthority("ROLE_EMPLOYEE")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"short_description\":\"Unauthorized change\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void createChange_managerRole_mapsAssignmentGroupAndDelegatesToServiceNow() throws Exception {
        when(client.createChange(anyMap(), any()))
                .thenReturn(Map.of("sys_id", "chg-1", "number", "CHG0040999"));
        when(client.invokeUnifiedItsmGet(eq("/changes/chg-1"), any()))
                .thenReturn(Map.of("sys_id", "chg-1", "number", "CHG0040999"));

        mockMvc.perform(post("/integration/changes")
                        .with(jwt()
                                .jwt(j -> j.subject("sarah-id").claim("username", "sarah").claim("roles", List.of("MANAGER")))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"short_description\":\"Core patch\",\"category\":\"Hardware\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.number").value("CHG0040999"));

        verify(client).createChange(
                argThat(map -> "3aca68b78359975001e0b9c6feaad35c".equals(map.get("assignment_group"))
                        && "Hardware".equals(map.get("category"))
                        && !map.containsKey("requested_by")
                        && !map.containsKey("opened_by")),
                any());
    }

    @Test
    void decideCabApproval_nonDesignatedCabUser_returns403Forbidden() throws Exception {
        mockMvc.perform(post("/integration/changes/chg-1/approvals/appr-1/decision")
                        .with(jwt()
                                .jwt(j -> j.subject("sarah-id").claim("username", "sarah").claim("roles", List.of("MANAGER")))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"approved\",\"comments\":\"LGTM\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void decideCabApproval_separationOfDutiesSelfApproval_returns403Forbidden() throws Exception {
        when(client.invokeUnifiedItsmWrite(eq("POST"), eq("/changes/chg-1/approvals/appr-1/decision"), anyMap(), any()))
                .thenThrow(new ResponseStatusException(HttpStatus.FORBIDDEN, "Separation of duties"));

        mockMvc.perform(post("/integration/changes/chg-1/approvals/appr-1/decision")
                        .with(jwt()
                                .jwt(j -> j.subject("sanchit-id").claim("username", "sanchit").claim("servicenow_sys_id", "sn-sanchit").claim("roles", List.of("MANAGER")))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"approved\",\"comments\":\"Self approve\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void decideCabApproval_mismatchedApproverRecord_returns403Forbidden() throws Exception {
        when(client.invokeUnifiedItsmWrite(eq("POST"), eq("/changes/chg-1/approvals/appr-other/decision"), anyMap(), any()))
                .thenThrow(new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only act on your own CAB approval record"));

        mockMvc.perform(post("/integration/changes/chg-1/approvals/appr-other/decision")
                        .with(jwt()
                                .jwt(j -> j.subject("sanchit-id").claim("username", "sanchit").claim("servicenow_sys_id", "sn-sanchit").claim("roles", List.of("MANAGER")))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"approved\",\"comments\":\"Wrong record\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void decideCabApproval_rejectedWithoutComments_returns400BadRequest() throws Exception {
        mockMvc.perform(post("/integration/changes/chg-1/approvals/appr-1/decision")
                        .with(jwt()
                                .jwt(j -> j.subject("sanchit-id").claim("username", "sanchit").claim("roles", List.of("MANAGER")))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"rejected\",\"comments\":\"   \"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void decideCabApproval_designatedApproverNotRequester_updatesApprovalAndReturnsBundle() throws Exception {
        when(client.invokeUnifiedItsmWrite(eq("POST"), eq("/changes/chg-1/approvals/appr-1/decision"), anyMap(), any()))
                .thenReturn(Map.of("status", "updated", "decision", "approved"));
        when(client.queryRecords(eq("sys_flow_context"), any(), eq(1), eq(false)))
                .thenReturn(List.of(Map.of("state", "COMPLETE")));
        when(client.invokeUnifiedItsmGet(eq("/changes/chg-1/lifecycle"), any()))
                .thenReturn(Map.of("change", Map.of("sys_id", "chg-1")));

        mockMvc.perform(post("/integration/changes/chg-1/approvals/appr-1/decision")
                        .with(jwt()
                                .jwt(j -> j.subject("sravanthi-id").claim("username", "sravanthi").claim("servicenow_sys_id", "sn-sravanthi").claim("roles", List.of("MANAGER")))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"approved\",\"comments\":\"CAB approved\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.change.sys_id").value("chg-1"));

        verify(client).invokeUnifiedItsmWrite(
                eq("POST"),
                eq("/changes/chg-1/approvals/appr-1/decision"),
                argThat(map -> "approved".equals(map.get("decision")) && "CAB approved".equals(map.get("comments"))),
                any());
    }

    @Test
    void transitionChange_nonAdminOrUnapprovedCab_returns403Forbidden() throws Exception {
        mockMvc.perform(post("/integration/changes/chg-1/transition")
                        .with(jwt()
                                .jwt(j -> j.subject("sarah-id").claim("username", "sarah").claim("roles", List.of("MANAGER")))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetState\":\"-2\"}"))
                .andExpect(status().isForbidden());

        when(client.invokeUnifiedItsmGet(eq("/changes/chg-1"), any())).thenReturn(Map.of(
                "sys_id", "chg-1",
                "approval", Map.of("value", "requested"),
                "u_cab_status", Map.of("value", "pending")));

        mockMvc.perform(post("/integration/changes/chg-1/transition")
                        .with(jwt()
                                .jwt(j -> j.subject("admin-id").claim("username", "admin").claim("roles", List.of("MANAGER_ADMIN")))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetState\":\"-2\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void transitionChange_managerAdminRolePermitted_whileRegularManagerDenied() throws Exception {
        when(client.invokeUnifiedItsmGet(eq("/changes/chg-1"), any())).thenReturn(Map.of(
                "sys_id", "chg-1",
                "approval", Map.of("value", "approved"),
                "u_cab_status", Map.of("value", "approved")));
        when(client.invokeUnifiedItsmWrite(eq("POST"), eq("/changes/chg-1/transition"), anyMap(), any()))
                .thenReturn(Map.of("change", Map.of("sys_id", "chg-1")));

        mockMvc.perform(post("/integration/changes/chg-1/transition")
                        .with(jwt()
                                .jwt(j -> j.subject("sanchit-id").claim("username", "sanchit").claim("roles", List.of("MANAGER")))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetState\":\"-1\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/integration/changes/chg-1/transition")
                        .with(jwt()
                                .jwt(j -> j.subject("yashasvi-id").claim("username", "yashasvi").claim("roles", List.of("MANAGER_ADMIN")))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetState\":\"-1\",\"workNotes\":\"Starting implementation\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.change.sys_id").value("chg-1"));

        verify(client).invokeUnifiedItsmWrite(
                eq("POST"),
                eq("/changes/chg-1/transition"),
                argThat(map -> "-1".equals(map.get("targetState")) && "Starting implementation".equals(map.get("workNotes"))),
                any());
    }
}
