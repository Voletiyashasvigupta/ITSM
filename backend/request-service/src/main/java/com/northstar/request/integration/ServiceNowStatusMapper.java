package com.northstar.request.integration;

import com.northstar.request.entity.RequestStatus;
import com.northstar.request.service.CatalogWorkflowPolicy;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Configurable status mapper translating between ServiceNow {@code sc_req_item}
 * lifecycle states and Northstar Portal {@link RequestStatus}.
 *
 * <p>Uses the configured ServiceNow review flag field (default {@code u_manager_reviewed}) to
 * evaluate Flow 2's Manager Review Gate, falling back to {@code correlation_display} only when
 * that field is absent from the ServiceNow response.
 */
@Component
public class ServiceNowStatusMapper {

    private final String reviewFlagField;

    public ServiceNowStatusMapper() {
        this(CatalogWorkflowPolicy.DEFAULT_REVIEW_FLAG_FIELD);
    }

    @Autowired
    public ServiceNowStatusMapper(
            @Value("${servicenow.review-flag-field:" + CatalogWorkflowPolicy.DEFAULT_REVIEW_FLAG_FIELD + "}")
            String reviewFlagField) {
        this.reviewFlagField = (reviewFlagField == null || reviewFlagField.isBlank())
                ? CatalogWorkflowPolicy.DEFAULT_REVIEW_FLAG_FIELD
                : reviewFlagField.trim();
    }

    public String getReviewFlagField() {
        return reviewFlagField;
    }

    /**
     * Legacy overload without the full ServiceNow payload map.
     */
    public RequestStatus mapToLocalStatus(String approval, String state, String stage, RequestStatus current) {
        return mapToLocalStatus(approval, state, stage, null, current);
    }

    /**
     * Maps ServiceNow RITM attributes (including dedicated {@code u_manager_reviewed} flag) to portal {@link RequestStatus}.
     */
    public RequestStatus mapToLocalStatus(
            String approval,
            String state,
            String stage,
            Map<String, Object> snData,
            RequestStatus current) {
        String cleanApproval = approval != null ? approval.trim().toLowerCase() : "";
        String cleanStage = stage != null ? stage.trim().toLowerCase() : "";
        String cleanState = state != null ? state.trim().toLowerCase() : "";

        if ("rejected".equals(cleanApproval) || "4".equals(cleanState) || "closed_incomplete".equals(cleanStage)) {
            return RequestStatus.REJECTED;
        }
        if ("7".equals(cleanState) || "8".equals(cleanState) || cleanStage.contains("cancel")) {
            return RequestStatus.CANCELLED;
        }
        if ("3".equals(cleanState) || cleanStage.contains("complete")) {
            return RequestStatus.COMPLETED;
        }
        if ("-5".equals(cleanState)) {
            return RequestStatus.IN_PROGRESS;
        }
        if ((cleanStage.contains("it_review") || cleanStage.contains("it review")) && !"2".equals(cleanState)) {
            return "approved".equals(cleanApproval) ? RequestStatus.APPROVED : RequestStatus.PENDING_APPROVAL;
        }
        if ("review".equals(cleanStage)) {
            if ("approved".equals(cleanApproval)) {
                return isAwaitingManagerReview(cleanStage, snData)
                        ? RequestStatus.APPROVED
                        : RequestStatus.IN_PROGRESS;
            }
            return RequestStatus.PENDING_APPROVAL;
        }
        if ("2".equals(cleanState) || cleanStage.contains("fulfillment") || cleanStage.contains("delivery")) {
            return RequestStatus.IN_PROGRESS;
        }
        if ("approved".equals(cleanApproval) || cleanStage.contains("approved") || cleanStage.equals("request_approved")) {
            if (current == RequestStatus.PENDING_APPROVAL
                    || current == RequestStatus.SUBMITTED
                    || current == RequestStatus.SYNC_FAILED) {
                return RequestStatus.APPROVED;
            }
            return current != null ? current : RequestStatus.APPROVED;
        }
        if ("requested".equals(cleanApproval) || "waiting_for_approval".equals(cleanStage) || "1".equals(cleanState)) {
            return RequestStatus.PENDING_APPROVAL;
        }
        if (current == RequestStatus.SYNC_FAILED) {
            return RequestStatus.PENDING_APPROVAL;
        }
        return current != null ? current : RequestStatus.PENDING_APPROVAL;
    }

    /**
     * Checks whether the dedicated review flag field is present and non-blank in the ServiceNow payload.
     */
    public boolean hasReviewFlag(Map<String, Object> snData) {
        return !unwrapField(snData == null ? null : snData.get(reviewFlagField)).isEmpty();
    }

    /**
     * Extracts the unwrapped review flag value (empty string if absent).
     */
    public String extractReviewFlagValue(Map<String, Object> snData) {
        return unwrapField(snData == null ? null : snData.get(reviewFlagField));
    }

    /**
     * Determines whether the request is still awaiting Manager Review Gate completion:
     * <ol>
     *   <li>If {@code reviewFlagField} ({@code u_manager_reviewed}) is present: returns {@code true} unless its value is {@code "true"} (no {@code correlation_display} fallback).</li>
     *   <li>Only if {@code reviewFlagField} is absent: falls back to checking {@code correlation_display != "MANAGER_REVIEWED"} when {@code stage=review} (or {@code AWAITING_MANAGER_REVIEW}).</li>
     * </ol>
     */
    public boolean isAwaitingManagerReview(String stage, Map<String, Object> snData) {
        String cleanStage = stage != null ? stage.trim().toLowerCase() : "";
        String flagVal = extractReviewFlagValue(snData);
        if (!flagVal.isEmpty()) {
            return !"true".equalsIgnoreCase(flagVal);
        }
        // Fallback to correlation_display only when dedicated u_manager_reviewed field is absent
        String corrDisplay = unwrapField(snData == null ? null : snData.get("correlation_display"));
        if ("MANAGER_REVIEWED".equalsIgnoreCase(corrDisplay)) {
            return false;
        }
        return "review".equals(cleanStage) || "AWAITING_MANAGER_REVIEW".equalsIgnoreCase(corrDisplay);
    }

    public static String unwrapField(Object raw) {
        if (raw == null) return "";
        Object effective = raw;
        if (raw instanceof Map<?, ?> m) {
            effective = m.get("value") != null ? m.get("value") : m.get("display_value");
            if (effective == null) return "";
        }
        String str = String.valueOf(effective).trim();
        return "null".equalsIgnoreCase(str) ? "" : str;
    }
}
