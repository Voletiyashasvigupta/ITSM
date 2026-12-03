package com.northstar.request.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.northstar.request.client.AuthServiceClient;
import com.northstar.request.dto.RequestDetailsResponse;
import com.northstar.request.dto.RequestSubmission;
import com.northstar.request.entity.RequestStatus;
import com.northstar.request.entity.ServiceRequestEntity;
import com.northstar.request.integration.ServiceNowRequestClient;
import com.northstar.request.integration.ServiceNowStatusMapper;
import com.northstar.request.repository.ApprovalRepository;
import com.northstar.request.repository.OutboxMessageRepository;
import com.northstar.request.repository.RequestHistoryRepository;
import com.northstar.request.repository.ServiceRequestRepository;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class LocalRequestReviewGateTest {

    @Test
    @SuppressWarnings("unchecked")
    void completeReview_patchesServiceNowWithReviewFlagState2AndLegacyCorrelationDisplay() throws Exception {
        ServiceRequestRepository requests = mock(ServiceRequestRepository.class);
        RequestHistoryRepository history = mock(RequestHistoryRepository.class);
        AuthServiceClient authClient = mock(AuthServiceClient.class);
        ServiceNowRequestClient snClient = mock(ServiceNowRequestClient.class);
        ObjectMapper mapper = new ObjectMapper();
        ServiceNowStatusMapper statusMapper = new ServiceNowStatusMapper("u_manager_reviewed");

        ServiceRequestEntity entity = new ServiceRequestEntity(
                "idem-review-1", "Asset Request", "Laptop needed",
                "alex", "alex", "sarah",
                mapper.writeValueAsString(Map.of("serviceNowStage", "review", "u_manager_reviewed", "false")));
        entity.setStatus(RequestStatus.APPROVED);
        entity.setServiceNowNumber("REQ0010500");
        entity.setExternalLink("sn-ritm-sys-1", "servicenow");
        UUID id = entity.getId();

        when(requests.findById(id)).thenReturn(Optional.of(entity));

        LocalRequestServiceImpl service = new LocalRequestServiceImpl(
                requests, history, mapper, new RequestStateMachine(), authClient, snClient, statusMapper);

        RequestDetailsResponse res = service.completeReview(id, "sarah", "Verified team need");

        assertEquals(RequestStatus.IN_PROGRESS, res.status());
        assertEquals("true", res.fields().get("u_manager_reviewed"));
        assertEquals("MANAGER_REVIEWED", res.fields().get("serviceNowCorrelationDisplay"));

        ArgumentCaptor<Map<String, Object>> payloadCaptor = ArgumentCaptor.forClass(Map.class);
        verify(snClient).updateRequest(eq("sn-ritm-sys-1"), payloadCaptor.capture());
        Map<String, Object> sent = payloadCaptor.getValue();
        assertEquals(Boolean.TRUE, sent.get("u_manager_reviewed"));
        assertEquals("2", sent.get("state"));
        assertEquals("MANAGER_REVIEWED", sent.get("correlation_display"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void writer_assetRequestSubmission_writesConfiguredReviewFlagOnCreatePayload() {
        ServiceRequestRepository requests = mock(ServiceRequestRepository.class);
        OutboxMessageRepository outbox = mock(OutboxMessageRepository.class);
        ApprovalRepository approvals = mock(ApprovalRepository.class);
        RequestHistoryRepository history = mock(RequestHistoryRepository.class);
        ServiceNowRequestClient snClient = mock(ServiceNowRequestClient.class);
        ObjectMapper mapper = new ObjectMapper();

        when(snClient.createRequest(any())).thenReturn(Map.of("request_number", "REQ0010555", "sys_id", "sn-sys-555"));
        when(requests.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        RequestSubmissionWriter writer = new RequestSubmissionWriter(
                requests, outbox, mapper, approvals, history, snClient, "u_manager_reviewed");

        writer.create("idem-create-1", "alex", new RequestSubmission(
                "Asset Request", "Need workstation", "alex", "sarah",
                Map.of("employeeId", "EMP-10005", "assetType", "Laptop", "assetModel", "Standard Laptop")));

        ArgumentCaptor<Map<String, Object>> payloadCaptor = ArgumentCaptor.forClass(Map.class);
        verify(snClient).createRequest(payloadCaptor.capture());
        assertEquals(Boolean.FALSE, payloadCaptor.getValue().get("u_manager_reviewed"));
    }
}
