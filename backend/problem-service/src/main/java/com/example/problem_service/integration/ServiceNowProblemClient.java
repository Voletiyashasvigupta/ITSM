package com.example.problem_service.integration;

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
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Client component for dispatching problem records to the ServiceNow integration boundary.
 *
 * <p>Propagates the authenticated user's Bearer JWT stored in {@link SecurityContextHolder}.
 */
@Component
public class ServiceNowProblemClient {
    private static final Logger log = LoggerFactory.getLogger(ServiceNowProblemClient.class);
    private final RestClient restClient;

    public ServiceNowProblemClient(@Value("${SERVICENOW_INTEGRATION_URL:http://servicenow-integration:8089/integration}") String baseUrl) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(15));
        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(factory)
                .build();
    }

    /**
     * Submits a problem payload to ServiceNow with the caller's Bearer JWT.
     */
    public Map<String, Object> createProblem(Map<String, Object> payload) {
        try {
            var spec = restClient.post()
                    .uri("/problems")
                    .contentType(MediaType.APPLICATION_JSON);
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.getCredentials() instanceof String token && !token.isBlank()) {
                spec = spec.header("Authorization", "Bearer " + token);
            }
            return spec.body(payload)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
        } catch (Exception ex) {
            log.warn("ServiceNow problem creation skipped or failed (falling back to local): {}", ex.getMessage());
            return null;
        }
    }
}
