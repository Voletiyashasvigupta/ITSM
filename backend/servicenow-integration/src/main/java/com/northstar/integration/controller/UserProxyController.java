package com.northstar.integration.controller;

import com.northstar.integration.client.ServiceNowApiClient;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST controller for proxying idempotent user identity, role/group membership,
 * and reporting manager synchronization to ServiceNow {@code sys_user}.
 */
@RestController
@RequestMapping("/integration/users")
public class UserProxyController {
    private final ServiceNowApiClient client;

    private static final Map<String, String> GROUP_SYS_IDS = Map.of(
            "COMPANY_INFRASTRUCTURE", "95efa6862f3817107528118a6fa4e360",
            "CORPORATE", "c4ef66862f3817107528118a6fa4e3a1",
            "GENERAL", "eadf26862f3817107528118a6fa4e3b5",
            "MANAGEMENT", "70ff6a862f3817107528118a6fa4e377"
    );

    public UserProxyController(ServiceNowApiClient client) {
        this.client = client;
    }

    /**
     * Synchronizes a portal user to ServiceNow {@code sys_user}, deduplicating by email and username,
     * and assigns the appropriate organizational group/roles without transmitting plaintext passwords.
     */
    @PostMapping
    public Map<String, Object> syncUser(@RequestBody Map<String, Object> payload) {
        String username = String.valueOf(payload.getOrDefault("username", "")).trim();
        String fullName = String.valueOf(payload.getOrDefault("fullName", "")).trim();
        String email = String.valueOf(payload.getOrDefault("email", "")).trim().toLowerCase();
        String employeeId = String.valueOf(payload.getOrDefault("employeeId", "")).trim();
        String role = String.valueOf(payload.getOrDefault("role", "EMPLOYEE")).trim().toUpperCase();
        String orgGroup = String.valueOf(payload.getOrDefault("orgGroup", "GENERAL")).trim().toUpperCase();
        String managerUsername = payload.get("managerUsername") != null ? String.valueOf(payload.get("managerUsername")).trim() : null;

        if (username.isBlank() && email.isBlank()) {
            return Map.of("error", "Username or email is required");
        }

        Map<String, Object> result = new HashMap<>();

        // 1. Deduplicate: check email first (reliable unique identifier), then user_name, then employee_number
        String userSysId = null;
        try {
            Map<String, Object> existing = null;
            if (!email.isBlank()) {
                List<Map<String, Object>> byEmail = client.queryRecords("sys_user", "email=" + email, 1);
                if (!byEmail.isEmpty()) existing = byEmail.get(0);
            }
            if (existing == null && !username.isBlank()) {
                existing = client.getUserByUsername(username);
            }
            if (existing == null && !employeeId.isBlank()) {
                List<Map<String, Object>> byEmp = client.queryRecords("sys_user", "employee_number=" + employeeId, 1);
                if (!byEmp.isEmpty()) existing = byEmp.get(0);
            }
            if (existing != null && existing.get("sys_id") != null) {
                userSysId = String.valueOf(existing.get("sys_id"));
                Map<String, Object> updates = new HashMap<>();
                String existingUserName = String.valueOf(existing.getOrDefault("user_name", "")).trim();
                if (!username.isBlank() && !username.equalsIgnoreCase(existingUserName)) {
                    updates.put("user_name", username);
                }
                if (!email.isBlank() && !email.equalsIgnoreCase(String.valueOf(existing.getOrDefault("email", "")).trim())) {
                    updates.put("email", email);
                }
                if (!employeeId.isBlank() && String.valueOf(existing.getOrDefault("employee_number", "")).isBlank()) {
                    updates.put("employee_number", employeeId);
                }
                if (!updates.isEmpty()) {
                    client.updateRecord("sys_user", userSysId, updates);
                }
            }
        } catch (Exception ignored) {}

        if (userSysId == null) {
            String firstName = fullName.contains(" ") ? fullName.substring(0, fullName.indexOf(' ')).trim() : fullName;
            String lastName = fullName.contains(" ") ? fullName.substring(fullName.indexOf(' ') + 1).trim() : "";
            if (firstName.isBlank()) firstName = username;

            Map<String, Object> userPayload = new HashMap<>();
            userPayload.put("user_name", username);
            userPayload.put("first_name", firstName);
            userPayload.put("last_name", lastName);
            userPayload.put("name", fullName.isBlank() ? username : fullName);
            userPayload.put("email", email);
            if (!employeeId.isBlank()) {
                userPayload.put("employee_number", employeeId);
            }
            userPayload.put("active", "true");

            try {
                Map<String, Object> created = client.createRecord("sys_user", userPayload);
                if (created != null && created.get("sys_id") != null) {
                    userSysId = String.valueOf(created.get("sys_id"));
                }
            } catch (Exception ex) {
                result.put("userCreationError", ex.getMessage());
            }
        }
        result.put("userSysId", userSysId);

        // 2. Map PortalRole & orgGroup to ServiceNow group idempotently (avoid duplicate sys_user_grmember rows)
        String targetGroupKey = resolveGroupKeyForRole(role, orgGroup);
        String targetGroupId = GROUP_SYS_IDS.getOrDefault(targetGroupKey, GROUP_SYS_IDS.get("GENERAL"));
        if (userSysId != null && targetGroupId != null) {
            try {
                List<Map<String, Object>> existingMemberships = client.queryRecords(
                        "sys_user_grmember", "user=" + userSysId + "^group=" + targetGroupId, 1);
                if (existingMemberships.isEmpty()) {
                    Map<String, Object> memberPayload = new HashMap<>();
                    memberPayload.put("user", userSysId);
                    memberPayload.put("group", targetGroupId);
                    Map<String, Object> grMember = client.createRecord("sys_user_grmember", memberPayload);
                    result.put("groupMemberSysId", grMember != null ? grMember.get("sys_id") : null);
                } else {
                    result.put("groupMemberSysId", existingMemberships.get(0).get("sys_id"));
                }
            } catch (Exception ex) {
                result.put("groupAssignmentNote", ex.getMessage());
            }
        }

        // 3. Link manager if provided
        if (userSysId != null && managerUsername != null && !managerUsername.isBlank()) {
            try {
                Map<String, Object> mgrUser = client.getUserByUsername(managerUsername);
                if (mgrUser != null && mgrUser.get("sys_id") != null) {
                    client.updateRecord("sys_user", userSysId, Map.of("manager", mgrUser.get("sys_id")));
                    result.put("managerLinked", managerUsername);
                }
            } catch (Exception ignored) {}
        }

        result.put("status", userSysId != null ? "SYNCED" : "FAILED");
        return result;
    }

    /**
     * Maps portal role and organizational group to the target ServiceNow group key.
     */
    private static String resolveGroupKeyForRole(String role, String orgGroup) {
        if ("MANAGER_ADMIN".equals(role) || "ADMIN".equals(role)) {
            return "MANAGEMENT";
        }
        if ("MANAGER".equals(role) && ("GENERAL".equals(orgGroup) || orgGroup.isBlank())) {
            return "CORPORATE";
        }
        return GROUP_SYS_IDS.containsKey(orgGroup) ? orgGroup : "GENERAL";
    }

    @GetMapping("/{username}")
    public Map<String, Object> getUser(@PathVariable("username") String username) {
        return client.getUserByUsername(username);
    }

    @GetMapping("/{identifier}/identity")
    public Map<String, Object> getUserIdentity(@PathVariable("identifier") String identifier) {
        return client.getUserIdentity(identifier);
    }

    @GetMapping("/resolve/{identifier}")
    public Map<String, Object> resolveUser(@PathVariable("identifier") String identifier) {
        String sysId = client.resolveUserSysId(identifier);
        return Map.of("sysId", sysId, "identifier", identifier);
    }
}
