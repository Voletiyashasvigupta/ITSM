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
 * REST controller for proxying incident creation, triage/lifecycle details, comments, and state updates to ServiceNow.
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
            "b03a23ce2fbc17107528118a6fa4e371", "aarav",
            "core banking dba", "neha",
            "a23a63ce2fbc17107528118a6fa4e34a", "neha",
            "network operations lead", "rohan",
            "653a23ce2fbc17107528118a6fa4e3b0", "rohan",
            "hardware support specialist", "daniel",
            "4a3a63ce2fbc17107528118a6fa4e326", "daniel"
    );

    private final ServiceNowApiClient client;

    public IncidentProxyController(ServiceNowApiClient client) {
        this.client = client;
    }

    /**
     * Lists live incidents directly from ServiceNow Table API with display values for assignment, state, and priority.
     */
    @GetMapping
    public List<Map<String, Object>> listIncidents(@RequestParam(value = "limit", defaultValue = "50") int limit) {
        return client.queryRecords("incident", "ORDERBYDESCsys_created_on", limit, true);
    }

    /**
     * Creates an incident in ServiceNow and briefly waits for automated triage routing to settle.
     */
    @PostMapping
    public Map<String, Object> createIncident(@RequestBody Map<String, Object> payload) {
        Map<String, Object> created = client.createIncident(payload);
        Object sysIdObj = created.get("sys_id");
        if (sysIdObj != null) {
            String sysId = String.valueOf(sysIdObj);
            waitForFlowCompletion(sysId, "eee5cb8e2fb817107528118a6fa4e3b0");
            try {
                return client.getRecord("incident", sysId, true);
            } catch (Exception ignored) {
                return created;
            }
        }
        return created;
    }

    /**
     * Retrieves an incident from ServiceNow by sys_id with display values.
     */
    @GetMapping("/{sysId}")
    public Map<String, Object> getIncident(@PathVariable("sysId") String sysId) {
        return client.getRecord("incident", sysId, true);
    }

    /**
     * Returns full ServiceNow incident details including journal work notes/comments and flow executions.
     */
    @GetMapping("/{sysId}/lifecycle")
    public Map<String, Object> getIncidentLifecycle(@PathVariable("sysId") String sysId) {
        return buildLifecycleBundle(sysId);
    }

    /**
     * Posts a comment or work note onto a ServiceNow incident and returns the refreshed lifecycle bundle.
     */
    @PostMapping("/{sysId}/comments")
    public Map<String, Object> addComment(@PathVariable("sysId") String sysId, @RequestBody Map<String, Object> payload) {
        String comment = stringValue(payload.get("comment"));
        if (comment.isBlank()) {
            comment = stringValue(payload.get("workNotes"));
        }
        if (comment.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Comment text is required");
        }
        String field = Boolean.parseBoolean(stringValue(payload.get("internal"))) ? "work_notes" : "comments";
        client.updateRecord("incident", sysId, Map.of(field, comment));
        return buildLifecycleBundle(sysId);
    }

    /**
     * Updates a ServiceNow incident's state (supporting resolution codes/notes and waiting for auto-close on Resolved).
     * Restricted to the assigned manager/assignee of the incident.
     */
    @PostMapping("/{sysId}/transition")
    public Map<String, Object> transitionIncident(
            @PathVariable("sysId") String sysId,
            @RequestHeader(value = "X-Authenticated-Username", required = false) String callerUsername,
            @RequestHeader(value = "X-ServiceNow-User-SysId", required = false) String callerSnSysId,
            @RequestHeader(value = "X-Authenticated-Roles", required = false) String callerRoles,
            @RequestHeader(value = "X-Authenticated-Groups", required = false) String callerGroups,
            @RequestBody Map<String, Object> payload) {
        assertAssignedManager(sysId, callerUsername, callerSnSysId, callerRoles, callerGroups);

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
                patch.put("close_code", closeCode);
            } else if ("6".equals(stateCode)) {
                patch.put("close_code", "Solution provided");
            }
            if (!closeNotes.isBlank()) {
                patch.put("close_notes", closeNotes);
            }
        }

        String workNotes = stringValue(payload.get("workNotes"));
        if (!workNotes.isBlank()) {
            patch.put("work_notes", workNotes);
        }

        client.updateRecord("incident", sysId, patch);
        if ("6".equals(stateCode)) {
            waitForFlowCompletion(sysId, "affdf58b2fb8db107528118a6fa4e35a");
        }
        return buildLifecycleBundle(sysId);
    }

    /**
     * Updates an incident in ServiceNow by sys_id. Restricted to the assigned manager/assignee.
     */
    @PatchMapping("/{sysId}")
    public Map<String, Object> updateIncident(
            @PathVariable("sysId") String sysId,
            @RequestHeader(value = "X-Authenticated-Username", required = false) String callerUsername,
            @RequestHeader(value = "X-ServiceNow-User-SysId", required = false) String callerSnSysId,
            @RequestHeader(value = "X-Authenticated-Roles", required = false) String callerRoles,
            @RequestHeader(value = "X-Authenticated-Groups", required = false) String callerGroups,
            @RequestBody Map<String, Object> payload) {
        assertAssignedManager(sysId, callerUsername, callerSnSysId, callerRoles, callerGroups);
        return client.updateRecord("incident", sysId, payload);
    }

    private void assertAssignedManager(
            String sysId,
            String callerUsername,
            String callerSnSysId,
            String callerRoles,
            String callerGroups) {
        String uname = stringValue(callerUsername).toLowerCase();
        if (uname.isBlank() || !hasResolverRole(callerRoles)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only the assigned manager can edit or transition this incident.");
        }

        Map<String, Object> current = client.getRecord("incident", sysId, true);
        String assignedToSysId = snFieldValue(current.get("assigned_to"));
        String assignedToName = snFieldDisplay(current.get("assigned_to"));
        String assignmentGroupSysId = snFieldValue(current.get("assignment_group"));
        String assignmentGroupName = snFieldDisplay(current.get("assignment_group"));

        String resolvedSnSysId = stringValue(callerSnSysId);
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
                || hasMatchingGroup(callerGroups, assignmentGroupName);
        if (!matchesGroup) {
            String groupLabel = !assignmentGroupName.isBlank() ? assignmentGroupName : "this incident";
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only the assigned manager for " + groupLabel + " can edit or transition this incident.");
        }
    }

    private static boolean hasResolverRole(String callerRoles) {
        if (callerRoles == null || callerRoles.isBlank()) {
            return false;
        }
        for (String token : callerRoles.split(",")) {
            if (RESOLVER_ROLES.contains(token.trim().toUpperCase())) {
                return true;
            }
        }
        return false;
    }

    private static boolean hasMatchingGroup(String callerGroups, String assignmentGroupName) {
        if (callerGroups == null || callerGroups.isBlank()
                || assignmentGroupName == null || assignmentGroupName.isBlank()) {
            return false;
        }
        for (String token : callerGroups.split(",")) {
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

    private Map<String, Object> buildLifecycleBundle(String sysId) {
        Map<String, Object> incident = client.getRecord("incident", sysId, true);
        List<Map<String, Object>> notes = client.queryRecords(
                "sys_journal_field",
                "element_id=" + sysId + "^elementINwork_notes,comments^ORDERBYDESCsys_created_on",
                50,
                true);
        List<Map<String, Object>> flows = client.queryRecords(
                "sys_flow_context",
                "source_record=" + sysId + "^ORDERBYDESCsys_created_on",
                10,
                true);
        Map<String, Object> bundle = new HashMap<>();
        bundle.put("incident", incident);
        bundle.put("journal", notes);
        bundle.put("flowExecutions", flows);
        return bundle;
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

    private static String stringValue(Object raw) {
        return raw == null ? "" : String.valueOf(raw).trim();
    }
}
