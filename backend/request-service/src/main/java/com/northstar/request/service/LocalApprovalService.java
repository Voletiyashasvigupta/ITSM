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
     * Retrieves a single approval record by ID.
     */
    ApprovalResponse get(UUID id, String actor, boolean isAdmin, boolean isManager);

    /**
     * Records an approval or rejection decision, strictly enforcing manager hierarchy permissions.
     */
    ApprovalResponse decide(UUID id, String actor, boolean isAdmin, boolean approve, String comment);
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
    public List<ApprovalResponse> pending(String actor, boolean isAdmin, boolean isManager) {
        if (isAdmin) {
            return approvals.findByDecisionOrderByCreatedAtDesc("PENDING").stream()
                    .map(this::view).toList();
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
            return allScoped.stream().map(this::view).toList();
        }
        return approvals.findByApproverIdAndDecisionOrderByCreatedAtDesc(actor, "PENDING").stream()
                .map(this::view).toList();
    }

    @Override
    public List<ApprovalResponse> history(String actor, boolean isAdmin, boolean isManager) {
        if (isAdmin) {
            return approvals.findAll().stream()
                    .filter(a -> !"PENDING".equals(a.getDecision()))
                    .sorted((a, b) -> b.getCreatedAt().compareTo(a.getCreatedAt()))
                    .map(this::view).toList();
        }
        List<ApprovalEntity> directlyDecided = approvals.findByApproverIdOrderByCreatedAtDesc(actor).stream()
                .filter(a -> !"PENDING".equals(a.getDecision()))
                .toList();
        if (!isManager) {
            return directlyDecided.stream().map(this::view).toList();
        }
        Set<UUID> seenApprovalIds = directlyDecided.stream().map(ApprovalEntity::getId).collect(Collectors.toSet());
        List<ApprovalEntity> allScoped = new ArrayList<>(directlyDecided);
        List<String> subordinateIds = authClient.getSubordinateIds(actor);
        if (!subordinateIds.isEmpty()) {
            List<ApprovalEntity> decidedAcrossOrg = approvals.findAll().stream()
                    .filter(a -> !"PENDING".equals(a.getDecision()))
                    .sorted((a, b) -> b.getCreatedAt().compareTo(a.getCreatedAt()))
                    .toList();
            for (ApprovalEntity app : decidedAcrossOrg) {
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
        return allScoped.stream().map(this::view).toList();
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
        boolean itReviewCompleted = approve && hasRequiredReviewData(r);
        String fulfillmentGroup = isAssetPurchase(r.getServiceName()) ? "Asset Support Team" : "Service Fulfillment";
        if (itReviewCompleted) {
            stateMachine.require(RequestStatus.APPROVED, RequestStatus.IN_PROGRESS);
            r.setStatus(RequestStatus.IN_PROGRESS);
            updateWorkflowFields(r, "FULFILLMENT", fulfillmentGroup);
        } else {
            updateWorkflowFields(r, approve ? "IT_REVIEW" : "REJECTED", approve ? "Asset Management Team" : null);
        }
        String action = approve ? "MANAGER_APPROVED" : "MANAGER_REJECTED";
        String auditComment = approve
                ? (itReviewCompleted
                    ? "Manager approval passed and required request data is present; IT Review completed automatically and fulfillment routed to " + fulfillmentGroup + "."
                    : "Manager approved request; automated IT Review is waiting for required request data.")
                : (comment == null ? null : comment.trim());
        history.save(new RequestHistoryEntity(r.getId(), actor, action, from.name(), target.name(), auditComment));
        if (itReviewCompleted) {
            history.save(new RequestHistoryEntity(r.getId(), "system", "IT_REVIEW_AUTO_COMPLETED", target.name(),
                    RequestStatus.IN_PROGRESS.name(), "Required request details are complete; automatically routed to " + fulfillmentGroup + " for fulfillment."));
        }

        if (r.getExternalId() != null && !r.getExternalId().isBlank()) {
            String snNote = approve
                    ? (itReviewCompleted
                        ? "Approved by " + actor + "; required-data IT Review passed automatically. Fulfillment started with " + fulfillmentGroup + "."
                        : "Approved by " + actor + " in Service Hub; automated IT Review is waiting for complete request details.")
                    : "Rejected by " + actor + " in Service Hub" + (comment != null && !comment.isBlank() ? ": " + comment.trim() : "");
            serviceNowClient.decideApproval(r.getExternalId(), approve, snNote);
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
        fields.put("workflowStage", stage);
        if (assignment == null || assignment.isBlank()) fields.remove("workflowAssignment");
        else fields.put("workflowAssignment", assignment);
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

    private static boolean isAssetPurchase(String serviceName) {
        return serviceName != null && (serviceName.toLowerCase(java.util.Locale.ROOT).startsWith("asset purchase")
                || "Purchase an asset".equalsIgnoreCase(serviceName));
    }

    private ApprovalResponse view(ApprovalEntity a) {
        ServiceRequestEntity r = requests.findById(a.getRequestId()).orElseThrow();
        return new ApprovalResponse(a.getId(), r.getId(), r.getRequestNumber(), r.getServiceName(), r.getRequesterId(),
                a.getApproverId(), a.getDecision(), a.getComment(), a.getCreatedAt(), a.getDecidedAt());
    }
}
