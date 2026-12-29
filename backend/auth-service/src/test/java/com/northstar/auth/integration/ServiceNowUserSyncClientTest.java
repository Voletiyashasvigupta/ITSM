package com.northstar.auth.integration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class ServiceNowUserSyncClientTest {
    @Test
    void syncUser_retriesTransient503AndReturnsSuccessfulMapping() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://integration.test/integration");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        for (int attempt = 0; attempt < 2; attempt++) {
            server.expect(requestTo("http://integration.test/integration/users"))
                    .andExpect(method(HttpMethod.POST)).andRespond(withServerError());
        }
        server.expect(requestTo("http://integration.test/integration/users"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"status\":\"SYNCED\",\"userSysId\":\"verified-id\"}", MediaType.APPLICATION_JSON));

        var response = new ServiceNowUserSyncClient(builder.build())
                .syncUser("alex", "Alex Rivera", "alex@example.test", "EMP-1", "EMPLOYEE", "GENERAL", null);

        assertEquals("SYNCED", response.get("status"));
        assertEquals("verified-id", response.get("userSysId"));
        server.verify();
    }

    @Test
    void syncUser_doesNotRetryClientError() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://integration.test/integration");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo("http://integration.test/integration/users"))
                .andExpect(method(HttpMethod.POST)).andRespond(withStatus(HttpStatus.BAD_REQUEST));

        var response = new ServiceNowUserSyncClient(builder.build())
                .syncUser("alex", "Alex Rivera", "alex@example.test", "EMP-1", "EMPLOYEE", "GENERAL", null);

        assertEquals("FAILED", response.get("status"));
        server.verify();
    }
}
