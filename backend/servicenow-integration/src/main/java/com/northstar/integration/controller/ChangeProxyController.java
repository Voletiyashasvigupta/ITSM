package com.northstar.integration.controller;

import com.northstar.integration.client.ServiceNowApiClient;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * REST controller for proxying change requests, CAB approvals, and lifecycle transitions to ServiceNow.
 *
 * <p><b>Downstream / Workflow:</b> Supports Change creation, full Lifecycle detail inspection
 * (approvers, work notes, CAB fields, flow context), CAB approve/reject actions, and post-CAB state transitions.
 */
@RestController
@RequestMapping("/integration/changes")
public class ChangeProxyController {
    private static final Set<String> VALID_DECISIONS = Set.of("approved", "rejected");
    private static final Set<String> VALID_TRANSITION_STATES = Set.of("-2", "-1", "0", "3", "4");
    private static final Set<String> DESIGNATED_CAB_USERS = Set.of("sanchit", "sravanthi");
    private static final Set<String> POST_CAB_STATES = Set.of("-2", "-1", "0", "3");
    private static final Set<String> CREATE_ALLOWED_ROLES = Set.of(
            "MANAGER", "MANAGER_ADMIN", "ADMIN", "CHANGE_MANAGER", "ITSM_MANAGER");
    private static final Set<String> ADMIN_TRANSITION_ROLES = Set.of("ADMIN", "MANAGER_ADMIN");
    private static final Map<String, String> CATEGORY_ASSIGNMENT_GROUPS = Map.of(
            "network", "653a23ce2fbc17107528118a6fa4e3b0",
            "telecom", "653a23ce2fbc17107528118a6fa4e3b0",
            "hardware", "4a3a63ce2fbc17107528118a6fa4e326",
            "system software", "a23a63ce2fbc17107528118a6fa4e34a",
            "database", "a23a63ce2fbc17107528118a6fa4e34a",
            "applications software", "c38f00f4530360100999ddeeff7b1298",
            "software", "c38f00f4530360100999ddeeff7b1298",
            "service", "803c3c2e2f34d7107528118a6fa4e365",
            "documentation", "d74c3c2e2f34d7107528118a6fa4e310",
            "other", "d74c3c2e2f34d7107528118a6fa4e310");

    private final ServiceNowApiClient client;

    public ChangeProxyController(ServiceNowApiClient client) {
        this.client = client;
    }

    /**
     * Lists live change requests directly from ServiceNow Table API.
     */
    @GetMapping
    public List<Map<String, Object>> listChanges(@RequestParam(value = "limit", defaultValue = "50") int limit) {
        return client.queryRecords("change_request", "ORDERBYDESCsys_created_on", limit);
    }

    /**
     * Returns active Standard Change templates and Change assignment groups for the Northstar RFC form.
     */
    @GetMapping("/metadata")
    public Map<String, Object> metadata() {
        List<Map<String, Object>> templates = client.queryRecords(
                "std_change_record_producer", "active=true^ORDERBYname", 50, true);
        List<Map<String, Object>> groups = client.queryRecords(
                "sys_user_group",
                "active=true^ORDERBYname",
                50,
                true);
        return Map.of("templates", templates, "groups", groups);
    }

    @PostMapping
    public Map<String, Object> createChange(
            @RequestHeader(value = "X-Authenticated-Roles", required = false) String callerRoles,
            @RequestHeader(value = "X-Authenticated-Username", required = false) String callerUsername,
            @RequestHeader(value = "X-ServiceNow-User-SysId", required = false) String callerSnSysId,
            @RequestBody Map<String, Object> payload) {
        if (!hasCreateRole(callerRoles)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only Manager or higher-grade roles can raise a Change Request.");
        }
        Map<String, Object> enriched = new HashMap<>(payload);
        String resolvedRequester = stringValue(callerSnSysId);
        if (resolvedRequester.isBlank() && !stringValue(callerUsername).isBlank()) {
            resolvedRequester = stringValue(client.resolveUserSysId(stringValue(callerUsername)));
        }
        if (!resolvedRequester.isBlank()) {
            enriched.put("requested_by", resolvedRequester);
        }
        String categoryVal = stringValue(enriched.get("category")).toLowerCase();
        String mappedGroup = CATEGORY_ASSIGNMENT_GROUPS.get(categoryVal);
        if (mappedGroup != null && stringValue(enriched.get("assignment_group")).isBlank()) {
            enriched.put("assignment_group", mappedGroup);
        }
        return client.createChange(enriched);
    }

    @GetMapping("/{sysId}")
    public Map<String, Object> getChange(@PathVariable("sysId") String sysId) {
        return client.getRecord("change_request", sysId);
    }

    /**
     * Returns full Change Lifecycle data (change fields with display values, approvers, work notes, and flow status).
     */
    @GetMapping("/{sysId}/lifecycle")
    public Map<String, Object> getChangeLifecycle(@PathVariable("sysId") String sysId) {
        return buildLifecycleBundle(sysId);
    }

    /**
     * Approves or rejects a ServiceNow sysapproval_approver record for the given Change Request,
     * restricted to designated CAB approvers (sanchit / sravanthi) and disallowing requester self-approval.
     */
    @PostMapping("/{sysId}/approvals/{approvalSysId}/decision")
    public Map<String, Object> decideCabApproval(
            @PathVariable("sysId") String sysId,
            @PathVariable("approvalSysId") String approvalSysId,
            @RequestHeader(value = "X-Authenticated-Username", required = false) String callerUsername,
            @RequestHeader(value = "X-ServiceNow-User-SysId", required = false) String callerSnSysId,
            @RequestBody Map<String, Object> payload) {
        String uname = stringValue(callerUsername).toLowerCase();
        if (!DESIGNATED_CAB_USERS.contains(uname)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only Sanchit CAB (sanchit) or Sravanthi CAB (sravanthi) can approve or reject CAB approvals.");
        }

        String decision = stringValue(payload.get("decision")).toLowerCase();
        if (!VALID_DECISIONS.contains(decision)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Decision must be 'approved' or 'rejected'");
        }
        String comments = stringValue(payload.get("comments"));
        if ("rejected".equals(decision) && comments.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rejection comments are required");
        }

        Map<String, Object> change = client.getRecord("change_request", sysId, true);
        String requesterSnId = snFieldValue(change.get("requested_by"));
        String requesterName = snFieldDisplay(change.get("requested_by")).toLowerCase();
        String snUserId = stringValue(callerSnSysId);
        if ((!snUserId.isBlank() && snUserId.equalsIgnoreCase(requesterSnId))
                || (!requesterName.isBlank() && requesterName.contains(uname))) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Separation of duties: The requester who raised this Change Request cannot approve it.");
        }

        Map<String, Object> appr = client.getRecord("sysapproval_approver", approvalSysId, true);
        String targetApproverId = snFieldValue(appr.get("approver"));
        String targetApproverName = snFieldDisplay(appr.get("approver")).toLowerCase();
        boolean matchesCaller = (!snUserId.isBlank() && snUserId.equalsIgnoreCase(targetApproverId))
                || targetApproverName.contains(uname);
        if (!matchesCaller) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "You can only act on your own CAB approval record (" + uname + ").");
        }

        Map<String, Object> patch = new HashMap<>();
        patch.put("state", decision);
        if (!comments.isBlank()) {
            patch.put("comments", comments);
        }
        client.updateRecord("sysapproval_approver", approvalSysId, patch);

        waitForFlowSettling(sysId);
        return buildLifecycleBundle(sysId);
    }

    /**
     * Progresses post-CAB Change Request lifecycle state (Schedule, Implement, Review, Close, Cancel) or posts a work note.
     * State transitions are restricted to admin and require both approval and u_cab_status = Approved for post-CAB stages.
     */
    @PostMapping("/{sysId}/transition")
    public Map<String, Object> transitionChange(
            @PathVariable("sysId") String sysId,
            @RequestHeader(value = "X-Authenticated-Roles", required = false) String callerRoles,
            @RequestHeader(value = "X-Authenticated-Username", required = false) String callerUsername,
            @RequestBody Map<String, Object> payload) {
        String targetState = stringValue(payload.get("targetState"));
        String workNotes = stringValue(payload.get("workNotes"));
        String uname = stringValue(callerUsername).toLowerCase();

        Map<String, Object> patch = new HashMap<>();
        if ("note".equalsIgnoreCase(targetState)) {
            if (workNotes.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Work note cannot be blank");
            }
            patch.put("work_notes", workNotes);
        } else {
            if (!VALID_TRANSITION_STATES.contains(targetState)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported target state: " + targetState);
            }
            if (!"admin".equals(uname) && !hasAnyRole(callerRoles, ADMIN_TRANSITION_ROLES)) {
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "Only admin can Schedule, Implement, Review, Close, or Cancel a Change Request.");
            }
            if (POST_CAB_STATES.contains(targetState)) {
                Map<String, Object> current = client.getRecord("change_request", sysId, true);
                String approvalVal = snFieldValue(current.get("approval"));
                String cabStatusVal = snFieldValue(current.get("u_cab_status"));
                if (!"approved".equalsIgnoreCase(approvalVal) || !"approved".equalsIgnoreCase(cabStatusVal)) {
                    throw new ResponseStatusException(
                            HttpStatus.FORBIDDEN,
                            "Awaiting CAB approval: both approval and u_cab_status must be Approved before admin can Schedule, Implement, Review, or Close.");
                }
            }
            patch.put("state", targetState);
            if ("3".equals(targetState)) {
                String closeCode = stringValue(payload.get("closeCode"));
                String closeNotes = stringValue(payload.get("closeNotes"));
                if (closeNotes.isBlank()) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Close notes are required to close a change");
                }
                patch.put("close_code", closeCode.isBlank() ? "successful" : closeCode);
                patch.put("close_notes", closeNotes);
            }
            if (!workNotes.isBlank()) {
                patch.put("work_notes", workNotes);
            }
        }

        client.updateRecord("change_request", sysId, patch);
        return buildLifecycleBundle(sysId);
    }

    @PatchMapping("/{sysId}")
    public Map<String, Object> updateChange(@PathVariable("sysId") String sysId, @RequestBody Map<String, Object> payload) {
        return client.updateRecord("change_request", sysId, payload);
    }

    private Map<String, Object> buildLifecycleBundle(String sysId) {
        Map<String, Object> change = client.getRecord("change_request", sysId, true);
        List<Map<String, Object>> approvers = client.queryRecords(
                "sysapproval_approver", "sysapproval=" + sysId + "^ORDERBYDESCsys_updated_on", 50, true);
        List<Map<String, Object>> workNotes = client.queryRecords(
                "sys_journal_field", "element_id=" + sysId + "^element=work_notes^ORDERBYDESCsys_created_on", 50, true);
        List<Map<String, Object>> flows = client.queryRecords(
                "sys_flow_context", "source_record=" + sysId + "^ORDERBYDESCsys_created_on", 10, true);

        Map<String, Object> bundle = new HashMap<>();
        bundle.put("change", change);
        bundle.put("approvers", approvers);
        bundle.put("workNotes", workNotes);
        bundle.put("flowExecutions", flows);
        return bundle;
    }

    private void waitForFlowSettling(String sysId) {
        for (int attempt = 0; attempt < 12; attempt++) {
            try {
                Thread.sleep(500L);
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                return;
            }
            List<Map<String, Object>> contexts = client.queryRecords(
                    "sys_flow_context",
                    "source_record=" + sysId + "^flow=77e50f8e2fb817107528118a6fa4e385^ORDERBYDESCsys_created_on",
                    1,
                    false);
            if (!contexts.isEmpty()) {
                String flowState = stringValue(contexts.get(0).get("state")).toUpperCase();
                if ("COMPLETE".equals(flowState) || "ERROR".equals(flowState) || "CANCELLED".equals(flowState)) {
                    return;
                }
            }
        }
    }

    private static boolean hasCreateRole(String callerRoles) {
        return hasAnyRole(callerRoles, CREATE_ALLOWED_ROLES);
    }

    private static boolean hasAnyRole(String callerRoles, Set<String> allowedRoles) {
        if (callerRoles == null || callerRoles.isBlank()) {
            return false;
        }
        for (String token : callerRoles.split(",")) {
            if (allowedRoles.contains(token.trim().toUpperCase())) {
                return true;
            }
        }
        return false;
    }

    private static String stringValue(Object raw) {
        return raw == null ? "" : String.valueOf(raw).trim();
    }

    private static String snFieldValue(Object raw) {
        if (raw instanceof Map<?, ?> map) {
            Object val = map.get("value");
            if (val != null && !String.valueOf(val).isBlank()) {
                return String.valueOf(val).trim();
            }
            Object disp = map.get("display_value");
            return disp == null ? "" : String.valueOf(disp).trim();
        }
        return stringValue(raw);
    }

    private static String snFieldDisplay(Object raw) {
        if (raw instanceof Map<?, ?> map) {
            Object disp = map.get("display_value");
            if (disp != null && !String.valueOf(disp).isBlank()) {
                return String.valueOf(disp).trim();
            }
            Object val = map.get("value");
            return val == null ? "" : String.valueOf(val).trim();
        }
        return stringValue(raw);
    }
}
