package com.northstar.auth.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.northstar.auth.dto.AuthModels.LoginInput;
import com.northstar.auth.dto.AuthModels.RoleAssignment;
import com.northstar.auth.dto.AuthModels.TokenResponse;
import com.northstar.auth.entity.PortalRole;
import com.northstar.auth.entity.PortalUser;
import com.northstar.auth.integration.ServiceNowUserSyncClient;
import com.northstar.auth.entity.OrganizationalGroup;
import com.northstar.auth.repository.PortalUserRepository;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.web.server.ResponseStatusException;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private PortalUserRepository users;

    @Mock
    private PasswordEncoder passwords;

    @Mock
    private JwtEncoder jwtEncoder;

    @Mock
    private ServiceNowUserSyncClient serviceNowSyncClient;

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(
                users, passwords, jwtEncoder, serviceNowSyncClient, "northstar-auth", "northstar-portal", 60);
    }

    @Test
    void deriveFirstNameUsername_fullName_extractsLowercaseFirstToken() {
        // Arrange
        String fullName = "Sarah Jenkins";
        String email = "sarah.jenkins@northstar.local";

        // Act
        String result = AuthService.deriveFirstNameUsername(fullName, email);

        // Assert
        assertEquals("sarah", result);
    }

    @Test
    void deriveFirstNameUsername_blankFullName_fallsBackToEmailPrefix() {
        // Arrange
        String fullName = "   ";
        String email = "rohan.mehta@northstar.local";

        // Act
        String result = AuthService.deriveFirstNameUsername(fullName, email);

        // Assert
        assertEquals("rohan", result);
    }

    @Test
    void ensureUniqueUsername_collisionsPresent_appendsNumericSuffix() {
        // Arrange
        when(users.existsByUsernameIgnoreCase("david")).thenReturn(true);
        when(users.existsByUsernameIgnoreCase("david2")).thenReturn(true);
        when(users.existsByUsernameIgnoreCase("david3")).thenReturn(false);

        // Act
        String resolved = authService.ensureUniqueUsername("david");

        // Assert
        assertEquals("david3", resolved);
    }

    @Test
    void login_validCredentials_usesOnlyMySqlIdentityAndDoesNotCallServiceNow() {
        // Arrange
        PortalUser manager = new PortalUser(
                "EMP-DBA01", "neha", "Neha Kulkarni", "core.dba@northstar.local", "encoded", PortalRole.MANAGER_ADMIN, true);
        manager.setOrgGroup(OrganizationalGroup.COMPANY_INFRASTRUCTURE);
        manager.setServicenowSysId("c6c729032ff4db107528118a6fa4e3dd");
        when(users.findByUsernameIgnoreCase("neha")).thenReturn(Optional.of(manager));
        when(passwords.matches("NorthstarLocal2026!", "encoded")).thenReturn(true);
        Jwt signedJwt = Jwt.withTokenValue("signed-jwt-token")
                .header("alg", "HS256")
                .claim("sub", manager.getId().toString())
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .build();
        when(jwtEncoder.encode(any())).thenReturn(signedJwt);

        // Act
        TokenResponse response = authService.login(new LoginInput("neha", "NorthstarLocal2026!"));

        // Assert
        assertEquals("signed-jwt-token", response.accessToken());
        assertEquals("c6c729032ff4db107528118a6fa4e3dd", response.user().servicenowSysId());
        assertTrue(response.user().roles().contains("MANAGER_ADMIN"));
        assertTrue(response.user().roles().contains("ADMIN"));
        assertFalse(response.user().roles().contains("ITIL"));
        assertEquals(List.of("COMPANY_INFRASTRUCTURE"), response.user().groups());
        verifyNoInteractions(serviceNowSyncClient);
    }

    @Test
    void login_wrongPassword_throwsUnauthorized() {
        // Arrange
        PortalUser user = new PortalUser(
                "EMP-00010", "alex", "Alex Rivera", "alex.rivera@northstar.local", "encoded", PortalRole.EMPLOYEE, true);
        when(users.findByUsernameIgnoreCase("alex")).thenReturn(Optional.of(user));
        when(passwords.matches("wrong-pass", "encoded")).thenReturn(false);

        // Act & Assert
        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> authService.login(new LoginInput("alex", "wrong-pass")));
        assertEquals(HttpStatus.UNAUTHORIZED, ex.getStatusCode());
        verifyNoInteractions(serviceNowSyncClient);
    }

    @Test
    void login_disabledUser_throwsForbidden() {
        // Arrange
        PortalUser disabled = new PortalUser(
                "EMP-00011", "ananya", "Ananya Verma", "ananya@northstar.local", "encoded", null, false);
        when(users.findByUsernameIgnoreCase("ananya")).thenReturn(Optional.of(disabled));
        when(passwords.matches("NorthstarLocal2026!", "encoded")).thenReturn(true);

        // Act & Assert
        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> authService.login(new LoginInput("ananya", "NorthstarLocal2026!")));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
        verifyNoInteractions(serviceNowSyncClient);
    }

    @Test
    void currentUser_usesMySqlRoleGroupAndServiceNowMappingWithoutRemoteLookup() {
        UUID id = UUID.randomUUID();
        PortalUser user = new PortalUser(
                "EMP-00012", "elena", "Elena Rostova", "elena@northstar.local", "encoded", PortalRole.EMPLOYEE, true);
        user.setOrgGroup(OrganizationalGroup.CORPORATE);
        user.setServicenowSysId("0123456789abcdef0123456789abcdef");
        when(users.findById(id)).thenReturn(Optional.of(user));

        var result = authService.currentUser(id);

        assertEquals(List.of("EMPLOYEE"), result.roles());
        assertEquals(List.of("CORPORATE"), result.groups());
        assertEquals("0123456789abcdef0123456789abcdef", result.servicenowSysId());
        verifyNoInteractions(serviceNowSyncClient);
    }

    @Test
    void impersonate_activeTargetIssuesJwtFromMySqlWithoutServiceNowLookup() {
        PortalUser administrator = new PortalUser(
                "EMP-00001", "yashasvi", "Yashasvi", "admin@northstar.local", "encoded", PortalRole.MANAGER_ADMIN, true);
        PortalUser target = new PortalUser(
                "EMP-00010", "alex", "Alex Rivera", "alex.rivera@northstar.local", "encoded", PortalRole.EMPLOYEE, true);
        UUID administratorId = administrator.getId();
        UUID targetId = target.getId();
        when(users.findById(administratorId)).thenReturn(Optional.of(administrator));
        when(users.findById(targetId)).thenReturn(Optional.of(target));
        Jwt signedJwt = Jwt.withTokenValue("impersonated-jwt")
                .header("alg", "HS256")
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .build();
        when(jwtEncoder.encode(any())).thenReturn(signedJwt);

        TokenResponse response = authService.impersonate(administratorId, targetId);

        assertEquals("impersonated-jwt", response.accessToken());
        assertEquals(targetId, response.user().id());
        assertEquals("EMPLOYEE", response.user().roles().getFirst());
        verifyNoInteractions(serviceNowSyncClient);
    }

    @Test
    void impersonate_legacyTargetWithoutEmployeeIdDoesNotFailJwtClaimCreation() {
        PortalUser administrator = new PortalUser(
                "EMP-00001", "yashasvi", "Yashasvi", "admin@northstar.local", "encoded", PortalRole.MANAGER_ADMIN, true);
        PortalUser target = new PortalUser(
                "EMP-00010", "legacy.user", "Legacy User", "legacy@northstar.local", "encoded", PortalRole.EMPLOYEE, true);
        target.setEmployeeId(null);
        UUID administratorId = administrator.getId();
        UUID targetId = target.getId();
        when(users.findById(administratorId)).thenReturn(Optional.of(administrator));
        when(users.findById(targetId)).thenReturn(Optional.of(target));
        Jwt signedJwt = Jwt.withTokenValue("impersonated-jwt")
                .header("alg", "HS256")
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .build();
        when(jwtEncoder.encode(any())).thenReturn(signedJwt);

        TokenResponse response = authService.impersonate(administratorId, targetId);

        assertEquals("impersonated-jwt", response.accessToken());
        assertEquals(targetId, response.user().id());
        assertEquals("EMPLOYEE", response.user().roles().getFirst());
        verifyNoInteractions(serviceNowSyncClient);
    }

    @Test
    void assignRole_adminSelfDemotion_throwsBadRequest() {
        // Arrange
        UUID adminId = UUID.randomUUID();
        PortalUser admin = new PortalUser(
                "EMP-00001", "yashasvi", "Yashasvi", "admin@northstar.local", "encoded", PortalRole.MANAGER_ADMIN, true);
        when(users.findById(adminId)).thenReturn(Optional.of(admin));

        // Act & Assert
        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> authService.assignRole(adminId, new RoleAssignment(PortalRole.EMPLOYEE), adminId));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatusCode());
    }
}
