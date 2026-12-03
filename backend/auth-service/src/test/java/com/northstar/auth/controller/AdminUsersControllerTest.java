package com.northstar.auth.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.northstar.auth.config.AuthSecurityConfiguration;
import com.northstar.auth.dto.AuthModels.UserSummary;
import com.northstar.auth.entity.EmployeeDepartment;
import com.northstar.auth.entity.OrganizationalGroup;
import com.northstar.auth.entity.PortalRole;
import com.northstar.auth.service.AuthService;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.security.autoconfigure.SecurityAutoConfiguration;
import org.springframework.boot.security.autoconfigure.web.servlet.ServletWebSecurityAutoConfiguration;
import org.springframework.boot.security.oauth2.server.resource.autoconfigure.OAuth2ResourceServerAutoConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(
        value = AdminUsersController.class,
        properties = {
                "security.jwt.secret=test-secret-that-is-at-least-thirty-two-bytes-long",
                "security.jwt.issuer=northstar-auth",
                "security.jwt.audience=northstar-portal"
        })
@Import(AuthSecurityConfiguration.class)
@ImportAutoConfiguration({
        SecurityAutoConfiguration.class,
        ServletWebSecurityAutoConfiguration.class,
        OAuth2ResourceServerAutoConfiguration.class
})
class AdminUsersControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private AuthService authService;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Test
    void listUsers_unauthenticated_returns401() throws Exception {
        mockMvc.perform(get("/api/auth/admin/users"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void listUsers_employeeRole_returns403() throws Exception {
        mockMvc.perform(get("/api/auth/admin/users")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_EMPLOYEE"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void listUsers_managerAdminRole_returns200AndUsers() throws Exception {
        UUID userId = UUID.randomUUID();
        when(authService.listUsers()).thenReturn(List.of(
                new UserSummary(userId, "EMP-00001", "yashasvi", "Yashasvi", "admin@northstar.local",
                        PortalRole.MANAGER_ADMIN, EmployeeDepartment.ADMINISTRATION, null, null,
                        OrganizationalGroup.GENERAL, true, Instant.now())));

        mockMvc.perform(get("/api/auth/admin/users")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_MANAGER_ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].username").value("yashasvi"))
                .andExpect(jsonPath("$[0].role").value("MANAGER_ADMIN"));
    }

    @Test
    void createUser_managerAdminValidPayload_returns201() throws Exception {
        UUID userId = UUID.randomUUID();
        when(authService.createUser(any())).thenReturn(
                new UserSummary(userId, "EMP-10022", "rachel", "Rachel Green", "rachel.green@northstar.local",
                        PortalRole.MANAGER, EmployeeDepartment.CUSTOMER_SUPPORT, null, null,
                        OrganizationalGroup.GENERAL, true, Instant.now()));

        String payload = """
                {
                  "fullName": "Rachel Green",
                  "email": "rachel.green@northstar.local",
                  "temporaryPassword": "NorthstarLocal2026!",
                  "role": "MANAGER",
                  "department": "CUSTOMER_SUPPORT"
                }
                """;

        mockMvc.perform(post("/api/auth/admin/users")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_MANAGER_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value("rachel"));
    }

    @Test
    void assignAccess_managerAdminRole_returns200() throws Exception {
        UUID targetId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        when(authService.assignAccess(eq(targetId), any(), eq(adminId))).thenReturn(
                new UserSummary(targetId, "EMP-64560", "ananya", "Ananya Verma", "ananya@northstar.local",
                        PortalRole.EMPLOYEE, EmployeeDepartment.OPERATIONS, null, null,
                        OrganizationalGroup.GENERAL, true, Instant.now()));

        String payload = """
                {
                  "role": "EMPLOYEE",
                  "department": "OPERATIONS",
                  "orgGroup": "GENERAL"
                }
                """;

        mockMvc.perform(put("/api/auth/admin/users/{id}/access", targetId)
                        .with(jwt()
                                .jwt(builder -> builder.subject(adminId.toString()))
                                .authorities(new SimpleGrantedAuthority("ROLE_MANAGER_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.role").value("EMPLOYEE"));
    }
}
