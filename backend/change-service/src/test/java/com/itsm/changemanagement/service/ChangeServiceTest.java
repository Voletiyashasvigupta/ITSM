package com.itsm.changemanagement.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.itsm.changemanagement.entity.*;
import com.itsm.changemanagement.exception.ApiExceptions;
import com.itsm.changemanagement.integration.ServiceNowChangeClient;
import com.itsm.changemanagement.repository.ChangeHistoryRepository;
import com.itsm.changemanagement.repository.ChangeRequestRepository;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ChangeServiceTest {

    @Mock
    private ChangeRequestRepository repo;

    @Mock
    private ChangeHistoryRepository history;

    @Mock
    private ServiceNowChangeClient serviceNowClient;

    private ChangeService service;

    @BeforeEach
    void setUp() {
        service = new ChangeService(repo, history, serviceNowClient);
    }

    @Test
    void create_validPayload_savesDraftAndAppliesServiceNowNumber() {
        // Arrange
        when(repo.save(any(ChangeRequest.class))).thenAnswer(inv -> {
            ChangeRequest cr = inv.getArgument(0);
            if (cr.getId() == null) cr.setId(42L);
            return cr;
        });
        when(serviceNowClient.createChange(any())).thenReturn(Map.of("number", "CHG0040123", "sys_id", "0123456789abcdef0123456789abcdef"));
        when(serviceNowClient.getChange("0123456789abcdef0123456789abcdef"))
                .thenReturn(Map.of("number", "CHG0040123", "sys_id", "0123456789abcdef0123456789abcdef"));

        Map<String, Object> input = Map.of(
                "shortDescription", "Upgrade DB pool",
                "detailedDescription", "Increase connection limit to 200",
                "requestedBy", "neha",
                "requesterEmail", "core.dba@northstar.local",
                "department", "IT",
                "changeType", "NORMAL",
                "category", "DATABASE",
                "priority", "HIGH",
                "riskLevel", "MEDIUM");

        // Act
        ChangeRequest created = service.create(input);

        // Assert
        assertEquals("CHG0040123", created.getChangeNumber());
        assertEquals("0123456789abcdef0123456789abcdef", created.getServiceNowSysId());
        assertEquals("SYNCED", created.getServiceNowSyncStatus());
        assertEquals(ChangeStatus.DRAFT, created.getStatus());
        verify(history).save(any(ChangeHistory.class));
    }

    @Test
    void create_withoutRemoteMapping_preservesLocalChangeAndMarksSyncFailed() {
        when(repo.save(any(ChangeRequest.class))).thenAnswer(inv -> {
            ChangeRequest cr = inv.getArgument(0);
            if (cr.getId() == null) cr.setId(43L);
            return cr;
        });
        when(serviceNowClient.createChange(any())).thenReturn(null);
        Map<String, Object> input = Map.of(
                "shortDescription", "Rotate service credentials",
                "detailedDescription", "Replace the integration credential",
                "requestedBy", "neha",
                "requesterEmail", "core.dba@northstar.local",
                "department", "IT",
                "changeType", "NORMAL",
                "category", "DATABASE",
                "priority", "HIGH",
                "riskLevel", "MEDIUM");

        ChangeRequest created = service.create(input);

        assertTrue(created.getChangeNumber().startsWith("CHG-"));
        assertNull(created.getServiceNowSysId());
        assertEquals("FAILED", created.getServiceNowSyncStatus());
        assertNotNull(created.getServiceNowSyncError());
        verify(repo, times(2)).save(any(ChangeRequest.class));
    }

    @Test
    void syncChange_existingMappingReadsWithoutCreatingDuplicate() {
        ChangeRequest existing = new ChangeRequest();
        existing.setId(44L);
        existing.setServiceNowSysId("bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb");
        existing.setChangeNumber("CHG0040044");
        when(repo.findById(44L)).thenReturn(Optional.of(existing));
        when(serviceNowClient.getChange(existing.getServiceNowSysId())).thenReturn(
                Map.of("sys_id", existing.getServiceNowSysId(), "number", "CHG0040044"));
        when(serviceNowClient.updateChange(eq(existing.getServiceNowSysId()), any())).thenReturn(
                Map.of("sys_id", existing.getServiceNowSysId(), "number", "CHG0040044"));
        when(repo.save(any(ChangeRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        ChangeRequest result = service.syncChange(44L);

        assertEquals("SYNCED", result.getServiceNowSyncStatus());
        verify(serviceNowClient).updateChange(eq(existing.getServiceNowSysId()), any());
        verify(serviceNowClient, never()).createChange(any());
    }

    @Test
    void create_missingRequiredFields_throwsInvalidException() {
        Map<String, Object> incomplete = Map.of("shortDescription", "Only title");
        assertThrows(ApiExceptions.Invalid.class, () -> service.create(incomplete));
    }

    @Test
    void transition_invalidTransition_throwsConflictException() {
        ChangeRequest cr = new ChangeRequest();
        cr.setId(7L);
        cr.setStatus(ChangeStatus.DRAFT);
        when(repo.findById(7L)).thenReturn(Optional.of(cr));

        assertThrows(ApiExceptions.Conflict.class,
                () -> service.transition(7L, ChangeStatus.CLOSED, "admin", "Skip lifecycle"));
    }

    @Test
    void approve_emergencyChangeWithoutJustification_throwsInvalidException() {
        ChangeRequest cr = new ChangeRequest();
        cr.setId(8L);
        cr.setStatus(ChangeStatus.PENDING_APPROVAL);
        cr.setChangeType(ChangeType.EMERGENCY);
        when(repo.findById(8L)).thenReturn(Optional.of(cr));

        assertThrows(ApiExceptions.Invalid.class,
                () -> service.approve(8L, Map.of("approvedBy", "sanchit", "comments", "Urgent"), true));
    }

    @Test
    void approve_pendingNormalChange_transitionsToApprovedAndLogsAudit() {
        ChangeRequest cr = new ChangeRequest();
        cr.setId(9L);
        cr.setStatus(ChangeStatus.PENDING_APPROVAL);
        cr.setChangeType(ChangeType.NORMAL);
        when(repo.findById(9L)).thenReturn(Optional.of(cr));
        when(repo.save(any(ChangeRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        ChangeRequest approved = service.approve(
                9L, Map.of("approvedBy", "sanchit", "comments", "CAB approved"), true);

        assertEquals(ChangeStatus.APPROVED, approved.getStatus());
        assertEquals("sanchit", approved.getApprovedBy());
        verify(history).save(any(ChangeHistory.class));
    }

    @Test
    void review_rejectedDecision_transitionsToRejected() {
        ChangeRequest cr = new ChangeRequest();
        cr.setId(10L);
        cr.setStatus(ChangeStatus.UNDER_REVIEW);
        when(repo.findById(10L)).thenReturn(Optional.of(cr));
        when(repo.save(any(ChangeRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        Map<String, Object> body = new HashMap<>();
        body.put("reviewer", "sarah");
        body.put("decision", "REJECTED");
        body.put("comments", "Missing rollback validation");

        ChangeRequest reviewed = service.review(10L, body);

        assertEquals(ChangeStatus.REJECTED, reviewed.getStatus());
        assertEquals("sarah", reviewed.getReviewer());
    }
}
