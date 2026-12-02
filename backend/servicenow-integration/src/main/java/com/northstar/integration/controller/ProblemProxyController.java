package com.northstar.integration.controller;

import com.northstar.integration.client.ServiceNowApiClient;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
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
 * REST controller for proxying ServiceNow Problem investigation, RCA, Normal Change creation,
 * related Incident linking, and Auto-Resolve workflows.
 */
@RestController
@RequestMapping("/integration/problems")
public class ProblemProxyController {
    private static final String FLOW_PROBLEM_TRIAGE = "8d8a63022ffc17107528118a6fa4e3c7";
    private static final String FLOW_AUTO_RESOLVE_INCIDENTS = "f6c352532f309f107528118a6fa4e33d";
    private static final String FLOW_AUTO_CREATE_CHANGE = "c71f7f4f2f7c1f107528118a6fa4e35f";

    private static final Map<String, String> STATE_LABELS_TO_CODES = Map.ofEntries(
            Map.entry("new", "101"),
            Map.entry("101", "101"),
            Map.entry("assess", "102"),
            Map.entry("102", "102"),
            Map.entry("root cause analysis", "103"),
            Map.entry("root_cause_analysis", "103"),
            Map.entry("rca", "103"),
            Map.entry("rca underway", "103"),
            Map.entry("103", "103"),
            Map.entry("fix in progress", "104"),
            Map.entry("fix_in_progress", "104"),
            Map.entry("104", "104"),
            Map.entry("resolved", "106"),
            Map.entry("106", "106"),
            Map.entry("closed", "107"),
            Map.entry("107", "107")
    );

    private static final List<String> ALLOWED_RESOLUTION_CODES = List.of(
            "fix_applied", "risk_accepted", "canceled", "duplicate"
    );
    private static final List<String> ORDERED_STATES = List.of(
            "101", "102", "103", "104", "106", "107"
    );
    private static final String DEFAULT_ASSIGNEE_SYS_ID = "6816f79cc0a8016401c5a33be04be441";

    private final ServiceNowApiClient client;

    public ProblemProxyController(ServiceNowApiClient client) {
        this.client = client;
    }

    /**
     * Lists live problem tickets from ServiceNow Table API with display values.
     */
    @GetMapping
    public List<Map<String, Object>> listProblems(@RequestParam(value = "limit", defaultValue = "50") int limit) {
        return client.queryRecords("problem", "ORDERBYDESCsys_created_on", limit, true);
    }

    /**
     * Creates a Problem ticket in ServiceNow and waits briefly for automated RCA triage routing.
     */
    @PostMapping
    public Map<String, Object> createProblem(@RequestBody Map<String, Object> payload) {
        Map<String, Object> created = client.createProblem(payload);
        String sysId = extractValue(created.get("sys_id"));
        if (!sysId.isBlank()) {
            waitForFlowCompletion(sysId, FLOW_PROBLEM_TRIAGE);
            try {
                return client.getRecord("problem", sysId, true);
            } catch (Exception ignored) {
                return created;
            }
        }
        return created;
    }

    /**
     * Retrieves a Problem ticket with display values.
     */
    @GetMapping("/{sysId}")
    public Map<String, Object> getProblem(@PathVariable("sysId") String sysId) {
        return client.getRecord("problem", sysId, true);
    }

    /**
     * Returns full Problem lifecycle bundle: problem record, linked incidents, linked RFC change request,
     * journal work notes/comments, and ServiceNow flow executions.
     */
    @GetMapping("/{sysId}/lifecycle")
    public Map<String, Object> getProblemLifecycle(@PathVariable("sysId") String sysId) {
        return buildLifecycleBundle(sysId);
    }

    /**
     * Adds an internal work note or comment to a ServiceNow Problem and returns the refreshed lifecycle bundle.
     */
    @PostMapping("/{sysId}/comments")
    public Map<String, Object> addComment(@PathVariable("sysId") String sysId, @RequestBody Map<String, Object> payload) {
        String note = stringValue(payload.get("workNotes"));
        if (note.isBlank()) {
            note = stringValue(payload.get("comment"));
        }
        if (note.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Work note or comment text is required");
        }
        boolean useComments = payload.containsKey("internal") && !Boolean.parseBoolean(stringValue(payload.get("internal")));
        client.updateRecord("problem", sysId, Map.of(useComments ? "comments" : "work_notes", note));
        return buildLifecycleBundle(sysId);
    }

    /**
     * Transitions a ServiceNow Problem state and/or updates RCA/fix/resolution fields,
     * waiting for ServiceNow Change creation and Incident auto-resolve flows when triggered.
     */
    @PostMapping("/{sysId}/transition")
    public Map<String, Object> transitionProblem(
            @PathVariable("sysId") String sysId,
            @RequestBody Map<String, Object> payload) {
        Map<String, Object> current = client.getRecord("problem", sysId, true);
        String currentState = extractValue(current.get("state"));
        String currentRfc = extractValue(current.get("rfc"));
        String currentCauseNotes = extractValue(current.get("cause_notes"));

        String rawState = stringValue(payload.get("state"));
        if (rawState.isBlank()) {
            rawState = stringValue(payload.get("status"));
        }
        boolean requestedStateChange = !rawState.isBlank();
        String stateCode = !requestedStateChange
                ? currentState
                : STATE_LABELS_TO_CODES.getOrDefault(rawState.toLowerCase(), rawState);

        if (!List.of("101", "102", "103", "104", "106", "107").contains(stateCode)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported problem state: " + rawState);
        }

        Map<String, Object> patch = new HashMap<>();
        if (requestedStateChange) {
            patch.put("state", stateCode);
        }

        copyIfPresent(payload, patch, "causeNotes", "cause_notes");
        copyIfPresent(payload, patch, "cause_notes", "cause_notes");
        copyIfPresent(payload, patch, "fixNotes", "fix_notes");
        copyIfPresent(payload, patch, "fix_notes", "fix_notes");
        copyIfPresent(payload, patch, "workaround", "workaround");
        copyIfPresent(payload, patch, "subcategory", "subcategory");
        copyIfPresent(payload, patch, "assignmentGroup", "assignment_group");
        copyIfPresent(payload, patch, "assignment_group", "assignment_group");
        copyIfPresent(payload, patch, "assignedTo", "assigned_to");
        copyIfPresent(payload, patch, "assigned_to", "assigned_to");
        copyIfPresent(payload, patch, "workNotes", "work_notes");
        copyIfPresent(payload, patch, "work_notes", "work_notes");

        if (payload.containsKey("knownError") || payload.containsKey("known_error")) {
            Object rawKe = payload.containsKey("knownError") ? payload.get("knownError") : payload.get("known_error");
            patch.put("known_error", Boolean.parseBoolean(String.valueOf(rawKe)));
        }

        String resolutionCode = stringValue(payload.get("resolutionCode"));
        if (resolutionCode.isBlank()) {
            resolutionCode = stringValue(payload.get("resolution_code"));
        }
        if ("106".equals(stateCode) && resolutionCode.isBlank()) {
            resolutionCode = extractValue(current.get("resolution_code"));
            if (resolutionCode.isBlank()) {
                resolutionCode = "fix_applied";
            }
        }
        if (!resolutionCode.isBlank()) {
            if (!ALLOWED_RESOLUTION_CODES.contains(resolutionCode)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported resolution_code: " + resolutionCode);
            }
            patch.put("resolution_code", resolutionCode);
        }

        if (patch.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No problem updates specified");
        }

        if (requestedStateChange && !stateCode.equals(currentState)) {
            // Moving out of New (101) into Assess (102+) requires assigned_to by ServiceNow Data Policy.
            if (!patch.containsKey("assigned_to") && extractValue(current.get("assigned_to")).isBlank()) {
                String groupSysId = patch.containsKey("assignment_group")
                        ? stringValue(patch.get("assignment_group"))
                        : extractValue(current.get("assignment_group"));
                patch.put("assigned_to", resolveDefaultAssigneeForGroup(groupSysId));
            }

            List<String> steps = computeTransitionPath(currentState, stateCode, resolutionCode);
            for (int i = 0; i < steps.size(); i++) {
                String stepState = steps.get(i);
                Map<String, Object> stepPayload = (i == 0) ? new HashMap<>(patch) : new HashMap<>();
                stepPayload.put("state", stepState);
                if (!"106".equals(stepState) && !"107".equals(stepState)) {
                    stepPayload.remove("resolution_code");
                } else if (!resolutionCode.isBlank()) {
                    stepPayload.put("resolution_code", resolutionCode);
                }
                client.transitionProblem(sysId, stepPayload);
            }
        } else {
            client.updateRecord("problem", sysId, patch);
        }

        Map<String, Object> afterPatch = client.getRecord("problem", sysId, true);
        String afterState = extractValue(afterPatch.get("state"));
        boolean stateApplied = !requestedStateChange || stateCode.equals(currentState) || stateCode.equals(afterState);

        String effectiveCause = patch.containsKey("cause_notes")
                ? stringValue(patch.get("cause_notes"))
                : currentCauseNotes;
        boolean visitedRcaOrFix = "103".equals(afterState)
                || "104".equals(afterState)
                || computeTransitionPath(currentState, stateCode, resolutionCode).contains("103");
        if (stateApplied
                && visitedRcaOrFix
                && !effectiveCause.isBlank()
                && currentRfc.isBlank()) {
            waitForFlowCompletion(sysId, FLOW_AUTO_CREATE_CHANGE);
        }
        if (stateApplied && "106".equals(afterState) && "fix_applied".equals(extractValue(afterPatch.get("resolution_code")))) {
            waitForFlowCompletion(sysId, FLOW_AUTO_RESOLVE_INCIDENTS);
        }

        Map<String, Object> bundle = buildLifecycleBundle(sysId);
        bundle.put("stateTransitionApplied", stateApplied);
        return bundle;
    }

    /**
     * Links an existing ServiceNow Incident to this Problem via incident.u_problem_id.
     */
    @PostMapping("/{sysId}/link-incident")
    public Map<String, Object> linkIncident(
            @PathVariable("sysId") String sysId,
            @RequestBody Map<String, Object> payload) {
        String incidentSysId = stringValue(payload.get("incidentSysId"));
        if (incidentSysId.isBlank()) {
            incidentSysId = stringValue(payload.get("incident_sys_id"));
        }
        if (incidentSysId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "incidentSysId is required");
        }

        Map<String, Object> problem = client.getRecord("problem", sysId, true);
        String prbNum = extractDisplay(problem.get("number"));
        Map<String, Object> incident = client.getRecord("incident", incidentSysId, true);
        String incNum = extractDisplay(incident.get("number"));

        client.updateRecord("incident", incidentSysId, Map.of(
                "u_problem_id", sysId,
                "work_notes", "[NORTHSTAR] Linked to Problem " + (prbNum.isBlank() ? sysId : prbNum)
        ));
        client.updateRecord("problem", sysId, Map.of(
                "work_notes", "[NORTHSTAR] Linked Incident " + (incNum.isBlank() ? incidentSysId : incNum)
        ));
        return buildLifecycleBundle(sysId);
    }

    @PatchMapping("/{sysId}")
    public Map<String, Object> updateProblem(@PathVariable("sysId") String sysId, @RequestBody Map<String, Object> payload) {
        return client.updateRecord("problem", sysId, payload);
    }

    private Map<String, Object> buildLifecycleBundle(String sysId) {
        Map<String, Object> problem = client.getRecord("problem", sysId, true);
        List<Map<String, Object>> relatedIncidents = client.queryRecords(
                "incident",
                "u_problem_id=" + sysId + "^ORDERBYDESCsys_created_on",
                50,
                true);
        List<Map<String, Object>> notes = client.queryRecords(
                "sys_journal_field",
                "element_id=" + sysId + "^elementINwork_notes,comments^ORDERBYDESCsys_created_on",
                50,
                true);
        List<Map<String, Object>> flows = client.queryRecords(
                "sys_flow_context",
                "source_record=" + sysId + "^ORDERBYDESCsys_created_on",
                15,
                true);

        Map<String, Object> linkedChange = null;
        String rfcSysId = extractValue(problem.get("rfc"));
        if (rfcSysId.length() == 32 && rfcSysId.matches("^[0-9a-fA-F]{32}$")) {
            try {
                linkedChange = client.getRecord("change_request", rfcSysId, true);
            } catch (Exception ignored) {
                linkedChange = null;
            }
        }

        Map<String, Object> bundle = new HashMap<>();
        bundle.put("problem", problem);
        bundle.put("relatedIncidents", relatedIncidents);
        bundle.put("linkedChange", linkedChange);
        bundle.put("journal", notes);
        bundle.put("flowExecutions", flows);
        bundle.put("serviceNowRecordUrl", client.getBaseUrl() + "/nav_to.do?uri=problem.do?sys_id=" + sysId);
        return bundle;
    }

    private List<String> computeTransitionPath(String fromState, String toState, String resolutionCode) {
        if ("103".equals(toState) && List.of("104", "106", "107").contains(fromState)) {
            return List.of("103");
        }
        if ("107".equals(toState)
                && List.of("102", "103", "104").contains(fromState)
                && List.of("risk_accepted", "canceled", "duplicate").contains(resolutionCode)) {
            return List.of("107");
        }
        int fromIdx = ORDERED_STATES.indexOf(fromState);
        int toIdx = ORDERED_STATES.indexOf(toState);
        if (fromIdx >= 0 && toIdx > fromIdx) {
            List<String> steps = new ArrayList<>();
            for (int i = fromIdx + 1; i <= toIdx; i++) {
                steps.add(ORDERED_STATES.get(i));
            }
            return steps;
        }
        return List.of(toState);
    }

    private String resolveDefaultAssigneeForGroup(String groupSysId) {
        if (groupSysId != null && !groupSysId.isBlank()) {
            try {
                List<Map<String, Object>> members = client.queryRecords(
                        "sys_user_grmember",
                        "group=" + groupSysId + "^user.active=true",
                        1,
                        false);
                if (!members.isEmpty()) {
                    String userId = extractValue(members.get(0).get("user"));
                    if (!userId.isBlank()) {
                        return userId;
                    }
                }
            } catch (Exception ignored) {
                // Fall back to System Administrator when group lookup returns nothing.
            }
        }
        return DEFAULT_ASSIGNEE_SYS_ID;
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

    private static void copyIfPresent(Map<String, Object> src, Map<String, Object> dst, String srcKey, String dstKey) {
        if (src.containsKey(srcKey) && src.get(srcKey) != null) {
            String val = String.valueOf(src.get(srcKey)).trim();
            if (!val.isBlank()) {
                dst.put(dstKey, val);
            }
        }
    }

    private static String extractValue(Object raw) {
        if (raw == null) return "";
        if (raw instanceof Map<?, ?> map) {
            Object val = map.get("value");
            if (val != null && !String.valueOf(val).isBlank()) return String.valueOf(val).trim();
            Object disp = map.get("display_value");
            return disp == null ? "" : String.valueOf(disp).trim();
        }
        return String.valueOf(raw).trim();
    }

    private static String extractDisplay(Object raw) {
        if (raw == null) return "";
        if (raw instanceof Map<?, ?> map) {
            Object disp = map.get("display_value");
            if (disp != null && !String.valueOf(disp).isBlank()) return String.valueOf(disp).trim();
            Object val = map.get("value");
            return val == null ? "" : String.valueOf(val).trim();
        }
        return String.valueOf(raw).trim();
    }

    private static String stringValue(Object raw) {
        return raw == null ? "" : String.valueOf(raw).trim();
    }
}
