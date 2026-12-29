package com.itsm.changemanagement.integration;

import java.time.Duration;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Client component for dispatching change requests to the ServiceNow integration boundary.
 *
 * <p>Propagates the authenticated user's Bearer JWT from {@link SecurityContextHolder}.
 */
@Component
public class ServiceNowChangeClient {
    private static final Logger log = LoggerFactory.getLogger(ServiceNowChangeClient.class);
    private final RestClient restClient;

    public ServiceNowChangeClient(@Value("${SERVICENOW_INTEGRATION_URL:http://servicenow-integration:8089/integration}") String baseUrl) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(15));
        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(factory)
                .build();
    }

    /**
     * Submits a change request payload to ServiceNow with the caller's Bearer JWT.
     */
    public Map<String, Object> createChange(Map<String, Object> payload) {
        return restClient.post()
                .uri("/changes")
                .headers(this::addBearer)
                .contentType(MediaType.APPLICATION_JSON)
                .body(payload)
                .retrieve()
                .body(new ParameterizedTypeReference<Map<String, Object>>() {});
    }

    /** Reads a remote mapping through the caller-ACL-scoped integration proxy. */
    public Map<String, Object> getChange(String sysId) {
        return restClient.get()
                .uri("/changes/{sysId}", sysId)
                .headers(this::addBearer)
                .retrieve()
                .body(new ParameterizedTypeReference<Map<String, Object>>() {});
    }

    /** Reconciles one existing Change through the caller-scoped Scripted REST API. */
    public Map<String, Object> updateChange(String sysId, Map<String, Object> payload) {
        return restClient.patch()
                .uri("/changes/{sysId}", sysId)
                .headers(this::addBearer)
                .contentType(MediaType.APPLICATION_JSON)
                .body(payload)
                .retrieve()
                .body(new ParameterizedTypeReference<Map<String, Object>>() {});
    }

    private void addBearer(org.springframework.http.HttpHeaders headers) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth instanceof JwtAuthenticationToken jwt && jwt.getToken() != null) {
            headers.setBearerAuth(jwt.getToken().getTokenValue());
        }
    }
}
