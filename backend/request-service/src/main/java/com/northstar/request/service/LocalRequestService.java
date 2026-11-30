package com.northstar.request.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.northstar.request.client.AuthServiceClient;
import com.northstar.request.dto.RequestDetailsResponse;
import com.northstar.request.dto.RequestHistoryResponse;
import com.northstar.request.entity.ServiceRequestEntity;
import com.northstar.request.entity.RequestStatus;
import com.northstar.request.entity.RequestHistoryEntity;
import com.northstar.request.repository.RequestHistoryRepository;
import com.northstar.request.repository.ServiceRequestRepository;
import com.northstar.request.integration.ServiceNowRequestClient;
import com.northstar.request.integration.ServiceNowStatusMapper;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Service interface governing local request retrieval, cancellation, audit history, and state transitions
 * with reporting hierarchy scoping for managers.
 */
public interface LocalRequestService {

    /**
     * Lists paginated requests visible to the actor based on role and reporting hierarchy.
     */
    Page<RequestDetailsResponse> list(String actor, boolean isAdmin, boolean isManager, Pageable pageable);

    /**
     * Retrieves full details for a request, verifying view permissions against hierarchy.
     */
    RequestDetailsResponse get(UUID id, String actor, boolean isAdmin, boolean isManager);

    /**
     * Retrieves the chronological timeline history for a request.
     */
    List<RequestHistoryResponse> history(UUID id, String actor, boolean isAdmin, boolean isManager);

    /**
     * Transitions a request to a target status according to state machine rules.
     */
    RequestDetailsResponse transition(UUID id, String actor, RequestStatus target);

    /**
     * Cancels an eligible request.
     */
    RequestDetailsResponse cancel(UUID id, String actor, boolean isAdmin, boolean isManager);

    /**
     * Synchronizes request state, approval, and timeline with live ServiceNow outcomes.
     */
    RequestDetailsResponse sync(UUID id, String actor, boolean isAdmin, boolean isManager);

    /**
     * Retries ServiceNow synchronization or submission following a failure or outage.
     */
    RequestDetailsResponse retry(UUID id, String actor, boolean isAdmin, boolean isManager);

    /**
     * Generates a sequential request ticket number (REQ0010001).
     */
    String generateNextNumber();
}

/**
 * Default implementation of {@link LocalRequestService}.
 */
@Service
class LocalRequestServiceImpl implements LocalRequestService {
    private final ServiceRequestRepository requests;
    private final RequestHistoryRepository history;
    private final ObjectMapper mapper;
    private final RequestStateMachine stateMachine;
    private final AuthServiceClient authClient;
    private final ServiceNowRequestClient serviceNowClient;
    private final ServiceNowStatusMapper statusMapper;

    LocalRequestServiceImpl(ServiceRequestRepository requests, RequestHistoryRepository history, ObjectMapper mapper,
                            RequestStateMachine stateMachine, AuthServiceClient authClient,
                            ServiceNowRequestClient serviceNowClient) {
        this(requests, history, mapper, stateMachine, authClient, serviceNowClient, new ServiceNowStatusMapper());
    }

    @org.springframework.beans.factory.annotation.Autowired
    LocalRequestServiceImpl(ServiceRequestRepository requests, RequestHistoryRepository history, ObjectMapper mapper,
                            RequestStateMachine stateMachine, AuthServiceClient authClient,
                            ServiceNowRequestClient serviceNowClient, ServiceNowStatusMapper statusMapper) {
        this.requests = requests;
        this.history = history;
        this.mapper = mapper;
        this.stateMachine = stateMachine;
        this.authClient = authClient;
        this.serviceNowClient = serviceNowClient;
        this.statusMapper = statusMapper != null ? statusMapper : new ServiceNowStatusMapper();
    }

    @Override
    public Page<RequestDetailsResponse> list(String actor, boolean isAdmin, boolean isManager, Pageable pageable) {
        if (isAdmin) {
            return requests.findByServiceNameNotOrRequesterIdOrRequestedForIdOrApproverIdOrderByCreatedAtDesc(
                    "People support", actor, actor, actor, pageable).map(this::toResponse);
        }
        if (isManager) {
            List<String> subordinates = authClient.getSubordinateIds(actor);
            if (!subordinates.isEmpty()) {
                List<String> scopedActors = new ArrayList<>(subordinates);
                scopedActors.add(actor);
                return requests.findByRequesterIdInOrRequestedForIdInOrApproverIdOrderByCreatedAtDesc(
                        scopedActors, scopedActors, actor, pageable).map(this::toResponse);
            }
        }
        return requests.findByRequesterIdOrRequestedForIdOrApproverIdOrderByCreatedAtDesc(
                actor, actor, actor, pageable).map(this::toResponse);
    }

    @Override
    public RequestDetailsResponse get(UUID id, String actor, boolean isAdmin, boolean isManager) {
        ServiceRequestEntity r = find(id);
        assertRead(r, actor, isAdmin, isManager);
        if ("servicenow".equalsIgnoreCase(r.getExternalSystem()) && r.getExternalId() != null && !r.getExternalId().isBlank()) {
            try {
                sync(id, actor, isAdmin, isManager);
                r = find(id);
            } catch (Exception ignored) {}
        }
        if (r.getStatus() == RequestStatus.APPROVED && hasRequiredReviewData(r)) {
            completeITReview(r, "system", true);
        }
        return toResponse(r);
    }

    @Override
    @Transactional
    public RequestDetailsResponse sync(UUID id, String actor, boolean isAdmin, boolean isManager) {
        ServiceRequestEntity r = find(id);
        assertRead(r, actor, isAdmin, isManager);
        if (!"servicenow".equalsIgnoreCase(r.getExternalSystem()) || r.getExternalId() == null || r.getExternalId().isBlank()) {
            return toResponse(r);
        }
        try {
            Map<String, Object> snData = serviceNowClient.getRequest(r.getExternalId());
            if (snData != null) {
                String snState = snData.get("state") != null ? String.valueOf(snData.get("state")).trim() : "";
                String snStage = snData.get("stage") != null ? String.valueOf(snData.get("stage")).trim() : "";
                String snApproval = snData.get("approval") != null ? String.valueOf(snData.get("approval")).trim() : "";

                Map<String, String> fields = new HashMap<>();
                if (r.getFieldsJson() != null && !r.getFieldsJson().isBlank()) {
                    try {
                        fields = new HashMap<>(mapper.readValue(r.getFieldsJson(), new TypeReference<Map<String, String>>() {}));
                    } catch (Exception ignored) {}
                }
                if (!snApproval.isBlank()) fields.put("serviceNowApproval", snApproval);
                if (!snStage.isBlank()) fields.put("serviceNowStage", snStage);
                if (!snState.isBlank()) fields.put("serviceNowState", snState);

                if (snData.get("assignment_group") != null) {
                    Object grp = snData.get("assignment_group");
                    String grpStr = grp instanceof Map<?, ?> m ? String.valueOf(m.get("display_value") != null ? m.get("display_value") : m.get("value")) : String.valueOf(grp);
                    if (!grpStr.isBlank() && !"null".equalsIgnoreCase(grpStr)) fields.put("serviceNowAssignmentGroup", grpStr);
                }
                if (snData.get("assigned_to") != null) {
                    Object usr = snData.get("assigned_to");
                    String usrStr = usr instanceof Map<?, ?> m ? String.valueOf(m.get("display_value") != null ? m.get("display_value") : m.get("value")) : String.valueOf(usr);
                    if (!usrStr.isBlank() && !"null".equalsIgnoreCase(usrStr)) fields.put("serviceNowAssignedTo", usrStr);
                }
                try {
                    r.setFieldsJson(mapper.writeValueAsString(fields));
                } catch (Exception ignored) {}

                RequestStatus current = r.getStatus();
                RequestStatus target = statusMapper.mapToLocalStatus(snApproval, snState, snStage, current);

                // A manager-approved request with valid submitted details passes the lightweight
                // IT review automatically. Fulfillment remains open until ServiceNow reports all
                // catalog tasks complete (or its RITM reaches Closed Complete).
                if (current == RequestStatus.APPROVED && hasRequiredReviewData(r)
                        && target != RequestStatus.REJECTED && target != RequestStatus.CANCELLED) {
                    boolean externalAlreadyCompleted = target == RequestStatus.COMPLETED;
                    completeITReview(r, "system", !externalAlreadyCompleted);
                    current = r.getStatus();
                }

                // Ignore stale ServiceNow approval snapshots once local fulfillment has started.
                if (current == RequestStatus.IN_PROGRESS
                        && (target == RequestStatus.APPROVED || target == RequestStatus.PENDING_APPROVAL
                            || target == RequestStatus.SUBMITTED)) {
                    target = current;
                }

                if (target != null && target != current) {
                    r.setStatus(target);
                    history.save(new RequestHistoryEntity(id, "servicenow", "SERVICENOW_SYNC", current.name(), target.name(),
                            "Synced with ServiceNow (state=" + snState + ", stage=" + snStage + ", approval=" + snApproval + ")"));
                }
                r = requests.save(r);
            }
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "ServiceNow request synchronization failed", ex);
        }
        return toResponse(r);
    }

    @Override
    @Transactional
    public RequestDetailsResponse retry(UUID id, String actor, boolean isAdmin, boolean isManager) {
        ServiceRequestEntity r = find(id);
        assertRead(r, actor, isAdmin, isManager);

        Map<String, String> fields = new HashMap<>();
        if (r.getFieldsJson() != null && !r.getFieldsJson().isBlank()) {
            try {
                fields = new HashMap<>(mapper.readValue(r.getFieldsJson(), new TypeReference<Map<String, String>>() {}));
            } catch (Exception ignored) {}
        }

        // If already synced with valid external ID, just run sync to refresh state
        if ("servicenow".equalsIgnoreCase(r.getExternalSystem()) && r.getExternalId() != null && !r.getExternalId().isBlank()) {
            return sync(id, actor, isAdmin, isManager);
        }

        try {
            Map<String, Object> snPayload = new HashMap<>();
            snPayload.put("short_description", r.getServiceName());
            snPayload.put("correlation_id", r.getIdempotencyKey());
            snPayload.put("variables", new HashMap<>(fields));
            snPayload.put("description", r.getDescription());
            snPayload.put("special_instructions", fields.getOrDefault("specialInstructions", ""));
            String requestedFor = firstNonBlank(fields.get("username"), fields.get("userEmail"),
                    fields.get("email"), r.getRequestedForId());
            snPayload.put("requested_for", requestedFor);
            snPayload.put("opened_by", requestedFor);
            boolean autoApproved = isAutoApprovedAssetPurchase(r, fields);
            if (autoApproved) {
                snPayload.put("skip_approval", true);
            } else {
                String approver = firstNonBlank(fields.get("approverEmail"), fields.get("approverName"), r.getApproverId());
                if (approver != null) {
                    snPayload.put("approver", approver);
                    snPayload.put("approver_name", fields.getOrDefault("approverName", approver));
                }
            }

            String catItemId = fields.get("cat_item");
            if (catItemId == null || catItemId.isBlank()) catItemId = fields.get("catalogItemId");
            if (catItemId == null || catItemId.isBlank()) catItemId = fields.get("sys_id");
            if (catItemId != null && !catItemId.isBlank() && catItemId.length() == 32) {
                snPayload.put("cat_item", catItemId.trim());
            }

            int qty = 1;
            if (fields.containsKey("quantity")) {
                try { qty = Integer.parseInt(fields.get("quantity").replace("+", "").trim()); } catch (Exception ignored) {}
            }
            snPayload.put("quantity", qty);

            Map<String, Object> snResponse = serviceNowClient.createRequest(snPayload);
            if (snResponse != null) {
                String reqNum = snResponse.get("request_number") != null ? String.valueOf(snResponse.get("request_number")) : null;
                String ritmNum = snResponse.get("ritm_number") != null ? String.valueOf(snResponse.get("ritm_number")) : null;
                String primaryNum = reqNum != null ? reqNum : (snResponse.get("number") != null ? String.valueOf(snResponse.get("number")) : ritmNum);
                String primarySysId = snResponse.get("sys_id") != null ? String.valueOf(snResponse.get("sys_id")) : String.valueOf(snResponse.get("ritm_sys_id"));

                if (primaryNum != null && !primaryNum.isBlank()) {
                    r.setServiceNowNumber(primaryNum);
                    fields.put("serviceNowNumber", primaryNum);
                }
                if (reqNum != null) fields.put("serviceNowReqNumber", reqNum);
                if (ritmNum != null) fields.put("serviceNowRitmNumber", ritmNum);
                if (snResponse.get("request_sys_id") != null) fields.put("serviceNowReqSysId", String.valueOf(snResponse.get("request_sys_id")));
                if (snResponse.get("ritm_sys_id") != null) fields.put("serviceNowRitmSysId", String.valueOf(snResponse.get("ritm_sys_id")));

                if (primarySysId != null && !primarySysId.isBlank() && !"null".equals(primarySysId)) {
                    r.setExternalLink(primarySysId, "servicenow");
                }
                fields.put("syncStatus", "SYNCED");
                fields.remove("syncError");
                fields.remove("nextSyncAttemptAt");
                r.setFieldsJson(mapper.writeValueAsString(fields));
                r = requests.save(r);

                if (autoApproved && r.getExternalId() != null && !r.getExternalId().isBlank()) {
                    Map<String, Object> workflowUpdate = new HashMap<>();
                    workflowUpdate.put("approval", "approved");
                    workflowUpdate.put("state", "2");
                    workflowUpdate.put("work_notes", "Auto-approved under the $1,000 policy; required-data IT Review passed automatically and fulfillment started with Asset Support Team.");
                    serviceNowClient.updateRequest(r.getExternalId(), workflowUpdate);
                }

                history.save(new RequestHistoryEntity(id, actor, "SERVICENOW_MANUAL_RETRY_SUCCESS", null, r.getStatus().name(),
                        "Manual retry succeeded. Created ServiceNow record: " + primaryNum));
            }
        } catch (Exception ex) {
            int attempts = 1;
            try {
                if (fields.get("syncAttempts") != null) attempts = Integer.parseInt(fields.get("syncAttempts")) + 1;
            } catch (Exception ignored) {}
            fields.put("syncAttempts", String.valueOf(attempts));
            fields.put("syncStatus", attempts >= 5 ? "FAILED" : "PENDING_RETRY");
            fields.put("syncError", ex.getMessage() != null ? ex.getMessage() : ex.toString());
            try {
                r.setFieldsJson(mapper.writeValueAsString(fields));
            } catch (Exception ignored) {}
            requests.save(r);

            history.save(new RequestHistoryEntity(id, actor, "SERVICENOW_MANUAL_RETRY_FAILED", null, r.getStatus().name(),
                    "Manual retry failed: " + ex.getMessage()));
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "ServiceNow retry failed: " + ex.getMessage());
        }
        return toResponse(r);
    }

    @Override
    public String generateNextNumber() {
        long count = requests.count();
        return String.format("REQ%07d", 10001 + count);
    }

    @Override
    public List<RequestHistoryResponse> history(UUID id, String actor, boolean isAdmin, boolean isManager) {
        ServiceRequestEntity r = find(id);
        assertRead(r, actor, isAdmin, isManager);
        return history.findByRequestIdOrderByCreatedAtAsc(id).stream()
                .map(h -> new RequestHistoryResponse(h.getId(), h.getActorId(), h.getAction(), h.getFromStatus(), h.getToStatus(), h.getComment(), h.getCreatedAt()))
                .toList();
    }

    @Override
    @Transactional
    public RequestDetailsResponse transition(UUID id, String actor, RequestStatus target) {
        ServiceRequestEntity r = find(id);
        if ("People support".equals(r.getServiceName()) && !r.getRequesterId().equals(actor) && !r.getRequestedForId().equals(actor) && !Objects.equals(r.getApproverId(), actor)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Confidential People support request access is restricted");
        }
        RequestStatus from = r.getStatus();
        if (target == RequestStatus.APPROVED || target == RequestStatus.REJECTED || target == RequestStatus.PENDING_APPROVAL) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Manager approval decisions must use the approval workflow");
        }
        if (target == RequestStatus.IN_PROGRESS && from != RequestStatus.APPROVED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Complete IT Review before starting fulfillment");
        }
        if (target == RequestStatus.COMPLETED && from != RequestStatus.IN_PROGRESS) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Complete fulfillment before closing the request");
        }
        stateMachine.require(from, target);
        r.setStatus(target);
        String action = "STATUS_CHANGED";
        String comment = null;
        if (target == RequestStatus.IN_PROGRESS) {
            String group = isAssetPurchase(r.getServiceName()) ? "Asset Support Team" : "Service Fulfillment";
            updateWorkflowFields(r, "FULFILLMENT", group);
            action = "IT_REVIEW_COMPLETED";
            comment = "IT review completed; request automatically routed to " + group + ".";
            syncWorkflowStage(r, "2", "IT review completed; fulfillment has started.");
        } else if (target == RequestStatus.COMPLETED || target == RequestStatus.FULFILLED) {
            updateWorkflowFields(r, "CLOSED", null);
            action = "FULFILLMENT_COMPLETED";
            comment = "Fulfillment completed; request closed.";
            syncWorkflowStage(r, "3", "Fulfillment completed; request closed.");
        }
        history.save(new RequestHistoryEntity(id, actor, action, from.name(), target.name(), comment));
        return toResponse(r);
    }

    private void completeITReview(ServiceRequestEntity request, String actor, boolean updateServiceNow) {
        if (request.getStatus() != RequestStatus.APPROVED || !hasRequiredReviewData(request)) return;
        stateMachine.require(RequestStatus.APPROVED, RequestStatus.IN_PROGRESS);
        String group = isAssetPurchase(request.getServiceName()) ? "Asset Support Team" : "Service Fulfillment";
        request.setStatus(RequestStatus.IN_PROGRESS);
        updateWorkflowFields(request, "FULFILLMENT", group);
        requests.save(request);
        history.save(new RequestHistoryEntity(request.getId(), actor, "IT_REVIEW_AUTO_COMPLETED",
                RequestStatus.APPROVED.name(), RequestStatus.IN_PROGRESS.name(),
                "Required request details are present; IT Review passed automatically and fulfillment was routed to " + group + "."));
        if (updateServiceNow && request.getExternalId() != null && !request.getExternalId().isBlank()) {
            Map<String, Object> update = new HashMap<>();
            update.put("approval", "approved");
            update.put("state", "2");
            update.put("work_notes", "Required request details are present; IT Review passed automatically and fulfillment was routed to " + group + ".");
            serviceNowClient.updateRequest(request.getExternalId(), update);
        }
    }

    private static boolean hasRequiredReviewData(ServiceRequestEntity request) {
        return request.getServiceName() != null && !request.getServiceName().isBlank()
                && request.getDescription() != null && !request.getDescription().isBlank()
                && request.getRequesterId() != null && !request.getRequesterId().isBlank()
                && request.getRequestedForId() != null && !request.getRequestedForId().isBlank();
    }

    @Override
    @Transactional
    public RequestDetailsResponse cancel(UUID id, String actor, boolean isAdmin, boolean isManager) {
        ServiceRequestEntity r = find(id);
        boolean isOwner = r.getRequesterId().equals(actor) || r.getRequestedForId().equals(actor);
        if (!isOwner && !isAdmin) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the requester or an administrator can cancel a request");
        }
        RequestStatus from = r.getStatus();
        RequestStatus target = RequestStatus.CANCELLED;
        stateMachine.require(from, target);
        r.setStatus(target);
        updateWorkflowFields(r, "CANCELLED", null);
        history.save(new RequestHistoryEntity(id, actor, "CANCELLED", from.name(), target.name(), "Canceled by user"));
        return toResponse(r);
    }

    private ServiceRequestEntity find(UUID id) {
        return requests.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Request not found"));
    }

    private void updateWorkflowFields(ServiceRequestEntity request, String stage, String assignment) {
        Map<String, String> fields = new HashMap<>();
        try {
            if (request.getFieldsJson() != null && !request.getFieldsJson().isBlank()) {
                fields.putAll(mapper.readValue(request.getFieldsJson(), new TypeReference<Map<String, String>>() {}));
            }
        } catch (Exception ignored) {}
        fields.put("workflowStage", stage);
        if (assignment == null || assignment.isBlank()) fields.remove("workflowAssignment");
        else fields.put("workflowAssignment", assignment);
        try {
            request.setFieldsJson(mapper.writeValueAsString(fields));
        } catch (Exception ignored) {}
    }

    private static boolean isAssetPurchase(String serviceName) {
        return serviceName != null && (serviceName.toLowerCase(java.util.Locale.ROOT).startsWith("asset purchase")
                || "Purchase an asset".equalsIgnoreCase(serviceName));
    }

    private static boolean isAutoApprovedAssetPurchase(ServiceRequestEntity request, Map<String, String> fields) {
        if (!isAssetPurchase(request.getServiceName())) return false;
        try {
            String budget = fields.get("estimatedBudget");
            return budget != null && new java.math.BigDecimal(budget.trim()).compareTo(new java.math.BigDecimal("1000")) < 0;
        } catch (NumberFormatException ignored) {
            return false;
        }
    }

    private static String firstNonBlank(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank()) return value.trim();
        }
        return null;
    }

    private void syncWorkflowStage(ServiceRequestEntity request, String serviceNowState, String workNote) {
        if (request.getExternalId() == null || request.getExternalId().isBlank()) return;
        Map<String, Object> update = new HashMap<>();
        update.put("state", serviceNowState);
        update.put("work_notes", workNote);
        serviceNowClient.updateRequest(request.getExternalId(), update);
    }

    private void assertRead(ServiceRequestEntity r, String actor, boolean isAdmin, boolean isManager) {
        boolean participant = r.getRequesterId().equals(actor) || r.getRequestedForId().equals(actor) || Objects.equals(r.getApproverId(), actor);
        if (participant) return;
        if ("People support".equals(r.getServiceName())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Confidential People support request access is restricted");
        }
        if (isAdmin) return;
        if (isManager && (authClient.isSubordinate(actor, r.getRequestedForId()) || authClient.isSubordinate(actor, r.getRequesterId()))) {
            return;
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied to request record");
    }

    private RequestDetailsResponse toResponse(ServiceRequestEntity entity) {
        Map<String, String> fields = Map.of();
        if (entity.getFieldsJson() != null && !entity.getFieldsJson().isBlank()) {
            try {
                fields = mapper.readValue(entity.getFieldsJson(), new TypeReference<Map<String, String>>() {});
            } catch (Exception ignored) {}
        }
        return new RequestDetailsResponse(
                entity.getId(),
                entity.getRequestNumber(),
                entity.getServiceName(),
                entity.getDescription(),
                entity.getRequesterId(),
                entity.getRequestedForId(),
                entity.getApproverId(),
                entity.getStatus(),
                entity.getExternalId(),
                entity.getExternalSystem(),
                fields,
                entity.getCreatedAt(),
                entity.getUpdatedAt());
    }
}
