package com.northstar.integration.controller;

import com.northstar.integration.client.ServiceNowApiClient;
import com.northstar.integration.security.JwtIdentityHelper;
import java.util.Collection;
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
 * REST controller for proxying incident creation, triage/lifecycle details, comments, and state updates to ServiceNow.
 *
 * <p>All requests are authenticated via Spring Boot {@link Jwt} and forwarded to ServiceNow's
 * {@code /api/1579495/northstar_itsm} Scripted REST API with {@code X-Northstar-JWT} so ServiceNow
 * verifies the token, impersonates the authenticated user, enforces ACLs, and stamps true ownership.
 */
@RestController
@RequestMapping("/integration/incidents")
public class IncidentProxyController {
    private static final Map<String, String> STATE_LABELS_TO_CODES = Map.of(
            "new", "1",
            "in progress", "2",
            "in_progress", "2",
            "on hold", "3",
            "on_hold", "3",
            "resolved", "6",
            "closed", "7",
            "canceled", "8",
            "cancelled", "8"
    );

    private static final Set<String> RESOLVER_ROLES = Set.of(
            "MANAGER", "MANAGER_ADMIN", "ITSM_MANAGER", "ITSM_ANALYST", "CHANGE_MANAGER", "ADMIN"
    );

    private static final Map<String, String> KNOWN_USER_FULL_NAMES = Map.of(
            "aarav", "aarav sharma",
            "neha", "neha kulkarni",
            "rohan", "rohan mehta",
            "daniel", "daniel hayes",
            "sarah", "sarah jenkins",
            "yashasvi", "yashasvi",
            "sanchit", "sanchit cab",
            "sravanthi", "sravanthi cab"
    );

    private static final Map<String, String> UNASSIGNED_GROUP_LEAD_USERNAMES = Map.of(
            "service desk tier 1", "aarav",
            "3b2ae4778359975001e0b9c6feaad3c4", "aarav",
            "core banking dba", "neha",
            "beca68b78359975001e0b9c6feaad35f", "neha",
            "network operations lead", "rohan",
            "533ae0778359975001e0b9c6feaad34a", "rohan",
            "hardware support specialist", "daniel",
            "3aca68b78359975001e0b9c6feaad35c", "daniel"
    );

    private final ServiceNowApiClient client;

    public IncidentProxyController(ServiceNowApiClient client) {
        this.client = client;
    }

    /**
     * Lists ServiceNow incidents scoped by the authenticated user's ACL visibility.
     */
    @SuppressWarnings("unchecked")
    @GetMapping
    public List<Map<String, Object>> listIncidents(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(value = "limit", defaultValue = "50") int limit) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        Object res = client.invokeUnifiedItsmGet("/incidents?limit=" + limit, verified.getTokenValue());
        return res instanceof List<?> list ? (List<Map<String, Object>>) list : Collections.emptyList();
    }

    /**
     * Creates an incident in ServiceNow under the authenticated caller's identity and waits briefly for triage.
     */
    @PostMapping
    public Map<String, Object> createIncident(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody Map<String, Object> payload) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        Map<String, Object> sanitized = new HashMap<>(payload);
        // Never trust free-text caller_id/opened_by supplied by non-admin callers; ServiceNow derives it from JWT.
        if (!JwtIdentityHelper.isManagerOrAdmin(verified) && !JwtIdentityHelper.isInternalService(verified)) {
            sanitized.remove("caller_id");
            sanitized.remove("opened_by");
        }
        Map<String, Object> created = client.createIncidentInUnifiedItsm(sanitized, verified.getTokenValue());
        Object sysIdObj = extractValue(created.get("sys_id"));
        if (sysIdObj != null && !String.valueOf(sysIdObj).isBlank()) {
            String sysId = String.valueOf(sysIdObj);
            waitForFlowCompletion(sysId, "4d7481fb831d975001e0b9c6feaad34c");
            return getIncident(verified, sysId);
        }
        throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                "ServiceNow Incident response did not include a sys_id");
    }

    /**
     * Retrieves an incident from ServiceNow by sys_id under the caller's ACL context.
     */
    @SuppressWarnings("unchecked")
    @GetMapping("/{sysId}")
    public Map<String, Object> getIncident(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable("sysId") String sysId) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        Object res = client.invokeUnifiedItsmGet("/incidents/" + sysId, verified.getTokenValue());
        return res instanceof Map<?, ?> map ? (Map<String, Object>) map : Collections.emptyMap();
    }

    /**
     * Returns full ServiceNow incident details including journal work notes/comments and flow executions.
     */
    @SuppressWarnings("unchecked")
    @GetMapping("/{sysId}/lifecycle")
    public Map<String, Object> getIncidentLifecycle(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable("sysId") String sysId) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        Object res = client.invokeUnifiedItsmGet("/incidents/" + sysId + "/lifecycle", verified.getTokenValue());
        return res instanceof Map<?, ?> map ? (Map<String, Object>) map : Collections.emptyMap();
    }

    /**
     * Posts a comment or work note onto a ServiceNow incident under the caller's identity and ACLs.
     */
    @PostMapping("/{sysId}/comments")
    public Map<String, Object> addComment(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable("sysId") String sysId,
            @RequestBody Map<String, Object> payload) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        String comment = stringValue(payload.get("comment"));
        if (comment.isBlank()) {
            comment = stringValue(payload.get("workNotes"));
        }
        if (comment.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Comment text is required");
        }
        Map<String, Object> body = new HashMap<>();
        body.put("comment", comment);
        body.put("internal", Boolean.parseBoolean(stringValue(payload.get("internal"))));
        return client.invokeUnifiedItsmWrite("POST", "/incidents/" + sysId + "/comments", body, verified.getTokenValue());
    }

    /**
     * Updates a ServiceNow incident's state (supporting resolution codes/notes and waiting for auto-close on Resolved).
     * Restricted to the assigned manager/assignee under the caller's verified JWT identity and ServiceNow ACLs.
     */
    @PostMapping("/{sysId}/transition")
    public Map<String, Object> transitionIncident(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable("sysId") String sysId,
            @RequestBody Map<String, Object> payload) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        assertAssignedManager(verified, sysId);
        String rawState = stringValue(payload.get("state"));
        if (rawState.isBlank()) {
            rawState = stringValue(payload.get("status"));
        }
        String stateCode = STATE_LABELS_TO_CODES.getOrDefault(rawState.toLowerCase(), rawState);
        if (!List.of("1", "2", "3", "6", "7", "8").contains(stateCode)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported incident state: " + rawState);
        }

        Map<String, Object> patch = new HashMap<>();
        patch.put("state", stateCode);

        if ("6".equals(stateCode) || "7".equals(stateCode)) {
            String closeCode = stringValue(payload.get("closeCode"));
            String closeNotes = stringValue(payload.get("closeNotes"));
            if ("6".equals(stateCode) && closeNotes.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Resolution notes are required when resolving an incident");
            }
            if (!closeCode.isBlank()) {
                if ("solution provided".equalsIgnoreCase(closeCode.trim())
                        || "solved (permanently)".equalsIgnoreCase(closeCode.trim())) {
                    patch.put("close_code", "Resolved \u2013 Permanent Fix Applied");
                } else {
                    patch.put("close_code", closeCode);
                }
            } else if ("6".equals(stateCode)) {
                patch.put("close_code", "Resolved \u2013 Permanent Fix Applied");
            }
            if (!closeNotes.isBlank()) {
                patch.put("close_notes", closeNotes);
            }
        }

        String workNotes = stringValue(payload.get("workNotes"));
        if (!workNotes.isBlank()) {
            patch.put("work_notes", workNotes);
        }

        Map<String, Object> res = client.invokeUnifiedItsmWrite(
                "POST", "/incidents/" + sysId + "/transition", patch, verified.getTokenValue());
        if ("6".equals(stateCode)) {
            waitForFlowCompletion(sysId, "fecb5db783dd975001e0b9c6feaad3f6");
            try {
                return getIncidentLifecycle(verified, sysId);
            } catch (Exception ignored) {
                return res;
            }
        }
        return res;
    }

    /**
     * Updates an incident in ServiceNow by sys_id. Restricted to the assigned manager/assignee under JWT ACLs.
     */
    @PatchMapping("/{sysId}")
    public Map<String, Object> updateIncident(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable("sysId") String sysId,
            @RequestBody Map<String, Object> payload) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        assertAssignedManager(verified, sysId);
        return client.invokeUnifiedItsmWrite("PATCH", "/incidents/" + sysId, payload, verified.getTokenValue());
    }

    private void assertAssignedManager(Jwt verified, String sysId) {
        String uname = JwtIdentityHelper.extractUsername(verified).toLowerCase();
        Set<String> roles = JwtIdentityHelper.extractRoles(verified);
        if (uname.isBlank() || roles.stream().noneMatch(RESOLVER_ROLES::contains)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only the assigned manager can edit or transition this incident.");
        }

        Map<String, Object> current = getIncident(verified, sysId);
        String assignedToSysId = snFieldValue(current.get("assigned_to"));
        String assignedToName = snFieldDisplay(current.get("assigned_to"));
        String assignmentGroupSysId = snFieldValue(current.get("assignment_group"));
        String assignmentGroupName = snFieldDisplay(current.get("assignment_group"));

        String resolvedSnSysId = JwtIdentityHelper.extractServiceNowSysId(verified);
        if (resolvedSnSysId.isBlank()) {
            try {
                resolvedSnSysId = stringValue(client.resolveUserSysId(uname));
            } catch (RuntimeException ignored) {
                resolvedSnSysId = "";
            }
        }

        boolean hasExplicitAssignee = !assignedToSysId.isBlank()
                || (!assignedToName.isBlank() && !"unassigned".equalsIgnoreCase(assignedToName));
        if (hasExplicitAssignee) {
            String knownFullName = KNOWN_USER_FULL_NAMES.getOrDefault(uname, "");
            boolean matchesAssignee = (!resolvedSnSysId.isBlank() && resolvedSnSysId.equalsIgnoreCase(assignedToSysId))
                    || uname.equalsIgnoreCase(assignedToName)
                    || (!knownFullName.isBlank() && knownFullName.equalsIgnoreCase(assignedToName));
            if (!matchesAssignee) {
                String ownerLabel = !assignedToName.isBlank() ? assignedToName : assignedToSysId;
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "Only the assigned manager (" + ownerLabel + ") can edit or transition this incident.");
            }
            return;
        }

        String groupLead = UNASSIGNED_GROUP_LEAD_USERNAMES.getOrDefault(
                assignmentGroupSysId.toLowerCase(),
                UNASSIGNED_GROUP_LEAD_USERNAMES.getOrDefault(assignmentGroupName.toLowerCase(), ""));
        boolean matchesGroup = (!groupLead.isBlank() && uname.equalsIgnoreCase(groupLead))
                || hasMatchingGroup(verified.getClaims().get("groups"), assignmentGroupName);
        if (!matchesGroup) {
            String groupLabel = !assignmentGroupName.isBlank() ? assignmentGroupName : "this incident";
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only the assigned manager for " + groupLabel + " can edit or transition this incident.");
        }
    }

    private static boolean hasMatchingGroup(Object groupsClaim, String assignmentGroupName) {
        if (groupsClaim == null || assignmentGroupName == null || assignmentGroupName.isBlank()) {
            return false;
        }
        if (groupsClaim instanceof Collection<?> col) {
            for (Object item : col) {
                if (item != null && assignmentGroupName.equalsIgnoreCase(String.valueOf(item).trim())) {
                    return true;
                }
            }
            return false;
        }
        for (String token : String.valueOf(groupsClaim).split(",")) {
            if (assignmentGroupName.equalsIgnoreCase(token.trim())) {
                return true;
            }
        }
        return false;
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

    private void waitForFlowCompletion(String sysId, String flowId) {
        for (int attempt = 0; attempt < 12; attempt++) {
            try {
                Thread.sleep(500L);
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                return;
            }
            List<Map<String, Object>> contexts = client.queryRecords(
                    "sys_flow_context",
                    "source_record=" + sysId + "^flow=" + flowId + "^ORDERBYDESCsys_created_on",
                    1,
                    false);
            if (!contexts.isEmpty()) {
                String state = stringValue(contexts.get(0).get("state")).toUpperCase();
                if ("COMPLETE".equals(state) || "ERROR".equals(state) || "CANCELLED".equals(state)) {
                    return;
                }
            }
        }
    }

    private static String extractValue(Object raw) {
        if (raw == null) return "";
        if (raw instanceof Map<?, ?> map) {
            Object val = map.get("value");
            return val != null ? String.valueOf(val).trim() : "";
        }
        return String.valueOf(raw).trim();
    }

    private static String stringValue(Object raw) {
        return raw == null ? "" : String.valueOf(raw).trim();
    }
}
