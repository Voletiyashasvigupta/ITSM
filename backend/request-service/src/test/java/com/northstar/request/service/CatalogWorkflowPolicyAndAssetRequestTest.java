package com.northstar.request.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.northstar.request.client.AuthServiceClient;
import com.northstar.request.dto.RequestSubmission;
import com.northstar.request.dto.RequestSubmissionResponse;
import com.northstar.request.entity.RequestStatus;
import com.northstar.request.repository.ServiceRequestRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class CatalogWorkflowPolicyAndAssetRequestTest {

    private ServiceRequestRepository repository;
    private RequestSubmissionWriter writer;
    private AuthServiceClient authClient;
    private RequestSubmissionService service;

    @BeforeEach
    void setUp() {
        repository = mock(ServiceRequestRepository.class);
        writer = mock(RequestSubmissionWriter.class);
        authClient = mock(AuthServiceClient.class);
        service = new RequestSubmissionService(repository, writer, authClient);
    }

    @Test
    void policy_flow1AutoApprovedItems_detectedCorrectly() {
        assertTrue(CatalogWorkflowPolicy.isAutoApproved("MacBook Air Power Adapter", Map.of()));
        assertTrue(CatalogWorkflowPolicy.isAutoApproved("Password & Credential Reset", Map.of()));
        assertTrue(CatalogWorkflowPolicy.isAutoApproved("Standard Software Installation", Map.of()));
        assertTrue(CatalogWorkflowPolicy.isAutoApproved("Request Corporate Email Alias", Map.of()));
        assertTrue(CatalogWorkflowPolicy.isAutoApproved("Asset purchase", Map.of("estimatedBudget", "450")));
        assertFalse(CatalogWorkflowPolicy.isAutoApproved("Asset purchase", Map.of("estimatedBudget", "1500")));
        assertFalse(CatalogWorkflowPolicy.isAutoApproved("Standard Laptop", Map.of()));
        assertFalse(CatalogWorkflowPolicy.isAutoApproved("Asset Request", Map.of()));
    }

    @Test
    void policy_approverAndFulfillmentGroups_matchBothFlows() {
        assertEquals("Database", CatalogWorkflowPolicy.resolveApproverGroup("Database Access"));
        assertEquals("Database", CatalogWorkflowPolicy.resolveApproverGroup("Cloud & Database Access Grant"));
        assertEquals("IT Securities", CatalogWorkflowPolicy.resolveApproverGroup("VPN & Remote Access Gateway"));
        assertEquals("Identity & Access Admin", CatalogWorkflowPolicy.resolveApproverGroup("Role Delegation & Group Rights"));
        assertEquals("Datacenter Engineering", CatalogWorkflowPolicy.resolveApproverGroup("Access"));
        assertEquals("Datacenter Engineering", CatalogWorkflowPolicy.resolveApproverGroup("Cloud Provisioning"));
        assertEquals("Northstar - Management & Administration", CatalogWorkflowPolicy.resolveApproverGroup("Standard Laptop"));

        assertEquals("Asset Support Team", CatalogWorkflowPolicy.resolveFulfillmentGroup("Asset Request"));
        assertEquals("Asset Support Team", CatalogWorkflowPolicy.resolveFulfillmentGroup("Standard Laptop"));
        assertEquals("Database", CatalogWorkflowPolicy.resolveFulfillmentGroup("Access"));
        assertEquals("IT Securities", CatalogWorkflowPolicy.resolveFulfillmentGroup("VPN & Remote Access Gateway"));
        assertEquals("Software", CatalogWorkflowPolicy.resolveFulfillmentGroup("Adobe Acrobat Pro"));
        assertEquals("Northstar - Service Desk", CatalogWorkflowPolicy.resolveFulfillmentGroup("Conference Room Reservations"));
    }

    @Test
    void assetRequest_missingEmployeeIdOrInvalidTypeOrPastDate_rejectedWithBadRequest() {
        String futureDate = LocalDate.now().plusDays(3).toString();
        String pastDate = LocalDate.now().minusDays(1).toString();

        // Missing employeeId
        assertThrows(ResponseStatusException.class, () -> service.submit(
                "ar-1", "alex", List.of("EMPLOYEE"), null,
                new RequestSubmission("Asset Request", "Laptop needed", null, "mgr-1",
                        Map.of("assetType", "Laptop", "assetModel", "MacBook Pro 16", "businessJustification", "Dev", "requiredDate", futureDate))));

        // Invalid assetType
        assertThrows(ResponseStatusException.class, () -> service.submit(
                "ar-2", "alex", List.of("EMPLOYEE"), null,
                new RequestSubmission("Asset Request", "Printer needed", null, "mgr-1",
                        Map.of("employeeId", "EMP-10005", "assetType", "Printer", "assetModel", "HP Laser", "businessJustification", "Ops", "requiredDate", futureDate))));

        // Past requiredDate
        assertThrows(ResponseStatusException.class, () -> service.submit(
                "ar-3", "alex", List.of("EMPLOYEE"), null,
                new RequestSubmission("Asset Request", "Laptop needed", null, "mgr-1",
                        Map.of("employeeId", "EMP-10005", "assetType", "Laptop", "assetModel", "MacBook Pro 16", "businessJustification", "Dev", "requiredDate", pastDate))));
    }

    @Test
    void assetRequest_validPayload_normalizesReasonAndDateAndSubmits() {
        String futureDate = LocalDate.now().plusDays(5).toString();
        when(writer.create(anyString(), anyString(), any())).thenReturn(
                new RequestSubmissionResponse(UUID.randomUUID(), "REQ0010200", "Asset Request", "alex", "alex",
                        RequestStatus.PENDING_APPROVAL, "REQ0010200", Instant.now()));

        RequestSubmissionResponse resp = service.submit(
                "ar-valid", "alex", List.of("EMPLOYEE"), null,
                new RequestSubmission("Asset Request", "Monitor upgrade", null, "mgr-1",
                        Map.of(
                                "employeeId", "EMP-10005",
                                "department", "Software Engineering",
                                "assetType", "Monitor",
                                "assetModel", "Standard 24\" Monitor",
                                "businessJustification", "Dual display for code reviews",
                                "requiredDate", futureDate
                        )));

        assertNotNull(resp);
        assertEquals("REQ0010200", resp.requestNumber());
        verify(writer).create(eq("ar-valid"), eq("alex"), argThat(sub ->
                "Dual display for code reviews".equals(sub.fields().get("reason"))
                        && "Monitor".equals(sub.fields().get("assetType"))));
    }

    @Test
    void enrichServiceNowVariables_populatesCatalogItemSysIdForAllMappedServices() {
        assertEquals("3cecd2350a0a0a6a013a3a35a5e41c07",
                CatalogWorkflowPolicy.resolveCatalogItemSysId("Development Laptop (PC - Dell XPS 13)"));
        assertEquals("774906834fbb4200086eeed18110c737",
                CatalogWorkflowPolicy.resolveCatalogItemSysId("Developer Workstation & Laptop"));
        assertEquals("f9f7943e2f7c1b107528118a6fa4e3e8",
                CatalogWorkflowPolicy.resolveCatalogItemSysId("Asset Request"));

        Map<String, String> fields = new java.util.HashMap<>();
        fields.put("reason", "Need XPS 13 for project");
        Map<String, Object> snVars = new java.util.HashMap<>();
        CatalogWorkflowPolicy.enrichServiceNowVariables("Development Laptop (PC - Dell XPS 13)", fields, snVars);
        assertEquals("3cecd2350a0a0a6a013a3a35a5e41c07", fields.get("cat_item"));
    }
}
