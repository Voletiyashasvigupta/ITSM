package com.northstar.integration.security;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.server.ResponseStatusException;

/**
 * Helper utility for extracting verified user identity and role claims exclusively from a validated {@link Jwt}.
 *
 * <p>Prevents header spoofing by ignoring untrusted HTTP headers and deriving identity directly from the JWT.
 */
public final class JwtIdentityHelper {
    private static final Set<String> SUPPORT_ROLES = Set.of(
            "ADMIN", "MANAGER_ADMIN", "MANAGER", "ITSM_ANALYST", "ITSM_MANAGER",
            "ASSET_MANAGER", "ASSET_TECHNICIAN", "CHANGE_MANAGER", "PROBLEM_MANAGER", "PROBLEM_ANALYST"
    );

    private JwtIdentityHelper() {}

    /**
     * Requires a non-null validated JWT and returns it, or throws 401 Unauthorized.
     */
    public static Jwt requireJwt(Jwt jwt) {
        if (jwt == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication token is required");
        }
        return jwt;
    }

    /**
     * Extracts the normalized username from the JWT ({@code username}, {@code preferred_username}, or {@code email}).
     */
    public static String extractUsername(Jwt jwt) {
        requireJwt(jwt);
        Object uname = jwt.getClaims().get("username");
        if (uname == null || String.valueOf(uname).isBlank()) {
            uname = jwt.getClaims().get("preferred_username");
        }
        if (uname == null || String.valueOf(uname).isBlank()) {
            uname = jwt.getClaims().get("email");
        }
        return uname != null ? String.valueOf(uname).trim() : "";
    }

    /**
     * Extracts the verified ServiceNow {@code sys_user.sys_id} claim if present and 32-hex valid.
     */
    public static String extractServiceNowSysId(Jwt jwt) {
        requireJwt(jwt);
        Object raw = jwt.getClaims().get("servicenow_sys_id");
        if (raw == null) return "";
        String val = String.valueOf(raw).trim();
        return val.matches("^[0-9a-fA-F]{32}$") ? val : "";
    }

    /**
     * Extracts the preferred identifier for ServiceNow user resolution (sys_id first, then username, then email).
     */
    public static String extractPreferredIdentifier(Jwt jwt) {
        String sysId = extractServiceNowSysId(jwt);
        if (!sysId.isBlank()) return sysId;
        String uname = extractUsername(jwt);
        if (!uname.isBlank()) return uname;
        Object email = jwt.getClaims().get("email");
        return email != null ? String.valueOf(email).trim() : "";
    }

    /**
     * Extracts normalized uppercase role strings from the JWT {@code roles} claim.
     */
    public static Set<String> extractRoles(Jwt jwt) {
        requireJwt(jwt);
        Set<String> result = new LinkedHashSet<>();
        Object rawRoles = jwt.getClaims().get("roles");
        if (rawRoles instanceof Collection<?> col) {
            for (Object item : col) {
                if (item != null) {
                    String norm = String.valueOf(item).trim().toUpperCase(Locale.ROOT);
                    if (!norm.isBlank()) result.add(norm);
                }
            }
        }
        return result;
    }

    /**
     * Returns {@code true} if the JWT carries any manager, administrator, or ITSM support role.
     */
    public static boolean isManagerOrSupport(Jwt jwt) {
        for (String role : extractRoles(jwt)) {
            if (SUPPORT_ROLES.contains(role)) return true;
        }
        return false;
    }

    /**
     * Returns {@code true} if the JWT carries an administrator or manager role.
     */
    public static boolean isManagerOrAdmin(Jwt jwt) {
        Set<String> roles = extractRoles(jwt);
        return roles.contains("MANAGER_ADMIN") || roles.contains("ADMIN") || roles.contains("MANAGER")
                || roles.contains("ITSM_MANAGER") || roles.contains("CHANGE_MANAGER");
    }

    /**
     * Returns {@code true} if the JWT represents an internal service token.
     */
    public static boolean isInternalService(Jwt jwt) {
        return extractRoles(jwt).contains("INTERNAL_SERVICE");
    }
}
