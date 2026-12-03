package com.northstar.integration.client;

import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

import com.northstar.integration.config.ServiceNowProperties;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.cloud.client.circuitbreaker.CircuitBreaker;
import org.springframework.cloud.client.circuitbreaker.CircuitBreakerFactory;
import org.springframework.cloud.client.circuitbreaker.ConfigBuilder;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

class ServiceNowApiClientTest {

    private static final ServiceNowProperties CONFIGURED_PROPS = new ServiceNowProperties(
            "https://dev426011.service-now.com", "cid", "csec",
            "https://dev426011.service-now.com/oauth_token.do", "admin", "secret");

    private static CircuitBreakerFactory<?, ?> passthroughCircuitBreakers() {
        return new CircuitBreakerFactory<Object, ConfigBuilder<Object>>() {
            @Override
            public CircuitBreaker create(String id) {
                return new CircuitBreaker() {
                    @Override
                    public <T> T run(Supplier<T> toRun, Function<Throwable, T> fallback) {
                        try {
                            return toRun.get();
                        } catch (Throwable ex) {
                            return fallback.apply(ex);
                        }
                    }
                };
            }

            @Override
            protected ConfigBuilder<Object> configBuilder(String id) {
                return null;
            }

            @Override
            public void configureDefault(Function<String, Object> defaultConfiguration) {}
        };
    }

    @Test
    void readCatalog_unconfiguredProperties_throwsServiceUnavailable() {
        ServiceNowProperties blankProps = new ServiceNowProperties("", "", "", "", "", "");
        ServiceNowApiClient client = new ServiceNowApiClient(RestClient.builder(), blankProps, passthroughCircuitBreakers());

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () -> client.readCatalog(10));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, ex.getStatusCode());
    }

    @Test
    void readCatalog_transient5xxThenSuccess_retriesAndReturnsCatalogItems() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

        server.expect(requestTo(startsWith("https://dev426011.service-now.com/api/now/table/sc_cat_item")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withServerError());
        server.expect(requestTo(startsWith("https://dev426011.service-now.com/api/now/table/sc_cat_item")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"result\":[{\"sys_id\":\"item-1\",\"name\":\"Standard Laptop\"}]}", MediaType.APPLICATION_JSON));

        ServiceNowApiClient client = new ServiceNowApiClient(builder, CONFIGURED_PROPS, passthroughCircuitBreakers());
        List<Map<String, Object>> items = client.readCatalog(10);

        assertEquals(1, items.size());
        assertEquals("Standard Laptop", items.get(0).get("name"));
        server.verify();
    }

    @Test
    void createIncident_existingCorrelationId_returnsExistingWithoutDuplicatePost() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

        server.expect(requestTo(startsWith("https://dev426011.service-now.com/api/now/table/incident")))
                .andExpect(method(HttpMethod.GET))
                .andExpect(queryParam("sysparm_limit", "1"))
                .andRespond(withSuccess("{\"result\":[{\"sys_id\":\"inc-sys-42\",\"number\":\"INC0010042\"}]}", MediaType.APPLICATION_JSON));

        ServiceNowApiClient client = new ServiceNowApiClient(builder, CONFIGURED_PROPS, passthroughCircuitBreakers());
        Map<String, Object> result = client.createIncident(Map.of(
                "correlation_id", "corr-42",
                "short_description", "Duplicate outage"));

        assertEquals("INC0010042", result.get("number"));
        server.verify();
    }

    @Test
    void createChange_uppercaseType_normalizesLowercaseAndSetsActiveTrue() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

        server.expect(requestTo("https://dev426011.service-now.com/api/now/table/change_request"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.type").value("normal"))
                .andExpect(jsonPath("$.active").value(true))
                .andRespond(withSuccess("{\"result\":{\"sys_id\":\"chg-99\",\"number\":\"CHG0040099\"}}", MediaType.APPLICATION_JSON));

        ServiceNowApiClient client = new ServiceNowApiClient(builder, CONFIGURED_PROPS, passthroughCircuitBreakers());
        Map<String, Object> created = client.createChange(Map.of(
                "short_description", "Patch DB",
                "type", "NORMAL"));

        assertEquals("CHG0040099", created.get("number"));
        server.verify();
    }

    @Test
    void createChange_standardType_setsStandardModelAndPreApprovedStatus() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

        server.expect(requestTo("https://dev426011.service-now.com/api/now/table/change_request"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.type").value("standard"))
                .andExpect(jsonPath("$.chg_model").value("e55d0bfec343101035ae3f52c1d3ae49"))
                .andExpect(jsonPath("$.approval").value("approved"))
                .andExpect(jsonPath("$.u_cab_status").value("Approved"))
                .andRespond(withSuccess("{\"result\":{\"sys_id\":\"chg-std-1\",\"number\":\"CHG0040100\"}}", MediaType.APPLICATION_JSON));

        ServiceNowApiClient client = new ServiceNowApiClient(builder, CONFIGURED_PROPS, passthroughCircuitBreakers());
        Map<String, Object> created = client.createChange(Map.of(
                "short_description", "Add network switch",
                "type", "Standard"));

        assertEquals("CHG0040100", created.get("number"));
        server.verify();
    }

    @Test
    void resolveUserSysId_blankIdentifier_throwsBadRequest() {
        ServiceNowApiClient client = new ServiceNowApiClient(RestClient.builder(), CONFIGURED_PROPS, passthroughCircuitBreakers());
        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () -> client.resolveUserSysId("  "));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatusCode());
    }
}
