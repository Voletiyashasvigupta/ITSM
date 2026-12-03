package com.northstar.catalog.controller;

import static org.hamcrest.Matchers.hasItem;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.northstar.catalog.integration.ServiceNowCatalogClient;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Bean;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(CatalogController.class)
class CatalogControllerWebTest {

    @TestConfiguration
    static class JacksonTestConfig {
        @Bean
        ObjectMapper legacyJacksonObjectMapper() {
            return new ObjectMapper();
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private StringRedisTemplate redis;

    @MockitoBean
    private ServiceNowCatalogClient serviceNow;

    @Test
    void listCategories_default_returnsExpectedCategories() throws Exception {
        mockMvc.perform(get("/api/catalog/categories"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(4))
                .andExpect(jsonPath("$[*].id", hasItem("procurement")));
    }

    @Test
    void listItems_liveServiceNowReturnsItems_ensuresAssetPurchaseIncluded() throws Exception {
        @SuppressWarnings("unchecked")
        ValueOperations<String, String> valueOps = org.mockito.Mockito.mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(valueOps);
        when(valueOps.get(any())).thenReturn(null);
        when(serviceNow.list(20)).thenReturn(List.of(
                Map.of("sys_id", "vpn-1", "name", "VPN & Remote Access", "category", "Access")));

        mockMvc.perform(get("/api/catalog/items").param("limit", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stale").value(false))
                .andExpect(jsonPath("$.items[*].name", hasItem("Asset purchase")))
                .andExpect(jsonPath("$.items[*].name", hasItem("VPN & Remote Access")));
    }

    @Test
    void listItems_serviceNowUnavailableNoCache_returnsFallbackCatalog() throws Exception {
        when(redis.opsForValue()).thenThrow(new RuntimeException("Redis down"));
        when(serviceNow.list(eq(50))).thenThrow(new RuntimeException("ServiceNow offline"));

        mockMvc.perform(get("/api/catalog"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stale").value(true))
                .andExpect(jsonPath("$.items[*].name", hasItem("Asset purchase")))
                .andExpect(jsonPath("$.items[*].name", hasItem("Request a device")));
    }

    @Test
    void getFormDefinition_accessAndPeopleAndDynamicVariables_returnsExpectedFields() throws Exception {
        mockMvc.perform(get("/api/catalog/items/access-and-accounts/form-definition"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itemId").value("access-and-accounts"))
                .andExpect(jsonPath("$.fields[*].name", hasItem("accessType")));

        mockMvc.perform(get("/api/catalog/items/people-support/form-definition"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itemId").value("people-support"));

        when(serviceNow.getItemDetails("sn-custom-1")).thenReturn(Map.of(
                "name", "Cloud Storage Quota",
                "short_description", "Request S3 bucket increase",
                "variables", List.of(
                        Map.of("name", "bucket_name", "label", "Bucket Name", "friendly_type", "text", "mandatory", true),
                        Map.of("name", "gb_size", "question_text", "Size GB", "friendly_type", "integer", "mandatory", "true")
                )));

        mockMvc.perform(get("/api/catalog/items/sn-custom-1/form-definition"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Cloud Storage Quota"))
                .andExpect(jsonPath("$.fields[*].name", hasItem("bucket_name")))
                .andExpect(jsonPath("$.fields[*].name", hasItem("neededBy")))
                .andExpect(jsonPath("$.fields[*].name", hasItem("reason")));
    }
}
