package com.northstar.integration.controller;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.northstar.integration.client.ServiceNowApiClient;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@ExtendWith(MockitoExtension.class)
class UserProxyControllerTest {
    @Mock ServiceNowApiClient client;

    @Test
    void syncUser_existingRecordLookupFailureStopsBeforeAnyCreate() {
        when(client.queryRecordsStrict("sys_user", "email=alex@example.test", 2))
                .thenThrow(new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "lookup unavailable"));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () ->
                new UserProxyController(client).syncUser(Map.of(
                        "username", "alex", "email", "alex@example.test", "fullName", "Alex Rivera")));

        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, ex.getStatusCode());
        verify(client, never()).createRecord(eq("sys_user"), anyMap());
    }

    @Test
    void syncUser_duplicateIdentifiersResolveToOneExistingUserWithoutCreating() {
        Map<String, Object> existing = Map.of("sys_id", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                "user_name", "alex", "email", "alex@example.test");
        when(client.queryRecordsStrict("sys_user", "email=alex@example.test", 2)).thenReturn(List.of(existing));
        when(client.queryRecordsStrict("sys_user", "user_name=alex", 2)).thenReturn(List.of(existing));
        when(client.queryRecordsStrict("sys_user_grmember",
                "user=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa^group=eadf26862f3817107528118a6fa4e3b5", 1))
                .thenReturn(List.of(Map.of("sys_id", "membership-1")));

        Map<String, Object> result = new UserProxyController(client).syncUser(Map.of(
                "username", "alex", "email", "alex@example.test", "fullName", "Alex Rivera", "orgGroup", "GENERAL"));

        assertEquals("SYNCED", result.get("status"));
        assertEquals("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", result.get("userSysId"));
        verify(client, never()).createRecord(eq("sys_user"), anyMap());
    }
}
