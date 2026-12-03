package com.northstar.request.integration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import com.northstar.request.entity.RequestStatus;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ServiceNowStatusMapperTest {

    private ServiceNowStatusMapper mapper;

    @BeforeEach
    void setUp() {
        mapper = new ServiceNowStatusMapper();
    }

    @Test
    void mapsRejectionCorrectly() {
        assertEquals(RequestStatus.REJECTED,
                mapper.mapToLocalStatus("rejected", "1", "waiting_for_approval", RequestStatus.PENDING_APPROVAL));
        assertEquals(RequestStatus.REJECTED,
                mapper.mapToLocalStatus("requested", "4", "closed_incomplete", RequestStatus.PENDING_APPROVAL));
    }

    @Test
    void mapsCancellationCorrectly() {
        assertEquals(RequestStatus.CANCELLED,
                mapper.mapToLocalStatus("not_requested", "7", "closed_skipped", RequestStatus.PENDING_APPROVAL));
        assertEquals(RequestStatus.CANCELLED,
                mapper.mapToLocalStatus("not_requested", "8", "closed_cancelled", RequestStatus.PENDING_APPROVAL));
        assertEquals(RequestStatus.CANCELLED,
                mapper.mapToLocalStatus("requested", "1", "cancelled", RequestStatus.PENDING_APPROVAL));
    }

    @Test
    void mapsCompletionCorrectly() {
        assertEquals(RequestStatus.COMPLETED,
                mapper.mapToLocalStatus("approved", "3", "complete", RequestStatus.IN_PROGRESS));
        assertEquals(RequestStatus.COMPLETED,
                mapper.mapToLocalStatus("approved", "3", "closed_complete", RequestStatus.APPROVED));
    }

    @Test
    void mapsFulfillmentAndDeliveryToInProgress() {
        assertEquals(RequestStatus.IN_PROGRESS,
                mapper.mapToLocalStatus("approved", "2", "fulfillment", RequestStatus.APPROVED));
        assertEquals(RequestStatus.IN_PROGRESS,
                mapper.mapToLocalStatus("approved", "2", "delivery", RequestStatus.APPROVED));
    }

    @Test
    void mapsApprovalCorrectly() {
        assertEquals(RequestStatus.APPROVED,
                mapper.mapToLocalStatus("approved", "1", "waiting_for_approval", RequestStatus.PENDING_APPROVAL));
        assertEquals(RequestStatus.APPROVED,
                mapper.mapToLocalStatus("requested", "1", "request_approved", RequestStatus.PENDING_APPROVAL));
    }

    @Test
    void mapsPendingApprovalCorrectly() {
        assertEquals(RequestStatus.PENDING_APPROVAL,
                mapper.mapToLocalStatus("requested", "1", "waiting_for_approval", RequestStatus.SUBMITTED));
    }

    @Test
    void mapsAssetRequestReviewGateAndOutOfStockHoldCorrectly() {
        assertEquals(RequestStatus.APPROVED,
                mapper.mapToLocalStatus("approved", "2", "review", RequestStatus.PENDING_APPROVAL));
        assertEquals(RequestStatus.IN_PROGRESS,
                mapper.mapToLocalStatus("approved", "-5", "fulfillment", RequestStatus.APPROVED));
        assertEquals(RequestStatus.REJECTED,
                mapper.mapToLocalStatus("rejected", "4", "new_stage_2", RequestStatus.PENDING_APPROVAL));
    }

    @Test
    void reviewGate_fieldPresentAndTrue_mapsToInProgress() {
        Map<String, Object> snData = Map.of(
                "u_manager_reviewed", true,
                "correlation_display", "AWAITING_MANAGER_REVIEW");
        assertFalse(mapper.isAwaitingManagerReview("review", snData));
        assertEquals(RequestStatus.IN_PROGRESS,
                mapper.mapToLocalStatus("approved", "2", "review", snData, RequestStatus.APPROVED));
    }

    @Test
    void reviewGate_fieldPresentAndFalse_mapsToApprovedEvenIfCorrelationDisplaySet() {
        Map<String, Object> snData = Map.of(
                "u_manager_reviewed", "false",
                "correlation_display", "MANAGER_REVIEWED");
        assertTrue(mapper.isAwaitingManagerReview("review", snData));
        assertEquals(RequestStatus.APPROVED,
                mapper.mapToLocalStatus("approved", "2", "review", snData, RequestStatus.PENDING_APPROVAL));
    }

    @Test
    void reviewGate_fieldAbsent_fallsBackToCorrelationDisplay() {
        Map<String, Object> awaitingData = Map.of("correlation_display", "AWAITING_MANAGER_REVIEW");
        assertTrue(mapper.isAwaitingManagerReview("review", awaitingData));
        assertEquals(RequestStatus.APPROVED,
                mapper.mapToLocalStatus("approved", "2", "review", awaitingData, RequestStatus.PENDING_APPROVAL));

        Map<String, Object> reviewedData = Map.of("correlation_display", "MANAGER_REVIEWED");
        assertFalse(mapper.isAwaitingManagerReview("review", reviewedData));
        assertEquals(RequestStatus.IN_PROGRESS,
                mapper.mapToLocalStatus("approved", "2", "review", reviewedData, RequestStatus.APPROVED));
    }

    @Test
    void reviewGate_customConfiguredFieldName_respected() {
        ServiceNowStatusMapper customMapper = new ServiceNowStatusMapper("u_custom_review_gate");
        assertEquals("u_custom_review_gate", customMapper.getReviewFlagField());
        assertFalse(customMapper.isAwaitingManagerReview("review", Map.of("u_custom_review_gate", "true")));
        assertTrue(customMapper.isAwaitingManagerReview("review", Map.of("u_custom_review_gate", "false")));
    }

    @Test
    void syncFailed_recoversToActiveLifecycleStatusWhenServiceNowSyncs() {
        assertEquals(RequestStatus.APPROVED,
                mapper.mapToLocalStatus("approved", "1", "request_approved", RequestStatus.SYNC_FAILED));
        assertEquals(RequestStatus.PENDING_APPROVAL,
                mapper.mapToLocalStatus("requested", "1", "waiting_for_approval", RequestStatus.SYNC_FAILED));
    }
}
