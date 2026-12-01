package com.northstar.request.integration;

import java.time.Duration;
import java.net.http.HttpClient;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Client component for dispatching service catalog request creations to the ServiceNow integration boundary.
 *
 * <p><b>Purpose:</b> Communicates with {@code servicenow-integration} to synchronize service requests
 * directly with the external ServiceNow Cloud instance (creating a {@code sc_req_item} ticket).
 */
@Component
public class ServiceNowRequestClient {
    private static final Logger log = LoggerFactory.getLogger(ServiceNowRequestClient.class);
    private final RestClient restClient;

    public ServiceNowRequestClient(@Value("${SERVICENOW_INTEGRATION_URL:http://localhost:8089/integration}") String baseUrl) {
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
        factory.setReadTimeout(Duration.ofSeconds(15));
        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(factory)
                .build();
    }

    /**
     * Submits a request payload to ServiceNow.
     *
     * @param payload Map containing request fields (short_description, description, special_instructions).
     * @return Map containing ServiceNow ticket attributes (number, sys_id), or {@code null} if integration fails.
     */
    public Map<String, Object> createRequest(Map<String, Object> payload) {
        try {
            Map<String, Object> response = restClient.post()
                    .uri("/requests")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
            if (response == null || response.isEmpty()) {
                throw new IllegalStateException("ServiceNow returned an empty request response");
            }
            return response;
        } catch (Exception ex) {
            log.warn("ServiceNow request creation skipped or failed (falling back to local): {}", ex.getMessage());
            throw new IllegalStateException("ServiceNow request creation failed", ex);
        }
    }

    /**
     * Retrieves an existing request record from ServiceNow by sys_id.
     */
    public Map<String, Object> getRequest(String sysId) {
        try {
            Map<String, Object> response = restClient.get()
                    .uri("/requests/" + sysId)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
            if (response == null || response.isEmpty()) throw new IllegalStateException("ServiceNow returned an empty request lookup response");
            return response;
        } catch (Exception ex) {
            log.warn("ServiceNow request lookup failed for {}: {}", sysId, ex.getMessage());
            throw new IllegalStateException("ServiceNow request lookup failed", ex);
        }
    }

    /**
     * Updates an existing request in ServiceNow.
     *
     * @param sysId ServiceNow record sys_id.
     * @param payload Map of updated attributes (e.g. approval, state, work_notes).
     * @return Map of updated fields or null if failed.
     */
    public Map<String, Object> updateRequest(String sysId, Map<String, Object> payload) {
        try {
            Map<String, Object> response = restClient.patch()
                    .uri("/requests/" + sysId)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
            if (response == null || response.isEmpty()) throw new IllegalStateException("ServiceNow returned an empty request update response");
            return response;
        } catch (Exception ex) {
            log.warn("ServiceNow request update failed for {}: {}", sysId, ex.getMessage());
            throw new IllegalStateException("ServiceNow request update failed", ex);
        }
    }

    /**
     * Records a manager approval or rejection decision against ServiceNow's sysapproval_approver
     * and synchronizes the parent sc_req_item / sc_request.
     */
    public Map<String, Object> decideApproval(String sysId, boolean approve, String comment) {
        try {
            Map<String, Object> body = Map.of(
                    "approve", approve,
                    "comment", comment == null ? "" : comment
            );
            return restClient.post()
                    .uri("/requests/" + sysId + "/approval-decision")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
        } catch (Exception ex) {
            log.warn("ServiceNow approval-decision sync failed for {}: {}", sysId, ex.getMessage());
            return null;
        }
    }
}
