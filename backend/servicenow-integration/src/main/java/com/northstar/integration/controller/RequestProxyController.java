package com.northstar.integration.controller;

import com.northstar.integration.client.ServiceNowApiClient;
import com.northstar.integration.security.JwtIdentityHelper;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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

/**
 * REST controller for proxying service catalog request creations and lookups to ServiceNow
 * with JWT-verified user ownership and ACL enforcement.
 */
@RestController
@RequestMapping("/integration/requests")
public class RequestProxyController {
    private final ServiceNowApiClient client;

    public RequestProxyController(ServiceNowApiClient client) {
        this.client = client;
    }

    /**
     * Lists service catalog requested items scoped by the authenticated user's ServiceNow ACLs.
     */
    @SuppressWarnings("unchecked")
    @GetMapping
    public List<Map<String, Object>> listRequests(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(value = "limit", defaultValue = "50") int limit) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        Object res = client.invokeUnifiedItsmGet("/requests?limit=" + limit, verified.getTokenValue());
        return res instanceof List<?> list ? (List<Map<String, Object>>) list : Collections.emptyList();
    }

    /**
     * Submits a service catalog request in ServiceNow under the authenticated user's identity
     * so {@code requested_for}, {@code opened_by}, and {@code sys_created_by} reflect the true requester.
     */
    @PostMapping
    public Map<String, Object> createRequest(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody Map<String, Object> payload) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        Map<String, Object> sanitized = new HashMap<>(payload);
        // Only Manager/Admin or internal service retries can submit on behalf of another user.
        if (!JwtIdentityHelper.isManagerOrAdmin(verified) && !JwtIdentityHelper.isInternalService(verified)) {
            sanitized.remove("requested_for");
            sanitized.remove("opened_by");
        }
        return client.invokeUnifiedItsmWrite("POST", "/requests", sanitized, verified.getTokenValue());
    }

    /**
     * Retrieves a service catalog request or RITM by sys_id under the caller's ACL context.
     */
    @SuppressWarnings("unchecked")
    @GetMapping("/{sysId}")
    public Map<String, Object> getRequest(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable("sysId") String sysId) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        Object res = client.invokeUnifiedItsmGet("/requests/" + sysId, verified.getTokenValue());
        return res instanceof Map<?, ?> map ? (Map<String, Object>) map : Collections.emptyMap();
    }

    /**
     * Updates a service catalog requested item in ServiceNow under the caller's ACL context.
     */
    @PatchMapping("/{sysId}")
    public Map<String, Object> updateRequest(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable("sysId") String sysId,
            @RequestBody Map<String, Object> payload) {
        Jwt verified = JwtIdentityHelper.requireJwt(jwt);
        return client.invokeUnifiedItsmWrite("PATCH", "/requests/" + sysId, payload, verified.getTokenValue());
    }
}
