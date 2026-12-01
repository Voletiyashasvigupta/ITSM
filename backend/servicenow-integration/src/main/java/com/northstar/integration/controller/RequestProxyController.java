package com.northstar.integration.controller;

import com.northstar.integration.client.ServiceNowApiClient;
import java.util.List;
import java.util.Map;
import java.util.HashMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST controller for proxying service catalog request creations and lookups to external ServiceNow.
 *
 * <p><b>Downstream / Workflow:</b> Called on {@code POST /integration/requests}. Returns created ServiceNow
 * REQ and RITM ticket metadata (including number and sys_id).
 */
@RestController
@RequestMapping("/integration/requests")
public class RequestProxyController {
    private final ServiceNowApiClient client;

    public RequestProxyController(ServiceNowApiClient client) {
        this.client = client;
    }

    /**
     * Lists live service catalog requested items directly from ServiceNow Table API.
     */
    @GetMapping
    public List<Map<String, Object>> listRequests(@RequestParam(value = "limit", defaultValue = "50") int limit) {
        return client.queryRecords("sc_req_item", "ORDERBYDESCsys_created_on", limit);
    }

    @PostMapping
    public Map<String, Object> createRequest(@RequestBody Map<String, Object> payload) {
        return client.createRequest(payload);
    }

    @GetMapping("/{sysId}")
    public Map<String, Object> getRequest(@PathVariable("sysId") String sysId) {
        Map<String, Object> record = null;
        try {
            record = client.getRecord("sc_req_item", sysId);
        } catch (Exception ex) {
            record = client.getRecord("sc_request", sysId);
        }
        if (record != null) {
            // If this is an sc_req_item, verify if its parent sc_request was approved
            Object reqRef = record.get("request");
            String parentReqSysId = null;
            if (reqRef instanceof Map<?, ?> m && m.get("value") != null) {
                parentReqSysId = String.valueOf(m.get("value"));
            } else if (reqRef instanceof String s && !s.isBlank()) {
                parentReqSysId = s;
            }
            if (parentReqSysId != null && !"approved".equalsIgnoreCase(String.valueOf(record.get("approval")))) {
                try {
                    Map<String, Object> parentReq = client.getRecord("sc_request", parentReqSysId);
                    if (parentReq != null && "approved".equalsIgnoreCase(String.valueOf(parentReq.get("approval")))) {
                        record.put("approval", "approved");
                    }
                } catch (Exception ignored) {}
            }

            // Close the catalog item automatically only after its actual fulfillment work is done.
            // A zero-task result is not treated as completion, so an empty flow cannot close a RITM.
            String itemState = referenceValue(record.get("state"));
            String itemSysId = record.get("sys_id") != null ? String.valueOf(record.get("sys_id")) : sysId;
            if (!"3".equals(itemState) && !"closed_complete".equalsIgnoreCase(itemState)) {
                try {
                    List<Map<String, Object>> tasks = client.queryRecords("sc_task", "request_item=" + itemSysId, 100);
                    if (!tasks.isEmpty() && tasks.stream().allMatch(RequestProxyController::isClosedComplete)) {
                        Map<String, Object> closeUpdate = new HashMap<>();
                        closeUpdate.put("state", "3");
                        closeUpdate.put("work_notes", "All fulfillment tasks are Closed Complete; the catalog request was closed automatically.");
                        Map<String, Object> updated = client.updateRecord("sc_req_item", itemSysId, closeUpdate);
                        if (updated != null) {
                            record.putAll(updated);
                            record.put("state", "3");
                            record.put("stage", "complete");
                            record.put("fulfillment_tasks_complete", true);
                        }
                    }
                } catch (Exception ignored) {
                    // Leave the RITM unchanged if ServiceNow task lookup/update is temporarily unavailable.
                }
            }
        }
        return record;
    }

    @PatchMapping("/{sysId}")
    public Map<String, Object> updateRequest(@PathVariable("sysId") String sysId, @RequestBody Map<String, Object> payload) {
        return client.updateRecord("sc_req_item", sysId, payload);
    }

    @PostMapping("/{sysId}/approval-decision")
    public Map<String, Object> decideApproval(@PathVariable("sysId") String sysId, @RequestBody Map<String, Object> payload) {
        boolean approve = Boolean.parseBoolean(String.valueOf(payload.getOrDefault("approve", false)));
        String comment = payload.get("comment") != null ? String.valueOf(payload.get("comment")) : null;
        return client.decideApproval(sysId, approve, comment);
    }

    private static boolean isClosedComplete(Map<String, Object> task) {
        String state = referenceValue(task.get("state")).replace(' ', '_');
        return "3".equals(state) || "closed_complete".equalsIgnoreCase(state);
    }

    private static String referenceValue(Object value) {
        if (value instanceof Map<?, ?> map) {
            Object raw = map.get("value") != null ? map.get("value") : map.get("display_value");
            return raw == null ? "" : String.valueOf(raw).trim();
        }
        return value == null ? "" : String.valueOf(value).trim();
    }
}
