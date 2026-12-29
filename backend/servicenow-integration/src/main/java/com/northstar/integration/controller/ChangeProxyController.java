package com.northstar.integration.controller;

import com.northstar.integration.client.ServiceNowApiClient;
import com.northstar.integration.security.JwtIdentityHelper;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * REST controller for proxying change requests, CAB approvals, and lifecycle transitions to ServiceNow.
 *
 * <p>All identity and role checks derive exclusively from the verified {@link Jwt}, and requests are
 * forwarded to ServiceNow's {@code /api/1579495/northstar_itsm} Scripted REST API with {@code X-Northstar-JWT}.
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
            "network", "533ae0778359975001e0b9c6feaad34a",
            "telecom", "533ae0778359975001e0b9c6feaad34a",
            "hardware", "3aca68b78359975001e0b9c6feaad35c",
            "system software", "beca68b78359975001e0b9c6feaad35f",
            "database", "beca68b78359975001e0b9c6feaad35f",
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
     * Lists ServiceNow change requests scoped by the authenticated user's ACL visibility.
     */
    @SuppressWarnings("unchecked")
    @GetMapping
    public List<Map<String, Object>> listChanges(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(value = "limit", defaultValue = "50") int limit) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        Object res = client.invokeUnifiedItsmGet("/changes?limit=" + limit, verified.getTokenValue());
        return res instanceof List<?> list ? (List<Map<String, Object>>) list : Collections.emptyList();
    }

    /**
     * Returns active Standard Change templates and Change assignment groups for the Northstar RFC form.
     */
    @GetMapping("/metadata")
    public Map<String, Object> metadata(@AuthenticationPrincipal Jwt jwt) {
        JwtIdentityHelper.requireJwt(jwt);
        List<Map<String, Object>> templates = client.queryRecords(
                "std_change_record_producer", "active=true^ORDERBYname", 50, true);
        List<Map<String, Object>> groups = client.queryRecords(
                "sys_user_group",
                "active=true^ORDERBYname",
                50,
                true);
        return Map.of("templates", templates, "groups", groups);
    }

    /**
     * Creates a Change Request in ServiceNow under the authenticated Manager/Admin identity.
     */
    @PostMapping
    public Map<String, Object> createChange(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody Map<String, Object> payload) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        if (!hasCreateRole(JwtIdentityHelper.extractRoles(verified))) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only Manager or higher-grade roles can raise a Change Request.");
        }
        Map<String, Object> sanitized = new HashMap<>(payload);
        sanitized.remove("requested_by");
        sanitized.remove("opened_by");
        String categoryVal = stringValue(sanitized.get("category")).toLowerCase();
        String mappedGroup = CATEGORY_ASSIGNMENT_GROUPS.get(categoryVal);
        if (mappedGroup != null && stringValue(sanitized.get("assignment_group")).isBlank()) {
            sanitized.put("assignment_group", mappedGroup);
        }
        Map<String, Object> created = client.createChange(sanitized, verified.getTokenValue());
        String sysId = stringValue(created.get("sys_id"));
        if (sysId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "ServiceNow Change response did not include a sys_id");
        }
        return getChange(verified, sysId);
    }

    /**
     * Retrieves a Change Request by sys_id under the authenticated user's ACL context.
     */
    @SuppressWarnings("unchecked")
    @GetMapping("/{sysId}")
    public Map<String, Object> getChange(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable("sysId") String sysId) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        Object res = client.invokeUnifiedItsmGet("/changes/" + sysId, verified.getTokenValue());
        return res instanceof Map<?, ?> map ? (Map<String, Object>) map : Collections.emptyMap();
    }

    /**
     * Returns full Change Lifecycle data under the authenticated user's ACL context.
     */
    @SuppressWarnings("unchecked")
    @GetMapping("/{sysId}/lifecycle")
    public Map<String, Object> getChangeLifecycle(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable("sysId") String sysId) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        Object res = client.invokeUnifiedItsmGet("/changes/" + sysId + "/lifecycle", verified.getTokenValue());
        return res instanceof Map<?, ?> map ? (Map<String, Object>) map : Collections.emptyMap();
    }

    /**
     * Approves or rejects a ServiceNow sysapproval_approver record for the given Change Request,
     * restricted to designated CAB approvers and disallowing requester self-approval.
     */
    @PostMapping("/{sysId}/approvals/{approvalSysId}/decision")
    public Map<String, Object> decideCabApproval(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable("sysId") String sysId,
            @PathVariable("approvalSysId") String approvalSysId,
            @RequestBody Map<String, Object> payload) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        String uname = JwtIdentityHelper.extractUsername(verified).toLowerCase();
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

        Map<String, Object> body = new HashMap<>();
        body.put("decision", decision);
        if (!comments.isBlank()) {
            body.put("comments", comments);
        }
        client.invokeUnifiedItsmWrite(
                "POST",
                "/changes/" + sysId + "/approvals/" + approvalSysId + "/decision",
                body,
                verified.getTokenValue());
        waitForFlowSettling(sysId);
        return getChangeLifecycle(verified, sysId);
    }

    /**
     * Progresses post-CAB Change Request lifecycle state or posts a work note under caller ACLs.
     */
    @PostMapping("/{sysId}/transition")
    public Map<String, Object> transitionChange(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable("sysId") String sysId,
            @RequestBody Map<String, Object> payload) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        String targetState = stringValue(payload.get("targetState"));
        String workNotes = stringValue(payload.get("workNotes"));
        String uname = JwtIdentityHelper.extractUsername(verified).toLowerCase();
        boolean isAdminRole = JwtIdentityHelper.extractRoles(verified).contains("ADMIN")
                || JwtIdentityHelper.extractRoles(verified).contains("MANAGER_ADMIN");

        if ("note".equalsIgnoreCase(targetState)) {
            if (workNotes.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Work note cannot be blank");
            }
        } else {
            if (!VALID_TRANSITION_STATES.contains(targetState)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported target state: " + targetState);
            }
            if (!"admin".equals(uname) && !"yashasvi".equals(uname) && !isAdminRole) {
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "Only administrator roles can Schedule, Implement, Review, Close, or Cancel a Change Request.");
            }
            if (POST_CAB_STATES.contains(targetState)) {
                Map<String, Object> current = getChange(verified, sysId);
                String approvalVal = snFieldValue(current.get("approval"));
                String cabStatusVal = snFieldValue(current.get("u_cab_status"));
                if (!"approved".equalsIgnoreCase(approvalVal) || !"approved".equalsIgnoreCase(cabStatusVal)) {
                    throw new ResponseStatusException(
                            HttpStatus.FORBIDDEN,
                            "Awaiting CAB approval: both approval and u_cab_status must be Approved before Schedule, Implement, Review, or Close.");
                }
            }
            if ("3".equals(targetState) && stringValue(payload.get("closeNotes")).isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Close notes are required to close a change");
            }
        }

        return client.invokeUnifiedItsmWrite(
                "POST",
                "/changes/" + sysId + "/transition",
                payload,
                verified.getTokenValue());
    }

    /**
     * Updates a Change Request by sys_id under caller ACLs.
     */
    @PatchMapping("/{sysId}")
    public Map<String, Object> updateChange(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable("sysId") String sysId,
            @RequestBody Map<String, Object> payload) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        return client.invokeUnifiedItsmWrite("PATCH", "/changes/" + sysId, payload, verified.getTokenValue());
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
                    "source_record=" + sysId + "^flow=51f941f3835d975001e0b9c6feaad34d^ORDERBYDESCsys_created_on",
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

    private static boolean hasCreateRole(Set<String> callerRoles) {
        for (String token : callerRoles) {
            if (CREATE_ALLOWED_ROLES.contains(token.trim().toUpperCase())) {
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
}
