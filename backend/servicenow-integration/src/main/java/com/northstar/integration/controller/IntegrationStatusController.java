package com.northstar.integration.controller;

import com.northstar.integration.client.ServiceNowApiClient;
import com.northstar.integration.config.ServiceNowProperties;
import java.time.Instant;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST controller for health and readiness status of the ServiceNow integration boundary.
 *
 * <p><b>Purpose:</b> Reports whether external ServiceNow credentials and configuration settings
 * are populated without performing a live external ping or disclosing secrets.
 *
 * <p><b>Downstream / Workflow:</b> Queried by the API Gateway (under {@code /api/integration/status})
 * and administrative dashboards to monitor integration readiness.
 */
@RestController
@RequestMapping("/integration")
public class IntegrationStatusController {
    private final ServiceNowProperties properties;
    private final ServiceNowApiClient client;

    /**
     * Constructs the IntegrationStatusController.
     */
    public IntegrationStatusController(ServiceNowProperties properties, ServiceNowApiClient client) {
        this.properties = properties;
        this.client = client;
    }

    /**
     * Retrieves the current configuration status of the ServiceNow provider.
     */
    @GetMapping("/status")
    public IntegrationStatus status() {
        return new IntegrationStatus("servicenow", properties.credentialsConfigured(), Instant.now());
    }

    /**
     * Aggregates live KPI statistics from ServiceNow scoped to the caller's JWT and ACL visibility.
     */
    @SuppressWarnings("unchecked")
    @GetMapping("/dashboard/stats")
    public Map<String, Object> dashboardStats(
            @org.springframework.security.core.annotation.AuthenticationPrincipal org.springframework.security.oauth2.jwt.Jwt jwt) {
        com.northstar.integration.security.JwtIdentityHelper.requireJwt(jwt);
        Object res = client.invokeUnifiedItsmGet("/stats", jwt.getTokenValue());
        return res instanceof Map<?, ?> map ? (Map<String, Object>) map : client.getLiveDashboardStats();
    }

    /**
     * Retrieves the single documented, configurable status and field mapping specification.
     *
     * <p><b>Purpose:</b> Exposes portal-to-ServiceNow mappings for requests, RITMs, incidents, and approvals.
     *
     * @return Map containing full mapping specification.
     */
    @GetMapping("/mapping")
    public java.util.Map<String, Object> mapping() {
        return com.northstar.integration.mapping.ServiceNowStatusMapping.exportFullMappingSpecification();
    }

    /**
     * Response record encapsulating the integration configuration health check.
     *
     * <p><b>Purpose:</b> DTO returned to status clients.
     *
     * <p><b>Downstream / Workflow:</b> Serialized as JSON in the HTTP response.
     *
     * @param provider Name of the integration provider ("servicenow").
     * @param configured {@code true} if all credentials are present.
     * @param checkedAt Timestamp when the check was performed.
     */
    public record IntegrationStatus(String provider, boolean configured, Instant checkedAt) {}
}
