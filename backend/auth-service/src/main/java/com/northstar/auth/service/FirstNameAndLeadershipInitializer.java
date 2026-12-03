package com.northstar.auth.service;

import com.northstar.auth.entity.EmployeeDepartment;
import com.northstar.auth.entity.OrganizationalGroup;
import com.northstar.auth.entity.PortalRole;
import com.northstar.auth.entity.PortalUser;
import com.northstar.auth.repository.PortalUserRepository;
import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Startup initializer that:
 * 1) Migrates existing portal users to lowercase first-name usernames (preserving {@code admin}), and
 * 2) Ensures all Northstar main managers, department heads, and core team accounts exist and are active.
 */
@Component
@Order(2)
public class FirstNameAndLeadershipInitializer implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(FirstNameAndLeadershipInitializer.class);

    private record SeedPersona(
            String employeeId,
            String username,
            String fullName,
            String email,
            PortalRole role,
            EmployeeDepartment department,
            OrganizationalGroup orgGroup,
            String managerUsername) {}

    private static final List<SeedPersona> PROJECT_PERSONAS = List.of(
            new SeedPersona("EMP-MGR01", "sarah", "Sarah Jenkins", "sarah.jenkins@northstar.local",
                    PortalRole.MANAGER, EmployeeDepartment.IT, OrganizationalGroup.CORPORATE, "EMP-00001"),
            new SeedPersona("EMP-CAB01", "sanchit", "Sanchit CAB", "sanchit@northstar.local",
                    PortalRole.MANAGER, EmployeeDepartment.IT, OrganizationalGroup.COMPANY_INFRASTRUCTURE, "sarah"),
            new SeedPersona("EMP-CAB02", "sravanthi", "Sravanthi CAB", "sravanthi@northstar.local",
                    PortalRole.MANAGER, EmployeeDepartment.IT, OrganizationalGroup.COMPANY_INFRASTRUCTURE, "sarah"),
            new SeedPersona("EMP-DBA01", "neha", "Neha Kulkarni", "core.dba@northstar.local",
                    PortalRole.MANAGER_ADMIN, EmployeeDepartment.IT, OrganizationalGroup.COMPANY_INFRASTRUCTURE, "sarah"),
            new SeedPersona("EMP-NET01", "rohan", "Rohan Mehta", "network.ops@northstar.local",
                    PortalRole.MANAGER, EmployeeDepartment.IT, OrganizationalGroup.COMPANY_INFRASTRUCTURE, "sarah"),
            new SeedPersona("EMP-HWS01", "daniel", "Daniel Hayes", "hardware.specialist@northstar.local",
                    PortalRole.MANAGER, EmployeeDepartment.IT, OrganizationalGroup.COMPANY_INFRASTRUCTURE, "sarah"),
            new SeedPersona("EMP-SDT01", "aarav", "Aarav Sharma", "servicedesk.tier1@northstar.local",
                    PortalRole.MANAGER, EmployeeDepartment.IT, OrganizationalGroup.COMPANY_INFRASTRUCTURE, "sarah"),
            new SeedPersona("EMP-AST01", "liam", "Liam Carter", "liam.carter@northstar.local",
                    PortalRole.MANAGER, EmployeeDepartment.IT, OrganizationalGroup.COMPANY_INFRASTRUCTURE, "sarah"),
            new SeedPersona("EMP-OPS01", "monica", "Monica Geller", "monica.geller@northstar.local",
                    PortalRole.MANAGER, EmployeeDepartment.OPERATIONS, OrganizationalGroup.CORPORATE, "sarah"),
            new SeedPersona("EMP-SUP01", "rachel", "Rachel Green", "rachel.green@northstar.local",
                    PortalRole.MANAGER, EmployeeDepartment.CUSTOMER_SUPPORT, OrganizationalGroup.GENERAL, "sarah"),
            new SeedPersona("EMP-SLS01", "michael", "Michael Scott", "michael.scott@northstar.local",
                    PortalRole.MANAGER, EmployeeDepartment.SALES, OrganizationalGroup.CORPORATE, "sarah"),
            new SeedPersona("EMP-FIN01", "david2", "David Kim", "david.kim@northstar.local",
                    PortalRole.MANAGER, EmployeeDepartment.FINANCE, OrganizationalGroup.CORPORATE, "sarah"),
            new SeedPersona("EMP-ITS01", "david", "David Miller", "david.miller@northstar.local",
                    PortalRole.EMPLOYEE, EmployeeDepartment.IT, OrganizationalGroup.COMPANY_INFRASTRUCTURE, "sarah"),
            new SeedPersona("EMP-AST02", "emily", "Emily Watson", "emily.watson@northstar.local",
                    PortalRole.EMPLOYEE, EmployeeDepartment.IT, OrganizationalGroup.COMPANY_INFRASTRUCTURE, "liam"),
            new SeedPersona("EMP-ENG01", "alex", "Alex Rivera", "alex.rivera@northstar.local",
                    PortalRole.EMPLOYEE, EmployeeDepartment.SOFTWARE_ENGINEERING, OrganizationalGroup.COMPANY_INFRASTRUCTURE, "sarah"),
            new SeedPersona("EMP-OPS02", "priya", "Priya Patel", "priya.patel@northstar.local",
                    PortalRole.EMPLOYEE, EmployeeDepartment.OPERATIONS, OrganizationalGroup.GENERAL, "monica"),
            new SeedPersona("EMP-ENG02", "elena", "Elena Rostova", "elena.rostova@northstar.local",
                    PortalRole.EMPLOYEE, EmployeeDepartment.SOFTWARE_ENGINEERING, OrganizationalGroup.COMPANY_INFRASTRUCTURE, "alex"),
            new SeedPersona("EMP-SRE01", "marcus", "Marcus Vance", "marcus.vance@northstar.local",
                    PortalRole.EMPLOYEE, EmployeeDepartment.SOFTWARE_ENGINEERING, OrganizationalGroup.COMPANY_INFRASTRUCTURE, "alex")
    );

    private final PortalUserRepository users;
    private final AuthService authService;
    private final PasswordEncoder passwords;
    private final boolean enabled;
    private final String defaultDemoPassword;

    public FirstNameAndLeadershipInitializer(
            PortalUserRepository users,
            AuthService authService,
            PasswordEncoder passwords,
            @Value("${bootstrap.project-users.enabled:true}") boolean enabled,
            @Value("${bootstrap.admin.password:NorthstarLocal2026!}") String defaultDemoPassword) {
        this.users = users;
        this.authService = authService;
        this.passwords = passwords;
        this.enabled = enabled;
        this.defaultDemoPassword = (defaultDemoPassword != null && defaultDemoPassword.length() >= 12)
                ? defaultDemoPassword
                : "NorthstarLocal2026!";
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!enabled) return;
        normalizeExistingUsernames();
        seedProjectLeadershipAndPersonas();
    }

    private void normalizeExistingUsernames() {
        for (PortalUser user : users.findAllByOrderByCreatedAtAsc()) {
            String current = user.getUsername();
            if ("admin".equalsIgnoreCase(current) || "EMP-00001".equalsIgnoreCase(user.getEmployeeId())) {
                continue;
            }
            String firstBase = AuthService.deriveFirstNameUsername(user.getFullName(), user.getEmail());
            boolean needsRename = current == null
                    || current.isBlank()
                    || current.contains(".")
                    || !current.toLowerCase().matches("^" + java.util.regex.Pattern.quote(firstBase) + "[0-9]*$");
            if (!needsRename) {
                continue;
            }
            String nextUsername = firstBase;
            Optional<PortalUser> existingOwner = users.findByUsernameIgnoreCase(nextUsername);
            if (existingOwner.isPresent() && !existingOwner.get().getId().equals(user.getId())) {
                nextUsername = authService.ensureUniqueUsername(firstBase);
            }
            log.info("Renaming portal user {} ({}) username '{}' -> '{}'", user.getFullName(), user.getEmail(), current, nextUsername);
            user.setUsername(nextUsername);
            users.saveAndFlush(user);
        }
    }

    private void seedProjectLeadershipAndPersonas() {
        String encodedPassword = passwords.encode(defaultDemoPassword);
        for (SeedPersona persona : PROJECT_PERSONAS) {
            PortalUser user = users.findByEmail(persona.email().toLowerCase())
                    .or(() -> users.findByEmployeeIdIgnoreCase(persona.employeeId()))
                    .or(() -> users.findByUsernameIgnoreCase(persona.username()))
                    .orElse(null);
            if (user == null) {
                user = new PortalUser(
                        persona.employeeId(),
                        persona.username(),
                        persona.fullName(),
                        persona.email().toLowerCase(),
                        encodedPassword,
                        persona.role(),
                        true);
            } else {
                if (user.getEmployeeId() == null || user.getEmployeeId().isBlank()) {
                    user.setEmployeeId(persona.employeeId());
                }
                if (!persona.username().equalsIgnoreCase(user.getUsername())
                        && users.findByUsernameIgnoreCase(persona.username()).isEmpty()) {
                    user.setUsername(persona.username());
                }
                if (user.getRole() == null) {
                    user.setRole(persona.role());
                }
                if (!user.isActive()) {
                    user.setActive(true);
                }
            }
            if (user.getDepartment() == null) {
                user.setDepartment(persona.department());
            }
            if (user.getOrgGroup() == null) {
                user.setOrgGroup(persona.orgGroup());
            }
            users.saveAndFlush(user);
        }

        // Second pass: link reporting managers once all manager records exist (and keep managerName current)
        for (SeedPersona persona : PROJECT_PERSONAS) {
            if (persona.managerUsername() == null || persona.managerUsername().isBlank()) continue;
            users.findByEmail(persona.email().toLowerCase()).ifPresent(user -> {
                Optional<PortalUser> mgrOpt = "EMP-00001".equalsIgnoreCase(persona.managerUsername())
                        ? users.findByEmployeeIdIgnoreCase("EMP-00001")
                        : users.findByUsernameIgnoreCase(persona.managerUsername());
                mgrOpt.ifPresent(mgr -> {
                    if (user.getManagerId() == null || !mgr.getFullName().equals(user.getManagerName()) && mgr.getId().equals(user.getManagerId())) {
                        user.setManagerId(mgr.getId());
                        user.setManagerName(mgr.getFullName());
                        users.save(user);
                    }
                });
            });
        }
    }
}
