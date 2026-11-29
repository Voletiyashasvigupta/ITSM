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
 * REST controller for proxying change requests to external ServiceNow.
 *
 * <p><b>Downstream / Workflow:</b> Called on {@code POST /integration/changes} and {@code GET /integration/changes}.
 * Returns created ServiceNow CHG ticket metadata (including number and sys_id).
 */
@RestController
@RequestMapping("/integration/changes")
public class ChangeProxyController {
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

    @PostMapping
    public Map<String, Object> createChange(@RequestBody Map<String, Object> payload) {
        return client.createChange(payload);
    }

    @GetMapping("/{sysId}")
    public Map<String, Object> getChange(@PathVariable("sysId") String sysId) {
        return client.getRecord("change_request", sysId);
    }

    @PatchMapping("/{sysId}")
    public Map<String, Object> updateChange(@PathVariable("sysId") String sysId, @RequestBody Map<String, Object> payload) {
        return client.updateRecord("change_request", sysId, payload);
    }
}
