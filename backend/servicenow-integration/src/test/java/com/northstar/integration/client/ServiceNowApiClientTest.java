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
            "https://dev426011.service-now.com/oauth_token.do", "admin", "secret",
            "/api/test/northstar_itsm", "/api/test/northstar_problem");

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
    void scriptedApiCall_withoutVerifiedPdiBasePathFailsClosedWithoutSendingRequest() {
        ServiceNowProperties noPaths = new ServiceNowProperties(
                "https://dev426011.service-now.com", "cid", "csec",
                "https://dev426011.service-now.com/oauth_token.do", "admin", "secret");
        ServiceNowApiClient unconfigured = new ServiceNowApiClient(
                RestClient.builder(), noPaths, passthroughCircuitBreakers());

        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> unconfigured.invokeUnifiedItsmGet("/incidents", "caller-jwt"));

        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, error.getStatusCode());
    }

    @Test
    void scriptedApiCall_placeholderBasePathFailsClosedWithoutSendingRequest() {
        ServiceNowProperties placeholder = new ServiceNowProperties(
                "https://dev426011.service-now.com", "cid", "csec",
                "https://dev426011.service-now.com/oauth_token.do", "admin", "secret",
                "/api/<confirmed_itsm_api_path>", "/api/<confirmed_problem_api_path>");
        ServiceNowApiClient client = new ServiceNowApiClient(
                RestClient.builder(), placeholder, passthroughCircuitBreakers());

        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> client.invokeUnifiedItsmGet("/incidents", "caller-jwt"));

        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, error.getStatusCode());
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
                .andExpect(queryParam("sysparm_limit", "2"))
                .andRespond(withSuccess("{\"result\":[{\"sys_id\":\"inc-sys-42\",\"number\":\"INC0010042\"}]}", MediaType.APPLICATION_JSON));

        ServiceNowApiClient client = new ServiceNowApiClient(builder, CONFIGURED_PROPS, passthroughCircuitBreakers());
        Map<String, Object> result = client.createIncident(Map.of(
                "correlation_id", "corr-42",
                "short_description", "Duplicate outage"));

        assertEquals("INC0010042", result.get("number"));
        server.verify();
    }

    @Test
    void createIncidentInUnifiedItsm_existingCorrelationIdReadsBackAsCallerWithoutPosting() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(startsWith("https://dev426011.service-now.com/api/now/table/incident")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"result\":[{\"sys_id\":\"inc-sys-42\",\"correlation_id\":\"corr-42\"}]}",
                        MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://dev426011.service-now.com/api/test/northstar_itsm/incidents/inc-sys-42"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("X-Northstar-JWT", "caller-jwt"))
                .andRespond(withSuccess("{\"result\":{\"sys_id\":\"inc-sys-42\",\"number\":\"INC0010042\",\"correlation_id\":\"corr-42\"}}",
                        MediaType.APPLICATION_JSON));

        ServiceNowApiClient client = new ServiceNowApiClient(builder, CONFIGURED_PROPS, passthroughCircuitBreakers());
        Map<String, Object> result = client.createIncidentInUnifiedItsm(Map.of(
                "correlation_id", "corr-42", "short_description", "Duplicate outage"), "caller-jwt");

        assertEquals("INC0010042", result.get("number"));
        server.verify();
    }

    @Test
    void createChange_uppercaseType_normalizesLowercaseAndSetsActiveTrue() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

        expectNoDuplicateThenScriptedChange(server, "Patch DB", "normal", "CHG0040099", "chg-99", false);

        ServiceNowApiClient client = new ServiceNowApiClient(builder, CONFIGURED_PROPS, passthroughCircuitBreakers());
        Map<String, Object> created = client.createChange(Map.of(
                "correlation_id", "northstar-change-99",
                "short_description", "Patch DB",
                "description", "Routine patch",
                "type", "NORMAL"), "caller-jwt");

        assertEquals("CHG0040099", created.get("number"));
        server.verify();
    }

    @Test
    void createProblem_requiresCallerAuthorizedReadBackAfterScriptedWrite() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(startsWith("https://dev426011.service-now.com/api/now/table/problem")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"result\":[]}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(startsWith("https://dev426011.service-now.com/api/now/table/problem")))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"result\":[]}", MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://dev426011.service-now.com/api/test/northstar_itsm/problems"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Northstar-JWT", "caller-jwt"))
                .andExpect(jsonPath("$.correlation_id").value("northstar-problem-42"))
                .andRespond(withSuccess("{\"result\":{\"sys_id\":\"prb-42\",\"number\":\"PRB0042\"}}",
                        MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://dev426011.service-now.com/api/test/northstar_itsm/problems/prb-42"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("X-Northstar-JWT", "caller-jwt"))
                .andRespond(withSuccess("{\"result\":{\"sys_id\":\"prb-42\",\"number\":\"PRB0042\","
                        + "\"correlation_id\":\"northstar-problem-42\",\"state\":\"101\"}}",
                        MediaType.APPLICATION_JSON));

        ServiceNowApiClient client = new ServiceNowApiClient(builder, CONFIGURED_PROPS, passthroughCircuitBreakers());
        Map<String, Object> result = client.createProblem(Map.of(
                "correlation_id", "northstar-problem-42",
                "short_description", "Database latency",
                "description", "Test fixture",
                "state", "101"), "caller-jwt");

        assertEquals("PRB0042", result.get("number"));
        server.verify();
    }

    @Test
    void createChange_standardType_setsStandardModelAndPreApprovedStatus() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

        expectNoDuplicateThenScriptedChange(server, "Add network switch", "standard", "CHG0040100", "chg-std-1", true);

        ServiceNowApiClient client = new ServiceNowApiClient(builder, CONFIGURED_PROPS, passthroughCircuitBreakers());
        Map<String, Object> created = client.createChange(Map.of(
                "correlation_id", "northstar-change-100",
                "short_description", "Add network switch",
                "description", "Switch rollout",
                "type", "Standard"), "caller-jwt");

        assertEquals("CHG0040100", created.get("number"));
        server.verify();
    }

    private static void expectNoDuplicateThenScriptedChange(MockRestServiceServer server,
            String title, String type, String number, String sysId, boolean standard) {
        String correlation = standard ? "northstar-change-100" : "northstar-change-99";
        server.expect(requestTo(startsWith("https://dev426011.service-now.com/api/now/table/change_request")))
                .andExpect(method(HttpMethod.GET)).andRespond(withSuccess("{\"result\":[]}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(startsWith("https://dev426011.service-now.com/api/now/table/change_request")))
                .andExpect(method(HttpMethod.GET)).andRespond(withSuccess("{\"result\":[]}", MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://dev426011.service-now.com/api/test/northstar_itsm/changes"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Northstar-JWT", "caller-jwt"))
                .andExpect(jsonPath("$.correlation_id").value(correlation))
                .andExpect(jsonPath("$.short_description").value(title))
                .andExpect(jsonPath("$.type").value(type))
                .andExpect(jsonPath("$.active").value(true))
                .andRespond(withSuccess("{\"result\":{\"sys_id\":\"" + sysId + "\",\"number\":\"" + number + "\"}}", MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://dev426011.service-now.com/api/test/northstar_itsm/changes/" + sysId))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("X-Northstar-JWT", "caller-jwt"))
                .andRespond(withSuccess("{\"result\":{\"sys_id\":\"" + sysId + "\",\"number\":\"" + number
                        + "\",\"correlation_id\":\"" + correlation + "\"}}", MediaType.APPLICATION_JSON));
    }

    @Test
    void resolveUserSysId_blankIdentifier_throwsBadRequest() {
        ServiceNowApiClient client = new ServiceNowApiClient(RestClient.builder(), CONFIGURED_PROPS, passthroughCircuitBreakers());
        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () -> client.resolveUserSysId("  "));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatusCode());
    }
}
