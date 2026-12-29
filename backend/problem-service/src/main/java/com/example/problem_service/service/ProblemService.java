package com.example.problem_service.service;
import org.springframework.stereotype.Service;
import com.example.problem_service.repository.ProblemRepository;
import com.example.problem_service.entity.Problem;
import com.example.problem_service.integration.ServiceNowProblemClient;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Business service orchestrating ITIL Problem Management operations.
 *
 * <p><b>Purpose:</b> Implements problem lifecycle management: initial intake, triage and assignment (manager),
 * root cause analysis and workaround documentation (analyst), resolution execution (engineer), status transitions,
 * and deletion.
 *
 * <p><b>Downstream / Workflow:</b> Called by {@link com.example.problem_service.controller.ProblemController} and
 * interacts with {@link ProblemRepository}.
 */
@Service
public class ProblemService {
    private final ProblemRepository repository;
    private final ServiceNowProblemClient serviceNowClient;

    /**
     * Constructs the ProblemService with injected repository and ServiceNow client.
     *
     * @param repository Problem entity repository.
     * @param serviceNowClient ServiceNow problem client.
     */
    public ProblemService(ProblemRepository repository, ServiceNowProblemClient serviceNowClient) {
        this.repository = repository;
        this.serviceNowClient = serviceNowClient;
    }

    /**
     * Creates a new problem record, setting initial status to OPEN and default priority.
     * Synchronizes directly with external ServiceNow instance to obtain an official PRB ticket number.
     *
     * @param p Problem entity to persist.
     * @return Saved Problem entity.
     */
    public Problem createProblem(Problem p) {
        p.setStatus("OPEN");
        p.setPriority(p.getPriority() == null ? "MEDIUM" : p.getPriority().toUpperCase());
        p.setServicenowSyncStatus("PENDING");
        return syncToServiceNow(repository.save(p));
    }

    /** Reconciles one existing local Problem without replacing a verified remote mapping. */
    public Problem syncProblem(Long id) {
        return syncToServiceNow(getProblemById(id));
    }

    private Problem syncToServiceNow(Problem problem) {
        problem.setServicenowSyncStatus("PENDING");
        problem.setServicenowSyncError(null);
        try {
            Map<String, Object> remote;
            String existingSysId = trim(problem.getServicenowSysId());
            if (!existingSysId.isBlank()) {
                remote = serviceNowClient.getProblem(existingSysId);
                String readBackId = remoteValue(remote.get("sys_id"));
                if (!existingSysId.equalsIgnoreCase(readBackId)) {
                    throw new IllegalStateException("Existing ServiceNow Problem mapping did not match read-back");
                }
                Map<String, Object> updates = problemPayload(problem);
                updates.remove("short_description");
                updates.remove("description");
                remote = serviceNowClient.transitionProblem(existingSysId, updates);
                Map<String, Object> verified = serviceNowClient.getProblem(existingSysId);
                if (!existingSysId.equalsIgnoreCase(remoteValue(verified.get("sys_id")))) {
                    throw new IllegalStateException("ServiceNow Problem update read-back did not match mapping");
                }
                verifyProblemStateAndAssignment(problem, updates, verified);
                remote = verified;
            } else {
                Map<String, Object> createPayload = problemPayload(problem);
                createPayload.put("state", "101");
                remote = serviceNowClient.createProblem(createPayload);
                String createdSysId = remoteValue(remote == null ? null : remote.get("sys_id"));
                if (createdSysId.isBlank()) {
                    throw new IllegalStateException("ServiceNow Problem response did not include sys_id");
                }
                // Save the mapping before later lifecycle steps so a failed transition can retry safely.
                problem.setServicenowSysId(createdSysId);
                remote = serviceNowClient.getProblem(createdSysId);
                if (!createdSysId.equalsIgnoreCase(remoteValue(remote.get("sys_id")))) {
                    throw new IllegalStateException("ServiceNow Problem create read-back did not match");
                }
                verifyProblemStateAndAssignment(problem, createPayload, remote);
                Map<String, Object> target = problemPayload(problem);
                if (!"101".equals(String.valueOf(target.get("state")))) {
                    serviceNowClient.transitionProblem(createdSysId, target);
                    remote = serviceNowClient.getProblem(createdSysId);
                    verifyProblemStateAndAssignment(problem, target, remote);
                }
            }
            String remoteNumber = remoteValue(remote.get("number"));
            if (!remoteNumber.isBlank()) problem.setProblemNumber(remoteNumber);
            problem.setServicenowSyncStatus("SYNCED");
            problem.setServicenowSyncError(null);
        } catch (Exception ex) {
            problem.setServicenowSyncStatus("FAILED");
            problem.setServicenowSyncError(safeSyncError(ex));
        }
        return repository.save(problem);
    }

    private void verifyProblemStateAndAssignment(Problem problem, Map<String, Object> requested,
            Map<String, Object> readBack) {
        String expectedState = trim(String.valueOf(requested.getOrDefault("state", "")));
        if (!expectedState.isBlank() && !expectedState.equals(remoteValue(readBack.get("state")))) {
            throw new IllegalStateException("ServiceNow Problem state did not persist after lifecycle transition");
        }
        if (requested.containsKey("assigned_to") && remoteValue(readBack.get("assigned_to")).isBlank()) {
            throw new IllegalStateException("ServiceNow Problem assignee did not persist after lifecycle transition");
        }
    }

    private Map<String, Object> problemPayload(Problem p) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("short_description", p.getTitle());
        payload.put("description", p.getDescription() != null ? p.getDescription() : p.getTitle());
        payload.put("category", p.getCategory() != null ? p.getCategory() : "software");
        payload.put("priority", p.getPriority() != null ? p.getPriority() : "3");
        payload.put("correlation_id", "northstar-problem-" + p.getId());
        payload.put("active", !List.of("RESOLVED", "CLOSED").contains(trim(p.getStatus()).toUpperCase()));
        String assignee = !trim(p.getAssignedTo()).isBlank() ? trim(p.getAssignedTo())
                : !trim(p.getAssignedEngineer()).isBlank() ? trim(p.getAssignedEngineer())
                : trim(p.getAssignedAnalyst());
        if (!assignee.isBlank()) payload.put("assigned_to", assignee);
        String state = problemState(p.getStatus());
        if (!state.isBlank()) payload.put("state", state);
        if (p.getRootCause() != null && !p.getRootCause().isBlank()) payload.put("cause_notes", p.getRootCause());
        if (p.getResolution() != null && !p.getResolution().isBlank()) payload.put("fix_notes", p.getResolution());
        if (p.getWorkaround() != null && !p.getWorkaround().isBlank()) payload.put("workaround", p.getWorkaround());
        if (p.getKnownError() != null && !p.getKnownError().isBlank()) payload.put("known_error", true);
        if (p.getInvestigationNotes() != null && !p.getInvestigationNotes().isBlank()) {
            payload.put("work_notes", p.getInvestigationNotes());
        }
        if ("RESOLVED".equalsIgnoreCase(p.getStatus())) payload.put("resolution_code", "fix_applied");
        return payload;
    }

    private String problemState(String status) {
        if (status == null) return "101";
        return switch (status.trim().toUpperCase()) {
            case "ASSIGNED" -> "102";
            case "INVESTIGATION", "ROOT_CAUSE_IDENTIFIED" -> "103";
            case "SOLUTION_IN_PROGRESS" -> "104";
            case "RESOLVED" -> "106";
            case "CLOSED" -> "107";
            default -> "101";
        };
    }

    private String remoteValue(Object value) {
        if (value instanceof Map<?, ?> map) {
            Object raw = map.containsKey("value") ? map.get("value") : map.get("display_value");
            return raw == null ? "" : String.valueOf(raw).trim();
        }
        return value == null ? "" : String.valueOf(value).trim();
    }

    private String trim(String value) {
        return value == null ? "" : value.trim();
    }

    private String safeSyncError(Exception ex) {
        if (ex instanceof org.springframework.web.client.RestClientResponseException response) {
            return "ServiceNow integration returned HTTP " + response.getStatusCode().value();
        }
        if (ex instanceof org.springframework.web.server.ResponseStatusException response) {
            return "ServiceNow integration returned HTTP " + response.getStatusCode().value();
        }
        return "ServiceNow integration failed (" + ex.getClass().getSimpleName() + ")";
    }

    /**
     * Retrieves all problems across the platform.
     *
     * @return List of all problems.
     */
    public List<Problem> getAllProblems() {
        return repository.findAll();
    }

    /**
     * Retrieves problems created by a specific user.
     *
     * @param email User email.
     * @return Matching problems.
     */
    public List<Problem> getProblemsByCreator(String email) {
        return repository.findByCreatedBy(email);
    }

    /**
     * Retrieves problems assigned to a specific analyst.
     *
     * @param email Analyst email.
     * @return Matching problems.
     */
    public List<Problem> getProblemsByAnalyst(String email) {
        return repository.findByAssignedAnalyst(email);
    }

    /**
     * Retrieves problems assigned to a specific engineer.
     *
     * @param email Engineer email.
     * @return Matching problems.
     */
    public List<Problem> getProblemsByEngineer(String email) {
        return repository.findByAssignedEngineer(email);
    }

    /**
     * Finds a problem by ID or throws {@link ProblemNotFoundException}.
     *
     * @param id Problem ID.
     * @return Located Problem entity.
     */
    public Problem getProblemById(Long id) {
        return repository.findById(id).orElseThrow(() -> new ProblemNotFoundException("Problem not found with ID: " + id));
    }

    /**
     * Applies manager-level triage: sets category, priority, assigned analyst, and assigned engineer.
     *
     * @param id Problem ID.
     * @param category Category string.
     * @param priority Priority string.
     * @param analyst Assigned analyst email.
     * @param engineer Assigned engineer email.
     * @return Updated Problem entity.
     */
    public Problem managerUpdate(Long id, String category, String priority, String analyst, String engineer) {
        Problem p = getProblemById(id);
        if (category != null) p.setCategory(category);
        if (priority != null) p.setPriority(priority.toUpperCase());
        if (analyst != null) p.setAssignedAnalyst(analyst);
        if (engineer != null) p.setAssignedEngineer(engineer);
        if (p.getStatus().equals("OPEN")) p.setStatus("ASSIGNED");
        return syncToServiceNow(repository.save(p));
    }

    /**
     * Applies analyst investigation updates: notes, root cause, workaround, known error, and status.
     *
     * @param id Problem ID.
     * @param notes Investigation notes.
     * @param rootCause Root cause description.
     * @param workaround Workaround steps.
     * @param knownError Known error documentation.
     * @param status Transitioned status.
     * @return Updated Problem entity.
     */
    public Problem analystUpdate(Long id, String notes, String rootCause, String workaround, String knownError, String status) {
        Problem p = getProblemById(id);
        if (notes != null) p.setInvestigationNotes(notes);
        if (rootCause != null) p.setRootCause(rootCause);
        if (workaround != null) p.setWorkaround(workaround);
        if (knownError != null) p.setKnownError(knownError);
        if (status != null) p.setStatus(status.toUpperCase());
        return syncToServiceNow(repository.save(p));
    }

    /**
     * Applies technical engineer resolution updates: technical notes, resolution details, and status.
     *
     * @param id Problem ID.
     * @param notes Technical work notes.
     * @param resolution Resolution description.
     * @param status Transitioned status.
     * @return Updated Problem entity.
     */
    public Problem engineerUpdate(Long id, String notes, String resolution, String status) {
        Problem p = getProblemById(id);
        if (notes != null) p.setTechnicalNotes(notes);
        if (resolution != null) p.setResolution(resolution);
        if (status != null) p.setStatus(status.toUpperCase());
        return syncToServiceNow(repository.save(p));
    }

    /**
     * Transitions problem status by a manager.
     *
     * @param id Problem ID.
     * @param status Target status string.
     * @return Updated Problem entity.
     */
    public Problem managerStatus(Long id, String status) {
        Problem p = getProblemById(id);
        p.setStatus(status.toUpperCase());
        return syncToServiceNow(repository.save(p));
    }

    /**
     * Updates general problem fields.
     *
     * @param id Problem ID.
     * @param updated Problem entity containing updated fields.
     * @return Updated Problem entity.
     */
    public Problem updateProblem(Long id, Problem updated) {
        Problem p = getProblemById(id);
        p.setTitle(updated.getTitle());
        p.setDescription(updated.getDescription());
        p.setCategory(updated.getCategory());
        p.setPriority(updated.getPriority());
        p.setStatus(updated.getStatus());
        p.setAssignedTo(updated.getAssignedTo());
        return syncToServiceNow(repository.save(p));
    }

    /**
     * Permanently deletes a problem entity.
     *
     * @param id Problem ID.
     */
    public void deleteProblem(Long id) {
        repository.delete(getProblemById(id));
    }
}
