package com.northstar.request.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.northstar.request.client.AuthServiceClient;
import com.northstar.request.entity.ApprovalEntity;
import com.northstar.request.entity.RequestHistoryEntity;
import com.northstar.request.entity.RequestStatus;
import com.northstar.request.entity.ServiceRequestEntity;
import com.northstar.request.dto.ApprovalResponse;
import com.northstar.request.integration.ServiceNowRequestClient;
import com.northstar.request.repository.ApprovalRepository;
import com.northstar.request.repository.RequestHistoryRepository;
import com.northstar.request.repository.ServiceRequestRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Service interface governing request approval workflows with reporting hierarchy enforcement.
 */
public interface LocalApprovalService {

    /**
     * Lists requests currently awaiting the actor's decision or within their reporting hierarchy.
     */
    List<ApprovalResponse> pending(String actor, boolean isAdmin, boolean isManager);

    /**
     * Lists historical approval decisions decided by the actor or their hierarchy.
     */
    List<ApprovalResponse> history(String actor, boolean isAdmin, boolean isManager);

    /**
     * Lists requests personally approved by the caller (manual approvals only).
     */
    List<ApprovalResponse> approvedByMe(String actor);

    /**
     * Lists requests personally rejected by the caller.
     */
    List<ApprovalResponse> rejectedByMe(String actor);

    /**
     * Lists system-generated auto-approved requests visible to the caller.
     */
    List<ApprovalResponse> autoApproved(String actor, boolean isAdmin, boolean isManager);

    /**
     * Retrieves a single approval record by ID.
     */
    ApprovalResponse get(UUID id, String actor, boolean isAdmin, boolean isManager);

    /**
     * Records an approval or rejection decision, strictly enforcing manager hierarchy permissions.
     */
    ApprovalResponse decide(UUID id, String actor, boolean isAdmin, boolean approve, String comment);

    /**
     * Reconciles a still-PENDING approval record when its parent request has already progressed
     * past approval (via ServiceNow auto-approval/sync, rejection, or cancellation).
     */
    static boolean reconcilePending(ApprovalRepository approvals, ApprovalEntity approval, RequestStatus requestStatus) {
        if (approvals == null || approval == null || !"PENDING".equals(approval.getDecision()) || requestStatus == null) {
            return false;
        }
        String decidedState = switch (requestStatus) {
            case APPROVED, IN_PROGRESS, COMPLETED, FULFILLED -> "APPROVED";
            case REJECTED -> "REJECTED";
            case CANCELLED -> "CANCELLED";
            default -> null;
        };
        if (decidedState == null) {
            return false;
        }
        String note = switch (decidedState) {
            case "APPROVED" -> "Synchronized with ServiceNow workflow approval outcome.";
            case "REJECTED" -> "Synchronized with ServiceNow workflow rejection.";
            default -> "Request was canceled before approval decision.";
        };
        approval.decide(decidedState, note);
        approvals.save(approval);
        return true;
    }

    /**
     * Looks up and reconciles any still-PENDING approval linked to {@code requestId}.
     */
    static boolean reconcilePendingForRequest(ApprovalRepository approvals, UUID requestId, RequestStatus requestStatus) {
        if (approvals == null || requestId == null || requestStatus == null) {
            return false;
        }
        return approvals.findByRequestId(requestId)
                .map(app -> reconcilePending(approvals, app, requestStatus))
                .orElse(false);
    }
}

/**
 * Default implementation of {@link LocalApprovalService}.
 */
@Service
class LocalApprovalServiceImpl implements LocalApprovalService {
    private final ApprovalRepository approvals;
    private final ServiceRequestRepository requests;
    private final RequestHistoryRepository history;
    private final RequestStateMachine stateMachine;
    private final ServiceNowRequestClient serviceNowClient;
    private final AuthServiceClient authClient;
    private final ObjectMapper mapper;

    LocalApprovalServiceImpl(ApprovalRepository a, ServiceRequestRepository r, RequestHistoryRepository h,
                             RequestStateMachine stateMachine, ServiceNowRequestClient serviceNowClient,
                             AuthServiceClient authClient) {
        this(a, r, h, stateMachine, serviceNowClient, authClient, new ObjectMapper());
    }

    @Autowired
    LocalApprovalServiceImpl(ApprovalRepository a, ServiceRequestRepository r, RequestHistoryRepository h,
                             RequestStateMachine stateMachine, ServiceNowRequestClient serviceNowClient,
                             AuthServiceClient authClient, ObjectMapper mapper) {
        this.approvals = a;
        this.requests = r;
        this.history = h;
        this.stateMachine = stateMachine;
        this.serviceNowClient = serviceNowClient;
        this.authClient = authClient;
        this.mapper = mapper;
    }

    @Override
    @Transactional
    public List<ApprovalResponse> pending(String actor, boolean isAdmin, boolean isManager) {
        if (isAdmin) {
            return collectActivePending(approvals.findByDecisionOrderByCreatedAtDesc("PENDING"));
        }
        if (isManager) {
            List<ApprovalEntity> directlyAssigned = approvals.findByApproverIdAndDecisionOrderByCreatedAtDesc(actor, "PENDING");
            Set<UUID> seenApprovalIds = directlyAssigned.stream().map(ApprovalEntity::getId).collect(Collectors.toSet());
            List<ApprovalEntity> allScoped = new ArrayList<>(directlyAssigned);

            List<String> subordinateIds = authClient.getSubordinateIds(actor);
            if (!subordinateIds.isEmpty()) {
                List<ApprovalEntity> pendingAcrossOrg = approvals.findByDecisionOrderByCreatedAtDesc("PENDING");
                for (ApprovalEntity app : pendingAcrossOrg) {
                    if (!seenApprovalIds.contains(app.getId())) {
                        requests.findById(app.getRequestId()).ifPresent(req -> {
                            if (subordinateIds.contains(req.getRequestedForId()) || subordinateIds.contains(req.getRequesterId())) {
                                seenApprovalIds.add(app.getId());
                                allScoped.add(app);
                            }
                        });
                    }
                }
            }
            return collectActivePending(allScoped);
        }
        return collectActivePending(approvals.findByApproverIdAndDecisionOrderByCreatedAtDesc(actor, "PENDING"));
    }

    private List<ApprovalResponse> collectActivePending(List<ApprovalEntity> candidates) {
        List<ApprovalResponse> active = new ArrayList<>();
        for (ApprovalEntity candidate : candidates) {
            ServiceRequestEntity req = requests.findById(candidate.getRequestId()).orElse(null);
            if (reconcileIfStale(candidate, req)) {
                continue;
            }
            if (req != null) {
                active.add(view(candidate, req));
            }
        }
        return active;
    }

    private boolean reconcileIfStale(ApprovalEntity approval, ServiceRequestEntity request) {
        return request != null && LocalApprovalService.reconcilePending(approvals, approval, request.getStatus());
    }

    @Override
    public List<ApprovalResponse> history(String actor, boolean isAdmin, boolean isManager) {
        return approvals.findByApproverIdOrderByCreatedAtDesc(actor).stream()
                .filter(a -> !"PENDING".equals(a.getDecision()))
                .map(this::view).toList();
    }

    @Override
    public List<ApprovalResponse> approvedByMe(String actor) {
        return approvals.findByApproverIdOrderByCreatedAtDesc(actor).stream()
                .filter(a -> "APPROVED".equalsIgnoreCase(a.getDecision()))
                .map(this::view)
                .filter(r -> !"SYSTEM_AUTO".equals(r.approvalSource()))
                .toList();
    }

    @Override
    public List<ApprovalResponse> rejectedByMe(String actor) {
        return approvals.findByApproverIdOrderByCreatedAtDesc(actor).stream()
                .filter(a -> "REJECTED".equalsIgnoreCase(a.getDecision()))
                .map(this::view)
                .toList();
    }

    @Override
    public List<ApprovalResponse> autoApproved(String actor, boolean isAdmin, boolean isManager) {
        return approvals.findAll().stream()
                .filter(a -> !"PENDING".equals(a.getDecision()))
                .map(this::view)
                .filter(r -> "SYSTEM_AUTO".equals(r.approvalSource()))
                .filter(r -> isAdmin
                        || actor.equals(r.requesterId())
                        || actor.equals(r.approverId())
                        || (isManager && authClient.isSubordinate(actor, r.requesterId())))
                .toList();
    }

    @Override
    public ApprovalResponse get(UUID id, String actor, boolean isAdmin, boolean isManager) {
        ApprovalEntity a = approvals.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Approval not found"));
        ServiceRequestEntity r = requests.findById(a.getRequestId()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Request not found"));
        boolean participant = a.getApproverId().equals(actor) || r.getRequesterId().equals(actor) || r.getRequestedForId().equals(actor);
        if (participant || isAdmin) return view(a);
        if (isManager && (authClient.isSubordinate(actor, r.getRequestedForId()) || authClient.isSubordinate(actor, r.getRequesterId()))) {
            return view(a);
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied to approval record");
    }

    @Override
    @Transactional
    public ApprovalResponse decide(UUID id, String actor, boolean isAdmin, boolean approve, String comment) {
        ApprovalEntity a = approvals.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Approval not found"));
        ServiceRequestEntity r = requests.findById(a.getRequestId()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Request not found"));

        // Strictly enforce reporting hierarchy: Manager can only approve requests for employees within their assigned reporting hierarchy
        boolean authorized = isAdmin
                || a.getApproverId().equals(actor)
                || authClient.isSubordinate(actor, r.getRequestedForId())
                || authClient.isSubordinate(actor, r.getRequesterId());

        if (!authorized) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Manager can only approve requests for employees within their assigned reporting hierarchy");
        }

        if (reconcileIfStale(a, r)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Approval has already been decided via workflow synchronization");
        }
        if (!"PENDING".equals(a.getDecision())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Approval has already been decided");
        }
        if (!approve && (comment == null || comment.isBlank())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A comment is required when rejecting");
        }

        RequestStatus target = approve ? RequestStatus.APPROVED : RequestStatus.REJECTED;
        RequestStatus from = r.getStatus();
        stateMachine.require(from, target);
        a.decide(approve ? "APPROVED" : "REJECTED", comment == null ? null : comment.trim());
        r.setStatus(target);
        boolean itReviewCompleted = approve && hasRequiredReviewData(r) && !CatalogWorkflowPolicy.isAssetRequest(r.getServiceName());
        String fulfillmentGroup = CatalogWorkflowPolicy.resolveFulfillmentGroup(r.getServiceName());
        if (itReviewCompleted) {
            stateMachine.require(RequestStatus.APPROVED, RequestStatus.IN_PROGRESS);
            r.setStatus(RequestStatus.IN_PROGRESS);
            updateWorkflowFields(r, "FULFILLMENT", fulfillmentGroup);
        } else {
            updateWorkflowFields(r, approve ? (CatalogWorkflowPolicy.isAssetRequest(r.getServiceName()) ? "MANAGER_REVIEW_GATE" : "IT_REVIEW") : "REJECTED",
                    approve ? fulfillmentGroup : null);
        }
        String action = approve ? "MANAGER_APPROVED" : "MANAGER_REJECTED";
        String auditComment = approve
                ? (itReviewCompleted
                    ? "Manager approval passed and required request data is present; IT Review completed automatically and fulfillment routed to " + fulfillmentGroup + "."
                    : "Manager approved request; waiting at Review Gate before routing to " + fulfillmentGroup + ".")
                : (comment == null ? null : comment.trim());
        history.save(new RequestHistoryEntity(r.getId(), actor, action, from.name(), target.name(), auditComment));
        if (itReviewCompleted) {
            history.save(new RequestHistoryEntity(r.getId(), "system", "IT_REVIEW_AUTO_COMPLETED", target.name(),
                    RequestStatus.IN_PROGRESS.name(), "Required request details are complete; automatically routed to " + fulfillmentGroup + " for fulfillment."));
        }

        if (r.getExternalId() != null && !r.getExternalId().isBlank()) {
            Map<String, Object> snUpdate = new HashMap<>();
            snUpdate.put("approval", approve ? "approved" : "rejected");
            if (!approve) snUpdate.put("state", "4");
            if (itReviewCompleted) snUpdate.put("state", "2");
            snUpdate.put("work_notes", approve
                    ? (itReviewCompleted
                        ? "Approved by " + actor + "; required-data IT Review passed automatically. Fulfillment started with " + fulfillmentGroup + "."
                        : "Approved by " + actor + " in Service Hub; automated IT Review is waiting for complete request details.")
                    : "Rejected by " + actor + " in Service Hub" + (comment != null && !comment.isBlank() ? ": " + comment.trim() : ""));
            serviceNowClient.updateRequest(r.getExternalId(), snUpdate);
        }

        return view(a);
    }

    private void updateWorkflowFields(ServiceRequestEntity request, String stage, String assignment) {
        Map<String, String> fields = new HashMap<>();
        try {
            if (request.getFieldsJson() != null && !request.getFieldsJson().isBlank()) {
                fields.putAll(mapper.readValue(request.getFieldsJson(), new TypeReference<Map<String, String>>() {}));
            }
        } catch (Exception ignored) {}
        CatalogWorkflowPolicy.populateWorkflowMetadata(fields, request.getServiceName(), stage, assignment,
                "true".equalsIgnoreCase(fields.get("workflowAutoApproved")));
        try {
            request.setFieldsJson(mapper.writeValueAsString(fields));
        } catch (Exception ignored) {}
    }

    private static boolean hasRequiredReviewData(ServiceRequestEntity request) {
        return request.getServiceName() != null && !request.getServiceName().isBlank()
                && request.getDescription() != null && !request.getDescription().isBlank()
                && request.getRequesterId() != null && !request.getRequesterId().isBlank()
                && request.getRequestedForId() != null && !request.getRequestedForId().isBlank();
    }

    private ApprovalResponse view(ApprovalEntity a) {
        ServiceRequestEntity r = requests.findById(a.getRequestId()).orElseThrow();
        return view(a, r);
    }

    private ApprovalResponse view(ApprovalEntity a, ServiceRequestEntity r) {
        String source = isSystemAutoApproval(a, r) ? "SYSTEM_AUTO" : "MANUAL";
        return new ApprovalResponse(a.getId(), r.getId(), r.getRequestNumber(), r.getServiceName(), r.getRequesterId(),
                a.getApproverId(), a.getDecision(), a.getComment(), a.getCreatedAt(), a.getDecidedAt(), source);
    }

    private static boolean isSystemAutoApproval(ApprovalEntity a, ServiceRequestEntity r) {
        if (r != null && r.getFieldsJson() != null && r.getFieldsJson().contains("\"workflowAutoApproved\":\"true\"")) {
            return true;
        }
        String c = a != null && a.getComment() != null ? a.getComment().toLowerCase() : "";
        return c.contains("auto-approv") || c.contains("auto approv") || c.contains("pre-approved")
                || c.contains("synchronized with servicenow workflow approval");
    }
}
