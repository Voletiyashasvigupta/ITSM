package com.northstar.auth.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * JPA entity representing a registered portal user within the {@code northstar_auth} database schema.
 *
 * <p><b>Purpose:</b> Persists core identity records, BCrypt password hashes, assigned roles, departments,
 * organizational groups, reporting manager relationships, activation status, and creation timestamps in the {@code portal_users} table.
 *
 * <p><b>Downstream / Workflow:</b> Managed by {@link com.northstar.auth.repository.PortalUserRepository} and queried
 * by {@link com.northstar.auth.service.AuthService} during registration, login, and user management operations.
 */
@Entity
@Table(name = "portal_users")
public class PortalUser {
    @Id
    private UUID id;

    @Column(name = "employee_id", unique = true, length = 32)
    private String employeeId;

    @Column(name = "username", nullable = false, unique = true, length = 60)
    private String username;

    @Column(name = "full_name", nullable = false, length = 120)
    private String fullName;

    @Column(nullable = false, unique = true, length = 254)
    private String email;

    @Column(name = "password_hash", nullable = false, length = 100)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(length = 32)
    private PortalRole role;

    @Enumerated(EnumType.STRING)
    @Column(name = "department", length = 40)
    private EmployeeDepartment department;

    @Enumerated(EnumType.STRING)
    @Column(name = "org_group", length = 40)
    private OrganizationalGroup orgGroup;

    @Column(name = "manager_id")
    private UUID managerId;

    @Column(name = "manager_name", length = 120)
    private String managerName;

    @Column(nullable = false)
    private boolean active;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    /** ServiceNow sys_user.sys_id mapped to this portal user. */
    @Column(name = "servicenow_sys_id", length = 32)
    private String servicenowSysId;

    /** Synchronization state with ServiceNow sys_user (PENDING, SYNCED, FAILED). */
    @Column(name = "servicenow_sync_status", length = 24)
    private String servicenowSyncStatus;

    /** Last recorded ServiceNow synchronization error message, if any. */
    @Column(name = "servicenow_sync_error", length = 500)
    private String servicenowSyncError;

    /**
     * Protected no-arg constructor required by JPA specification.
     */
    protected PortalUser() {}

    /**
     * Comprehensive constructor for instantiating new portal user records with employee ID.
     *
     * @param employeeId Corporate employee identifier (e.g. EMP-10001).
     * @param username Unique corporate login username.
     * @param fullName User's full name.
     * @param email Corporate email address.
     * @param passwordHash BCrypt-hashed password.
     * @param role Assigned portal security role.
     * @param active Account activation status.
     */
    public PortalUser(String employeeId, String username, String fullName, String email, String passwordHash, PortalRole role, boolean active) {
        this.id = UUID.randomUUID();
        this.employeeId = (employeeId != null && !employeeId.isBlank()) ? employeeId.trim().toUpperCase() : deriveEmployeeId();
        this.username = (username != null && !username.isBlank()) ? username.trim().toLowerCase() : deriveFirstNameUsername(fullName, email);
        this.fullName = fullName;
        this.email = email;
        this.passwordHash = passwordHash;
        this.role = role;
        this.active = active;
    }

    /**
     * Convenience constructor for instantiating new portal user records.
     *
     * @param username Unique corporate login username.
     * @param fullName User's full name.
     * @param email Corporate email address.
     * @param passwordHash BCrypt-hashed password.
     * @param role Assigned portal security role.
     * @param active Account activation status.
     */
    public PortalUser(String username, String fullName, String email, String passwordHash, PortalRole role, boolean active) {
        this(null, username, fullName, email, passwordHash, role, active);
    }

    /**
     * Legacy constructor deriving username from the user's first name (falling back to email prefix).
     */
    public PortalUser(String fullName, String email, String passwordHash, PortalRole role, boolean active) {
        this(null, deriveFirstNameUsername(fullName, email), fullName, email, passwordHash, role, active);
    }

    private static String deriveFirstNameUsername(String fullName, String email) {
        if (fullName != null && !fullName.isBlank()) {
            String firstToken = fullName.trim().split("[\\s._-]+")[0]
                    .toLowerCase()
                    .replaceAll("[^a-z0-9]", "");
            if (!firstToken.isBlank()) {
                return firstToken;
            }
        }
        if (email != null && email.contains("@")) {
            String prefix = email.substring(0, email.indexOf('@')).trim().split("[\\s._+-]+")[0]
                    .toLowerCase()
                    .replaceAll("[^a-z0-9]", "");
            if (!prefix.isBlank()) {
                return prefix;
            }
        }
        return "user_" + UUID.randomUUID().toString().substring(0, 8);
    }

    private static String deriveEmployeeId() {
        return "EMP-" + String.format("%05d", (int)(Math.random() * 90000) + 10000);
    }

    /**
     * JPA lifecycle callback executed prior to entity insertion.
     */
    @PrePersist
    void beforeInsert() {
        if (id == null) id = UUID.randomUUID();
        if (employeeId == null || employeeId.isBlank()) employeeId = deriveEmployeeId();
        if (username == null || username.isBlank()) username = deriveFirstNameUsername(fullName, email);
        if (createdAt == null) createdAt = Instant.now();
    }

    /** @return User's unique UUID. */
    public UUID getId() { return id; }

    /** @return Corporate employee ID (e.g. EMP-10001). */
    public String getEmployeeId() { return employeeId; }

    /** @return Unique corporate login username. */
    public String getUsername() { return username; }

    /** @return User's full display name. */
    public String getFullName() { return fullName; }

    /** @return User's unique login email. */
    public String getEmail() { return email; }

    /** @return BCrypt password hash. */
    public String getPasswordHash() { return passwordHash; }

    /** @return User's assigned portal role. */
    public PortalRole getRole() { return role; }

    /** @return User's business department. */
    public EmployeeDepartment getDepartment() { return department; }

    /** @return User's organizational group. */
    public OrganizationalGroup getOrgGroup() { return orgGroup; }

    /** @return Assigned personal manager's UUID. */
    public UUID getManagerId() { return managerId; }

    /** @return Assigned personal manager's display name. */
    public String getManagerName() { return managerName; }

    /** @return {@code true} if account is active and allowed to authenticate. */
    public boolean isActive() { return active; }

    /** @return Timestamp when the user was created. */
    public Instant getCreatedAt() { return createdAt; }

    /** @param employeeId Corporate employee identifier. */
    public void setEmployeeId(String employeeId) { this.employeeId = employeeId != null ? employeeId.trim().toUpperCase() : null; }

    /** @param username New unique login username. */
    public void setUsername(String username) { this.username = username != null ? username.trim().toLowerCase() : null; }

    /** @param fullName Updated display name. */
    public void setFullName(String fullName) { this.fullName = fullName; }

    /** @param role New portal security role. */
    public void setRole(PortalRole role) { this.role = role; }

    /** @param department Assigned business department. */
    public void setDepartment(EmployeeDepartment department) { this.department = department; }

    /** @param orgGroup Assigned organizational group. */
    public void setOrgGroup(OrganizationalGroup orgGroup) { this.orgGroup = orgGroup; }

    /** @param managerId Personal manager's UUID. */
    public void setManagerId(UUID managerId) { this.managerId = managerId; }

    /** @param managerName Personal manager's full name. */
    public void setManagerName(String managerName) { this.managerName = managerName; }

    /** @param active Activation flag. */
    public void setActive(boolean active) { this.active = active; }

    /** @param passwordHash New BCrypt password hash. */
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }

    /** @return Mapped ServiceNow sys_user.sys_id, or null if not yet synchronized. */
    public String getServicenowSysId() { return servicenowSysId; }

    /** @param servicenowSysId Mapped ServiceNow sys_user.sys_id. */
    public void setServicenowSysId(String servicenowSysId) {
        this.servicenowSysId = (servicenowSysId != null && !servicenowSysId.isBlank()) ? servicenowSysId.trim() : null;
    }

    /** @return ServiceNow synchronization status (PENDING, SYNCED, FAILED). */
    public String getServicenowSyncStatus() { return servicenowSyncStatus; }

    /** @param servicenowSyncStatus ServiceNow synchronization status. */
    public void setServicenowSyncStatus(String servicenowSyncStatus) { this.servicenowSyncStatus = servicenowSyncStatus; }

    /** @return Last ServiceNow synchronization error message. */
    public String getServicenowSyncError() { return servicenowSyncError; }

    /** @param servicenowSyncError Last ServiceNow synchronization error message. */
    public void setServicenowSyncError(String servicenowSyncError) {
        if (servicenowSyncError != null && servicenowSyncError.length() > 500) {
            this.servicenowSyncError = servicenowSyncError.substring(0, 500);
        } else {
            this.servicenowSyncError = servicenowSyncError;
        }
    }
}
