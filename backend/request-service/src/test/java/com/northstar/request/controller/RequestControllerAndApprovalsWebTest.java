package com.northstar.request.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.northstar.request.config.RequestSecurityConfiguration;
import com.northstar.request.dto.ApprovalResponse;
import com.northstar.request.dto.RequestDetailsResponse;
import com.northstar.request.dto.RequestSubmissionResponse;
import com.northstar.request.entity.RequestStatus;
import com.northstar.request.service.LocalApprovalService;
import com.northstar.request.service.LocalRequestService;
import com.northstar.request.service.RequestSubmissionService;
import java.time.Instant;
import java.util.List;
import java.util.Map;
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
        value = {RequestController.class, ApprovalsController.class},
        properties = {
                "security.jwt.secret=test-secret-that-is-at-least-thirty-two-bytes-long",
                "security.jwt.issuer=northstar-auth",
                "security.jwt.audience=northstar-portal"
        })
@Import(RequestSecurityConfiguration.class)
@ImportAutoConfiguration({
        SecurityAutoConfiguration.class,
        ServletWebSecurityAutoConfiguration.class,
        OAuth2ResourceServerAutoConfiguration.class
})
class RequestControllerAndApprovalsWebTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private RequestSubmissionService submissions;

    @MockitoBean
    private LocalRequestService requests;

    @MockitoBean
    private LocalApprovalService approvals;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Test
    void updateStatus_employeeRole_returns403Forbidden() throws Exception {
        UUID reqId = UUID.randomUUID();

        mockMvc.perform(patch("/api/requests/{id}/status", reqId)
                        .with(jwt().jwt(j -> j.subject("alex").claim("roles", List.of("EMPLOYEE"))))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"APPROVED\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void updateStatus_managerRole_returns200AndTransitionsState() throws Exception {
        UUID reqId = UUID.randomUUID();
        RequestDetailsResponse updated = new RequestDetailsResponse(
                reqId, "REQ0010099", "Standard Laptop", "Laptop request", "alex", "alex", "sarah",
                RequestStatus.IN_PROGRESS, null, null, Map.of(), Instant.now(), Instant.now());
        when(requests.transition(reqId, "sarah", RequestStatus.IN_PROGRESS)).thenReturn(updated);

        mockMvc.perform(patch("/api/requests/{id}/status", reqId)
                        .with(jwt().jwt(j -> j.subject("sarah").claim("roles", List.of("MANAGER"))))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"IN_PROGRESS\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"));
    }

    @Test
    void submit_authenticatedEmployee_returns202Accepted() throws Exception {
        UUID reqId = UUID.randomUUID();
        when(submissions.submit(eq("idem-123"), eq("alex"), eq(List.of("EMPLOYEE")), eq("alex"), any()))
                .thenReturn(new RequestSubmissionResponse(
                        reqId, "REQ0010100", "Standard Laptop", "alex", "alex",
                        RequestStatus.PENDING_APPROVAL, null, Instant.now()));

        String payload = """
                {
                  "serviceName": "Standard Laptop",
                  "description": "Developer workstation",
                  "fields": { "item": "Lenovo Carbon X1" }
                }
                """;

        mockMvc.perform(post("/api/requests")
                        .with(jwt().jwt(j -> j.subject("alex").claim("roles", List.of("EMPLOYEE"))))
                        .header("Idempotency-Key", "idem-123")
                        .header("X-Authenticated-User", "alex")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.requestNumber").value("REQ0010100"));
    }

    @Test
    void approve_managerJwt_delegatesToLocalApprovalService() throws Exception {
        UUID approvalId = UUID.randomUUID();
        UUID reqId = UUID.randomUUID();
        when(approvals.decide(approvalId, "sarah", false, true, "Approved")).thenReturn(
                new ApprovalResponse(approvalId, reqId, "REQ0010101", "VPN", "alex",
                        "sarah", "APPROVED", "Approved", Instant.now(), Instant.now()));

        mockMvc.perform(post("/api/approvals/{id}/approve", approvalId)
                        .with(jwt().jwt(j -> j.subject("sarah").claim("roles", List.of("MANAGER"))))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVED\",\"comment\":\"Approved\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.decision").value("APPROVED"));

        verify(approvals).decide(approvalId, "sarah", false, true, "Approved");
    }

    @Test
    void completeReview_employeeForbidden_managerAllowed() throws Exception {
        UUID reqId = UUID.randomUUID();
        mockMvc.perform(post("/api/requests/{id}/review", reqId)
                        .with(jwt().jwt(j -> j.subject("alex").claim("roles", List.of("EMPLOYEE")))))
                .andExpect(status().isForbidden());

        RequestDetailsResponse reviewed = new RequestDetailsResponse(
                reqId, "REQ0010201", "Asset Request", "Laptop", "alex", "alex", "sarah",
                RequestStatus.IN_PROGRESS, "sn1", "servicenow",
                Map.of("workflowStage", "FULFILLMENT", "u_manager_reviewed", "true"),
                Instant.now(), Instant.now());
        when(requests.completeReview(reqId, "sarah", "Verified")).thenReturn(reviewed);

        mockMvc.perform(post("/api/requests/{id}/review", reqId)
                        .with(jwt().jwt(j -> j.subject("sarah").claim("roles", List.of("MANAGER"))))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notes\":\"Verified\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.fields.u_manager_reviewed").value("true"));
    }

    @Test
    void completeFulfillment_assetTechnicianAllowed_returnsCompleted() throws Exception {
        UUID reqId = UUID.randomUUID();
        RequestDetailsResponse closed = new RequestDetailsResponse(
                reqId, "REQ0010202", "Asset Request", "Laptop", "alex", "alex", "sarah",
                RequestStatus.COMPLETED, "sn2", "servicenow", Map.of("allocatedAssetTag", "ASSET-1042"),
                Instant.now(), Instant.now());
        when(requests.completeFulfillment(reqId, "emily", "ASSET-1042", "Delivered")).thenReturn(closed);

        mockMvc.perform(post("/api/requests/{id}/fulfill", reqId)
                        .with(jwt().jwt(j -> j.subject("emily").claim("roles", List.of("ASSET_TECHNICIAN"))))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assetTag\":\"ASSET-1042\",\"notes\":\"Delivered\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"));
    }
}
