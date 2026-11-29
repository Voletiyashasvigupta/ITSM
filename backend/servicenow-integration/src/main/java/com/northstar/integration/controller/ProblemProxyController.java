package com.northstar.integration.controller;

import com.northstar.integration.client.ServiceNowApiClient;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST controller for proxying problem records to external ServiceNow.
 *
 * <p><b>Downstream / Workflow:</b> Called on {@code POST /integration/problems} and {@code GET /integration/problems}.
 * Returns created ServiceNow PRB ticket metadata (including number and sys_id).
 */
@RestController
@RequestMapping("/integration/problems")
public class ProblemProxyController {
    private final ServiceNowApiClient client;

    public ProblemProxyController(ServiceNowApiClient client) {
        this.client = client;
    }

    /**
     * Lists live problem tickets directly from ServiceNow Table API.
     */
    @GetMapping
    public List<Map<String, Object>> listProblems(@RequestParam(value = "limit", defaultValue = "50") int limit) {
        return client.queryRecords("problem", "ORDERBYDESCsys_created_on", limit);
    }

    @PostMapping
    public Map<String, Object> createProblem(@RequestBody Map<String, Object> payload) {
        return client.createProblem(payload);
    }

    @GetMapping("/{sysId}")
    public Map<String, Object> getProblem(@PathVariable("sysId") String sysId) {
        return client.getRecord("problem", sysId);
    }

    @PatchMapping("/{sysId}")
    public Map<String, Object> updateProblem(@PathVariable("sysId") String sysId, @RequestBody Map<String, Object> payload) {
        return client.updateRecord("problem", sysId, payload);
    }
}
