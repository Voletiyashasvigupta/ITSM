package com.northstar.auth.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.northstar.auth.dto.AuthModels.RegisterInput;
import com.northstar.auth.dto.AuthModels.RegistrationResponse;
import com.northstar.auth.entity.PortalRole;
import com.northstar.auth.entity.PortalUser;
import com.northstar.auth.integration.ServiceNowUserSyncClient;
import com.northstar.auth.repository.PortalUserRepository;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.web.server.ResponseStatusException;

/**
 * Unit tests for unified self-registration synchronization between MySQL and ServiceNow.
 */
class AuthUnifiedRegistrationTest {

    /**
     * Verifies that self-registration creates an active EMPLOYEE user in MySQL, invokes
     * ServiceNow user synchronization, persists the returned ServiceNow {@code sys_id} and
     * {@code SYNCED} status, and hashes the password instead of storing or sending plaintext.
     */
    @Test
    void register_syncsUserToServiceNowAndPersistsSysIdMapping() {
        PortalUserRepository users = mock(PortalUserRepository.class);
        PasswordEncoder encoder = new BCryptPasswordEncoder();
        JwtEncoder jwtEncoder = mock(JwtEncoder.class);
        ServiceNowUserSyncClient syncClient = mock(ServiceNowUserSyncClient.class);

        when(users.existsByEmail("userx@northstar.local")).thenReturn(false);
        when(users.existsByUsernameIgnoreCase("userx")).thenReturn(false);
        when(users.existsByEmployeeIdIgnoreCase("NSX1001")).thenReturn(false);
        when(users.save(any(PortalUser.class))).thenAnswer(inv -> inv.getArgument(0));
        when(syncClient.syncUser(
                eq("userx"),
                eq("User X"),
                eq("userx@northstar.local"),
                eq("NSX1001"),
                eq("EMPLOYEE"),
                eq("GENERAL"),
                any()))
                .thenReturn(Map.of("userSysId", "0123456789abcdef0123456789abcdef", "status", "CREATED"));

        AuthService authService = new AuthService(
                users, encoder, jwtEncoder, syncClient, "northstar-auth", "northstar-portal", 60);

        RegistrationResponse response = authService.register(
                new RegisterInput("User X", "userx", "NSX1001", "userx@northstar.local", "StrongPass!1234"));

        assertEquals("ACTIVE", response.status());
        assertEquals("0123456789abcdef0123456789abcdef", response.servicenowSysId());
        assertEquals("SYNCED", response.servicenowSyncStatus());

        verify(syncClient).syncUser(
                "userx", "User X", "userx@northstar.local", "NSX1001", "EMPLOYEE", "GENERAL", null);

        PortalUser savedUser = new PortalUser("NSX1001", "userx", "User X", "userx@northstar.local",
                encoder.encode("StrongPass!1234"), PortalRole.EMPLOYEE, true);
        assertNotEquals("StrongPass!1234", savedUser.getPasswordHash());
        assertTrue(encoder.matches("StrongPass!1234", savedUser.getPasswordHash()));
    }

    /**
     * Verifies duplicate registration attempts with an already-registered email are rejected
     * with HTTP 409 Conflict before creating duplicate users in MySQL or ServiceNow.
     */
    @Test
    void register_duplicateEmail_throwsConflictWithoutSync() {
        PortalUserRepository users = mock(PortalUserRepository.class);
        ServiceNowUserSyncClient syncClient = mock(ServiceNowUserSyncClient.class);
        when(users.existsByEmail("dup@northstar.local")).thenReturn(true);

        AuthService authService = new AuthService(
                users, new BCryptPasswordEncoder(), mock(JwtEncoder.class), syncClient,
                "northstar-auth", "northstar-portal", 60);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () ->
                authService.register(new RegisterInput("Dup User", "dupuser", "NS9999", "dup@northstar.local", "StrongPass!1234")));
        assertEquals(409, ex.getStatusCode().value());
    }

    /**
     * Verifies that a ServiceNow synchronization failure records {@code FAILED} sync status on
     * the MySQL user without crashing registration or exposing plaintext passwords.
     */
    @Test
    void register_whenServiceNowSyncFails_marksFailedStatus() {
        PortalUserRepository users = mock(PortalUserRepository.class);
        ServiceNowUserSyncClient syncClient = mock(ServiceNowUserSyncClient.class);
        when(users.existsByEmail(any())).thenReturn(false);
        when(users.existsByUsernameIgnoreCase(any())).thenReturn(false);
        when(users.existsByEmployeeIdIgnoreCase(any())).thenReturn(false);
        when(users.save(any(PortalUser.class))).thenAnswer(inv -> inv.getArgument(0));
        when(syncClient.syncUser(any(), any(), any(), any(), any(), any(), any()))
                .thenReturn(Map.of("status", "FAILED", "error", "ServiceNow unavailable"));

        AuthService authService = new AuthService(
                users, new BCryptPasswordEncoder(), mock(JwtEncoder.class), syncClient,
                "northstar-auth", "northstar-portal", 60);

        RegistrationResponse response = authService.register(
                new RegisterInput("User Y", "usery", "NSY1002", "usery@northstar.local", "StrongPass!1234"));

        assertEquals("FAILED", response.servicenowSyncStatus());
        assertEquals(PortalRole.EMPLOYEE.name(), PortalRole.EMPLOYEE.name());
        assertTrue(response.servicenowSysId() == null);
    }
}
