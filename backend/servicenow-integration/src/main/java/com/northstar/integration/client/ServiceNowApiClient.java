package com.northstar.integration.client;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.northstar.integration.config.ServiceNowProperties;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.cloud.client.circuitbreaker.CircuitBreakerFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

/**
 * HTTP client component responsible for communicating with the external ServiceNow instance.
 *
 * <p><b>Purpose:</b> Acts as the sole authorized egress client to external ServiceNow REST APIs.
 * Supports two authentication strategies automatically selected at runtime:
 * <ul>
 *   <li><b>Basic Auth</b> – used when {@code SERVICENOW_USERNAME} and {@code SERVICENOW_PASSWORD}
 *       are supplied (required for ServiceNow PDIs where Bearer tokens are blocked by the
 *       "unscoped API" restriction).</li>
 *   <li><b>OAuth2 Bearer</b> – used in production environments where the ServiceNow OAuth
 *       Application Registry has the {@code client_credentials} grant enabled.</li>
 * </ul>
 * Also applies Resilience4j circuit breaking and exponential backoff retries.
 *
 * <p><b>Downstream / Workflow:</b> Called by {@link com.northstar.integration.controller.CatalogProxyController}
 * when requests arrive from the internal Catalog Service. Returns parsed JSON nodes containing ServiceNow catalog items.
 */
@Component
public class ServiceNowApiClient {
    private static final Logger log = LoggerFactory.getLogger(ServiceNowApiClient.class);
    private final RestClient restClient;
    private final ServiceNowProperties properties;
    private final CircuitBreakerFactory<?, ?> circuitBreakers;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final Object catalogCartLock = new Object();
    private volatile Token cachedToken;
    private volatile Instant tokenExpiresAt = Instant.EPOCH;

    /**
     * Constructs the ServiceNowApiClient with necessary HTTP builder, configuration, and circuit breaker.
     *
     * <p><b>Purpose:</b> Dependency injection constructor for initializing HTTP and resilience components.
     *
     * <p><b>Downstream / Workflow:</b> Spring instantiates this bean at service startup.
     *
     * @param builder The RestClient builder.
     * @param properties Configuration properties for ServiceNow.
     * @param circuitBreakers Factory for creating Resilience4j circuit breakers.
     */
    public ServiceNowApiClient(RestClient.Builder builder, ServiceNowProperties properties, CircuitBreakerFactory<?, ?> circuitBreakers) {
        this.restClient = builder.build();
        this.properties = properties;
        this.circuitBreakers = circuitBreakers;
    }

    /**
     * Reads catalog items from ServiceNow wrapped in a circuit breaker and retry mechanism.
     *
     * <p><b>Purpose:</b> Entry method for querying ServiceNow catalog table items while protecting the system
     * against external service degradation or cascading failures.
     *
     * <p><b>Downstream / Workflow:</b> Enforces configuration check, wraps {@link #readCatalogWithRetry(int)}
     * in the "serviceNow" circuit breaker, and returns the catalog JSON or raises a 503 SERVICE_UNAVAILABLE error.
     *
     * @param limit Maximum number of records to retrieve.
     * @return JsonNode containing the array of catalog item records.
     */
    public List<Map<String, Object>> readCatalog(int limit) {
        requireConfiguration();
        return circuitBreakers.create("serviceNow").run(
                () -> readCatalogWithRetry(limit),
                failure -> {
                    log.error("ServiceNow catalog read failed: {}", failure.getMessage(), failure);
                    throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "ServiceNow is temporarily unavailable");
                });
    }

    /**
     * Submits a new record to any specified table in ServiceNow Table API.
     *
     * <p><b>Purpose:</b> Creates a real ticket in ServiceNow (e.g. incident, problem, change_request, sc_req_item).
     *
     * @param table Target table name.
     * @param payload Attributes to store in ServiceNow.
     * @return Map containing ServiceNow ticket result (number, sys_id, state, sys_created_on, etc.).
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> createRecord(String table, Map<String, Object> payload) {
        requireConfiguration();
        return circuitBreakers.create("serviceNow").run(
                () -> {
                    String authHeader = buildAuthorizationHeader();
                    Map<String, Object> body = restClient.post()
                            .uri(properties.baseUrl() + "/api/now/table/" + table)
                            .headers(headers -> headers.set("Authorization", authHeader))
                            .contentType(MediaType.APPLICATION_JSON)
                            .body(payload)
                            .retrieve()
                            .body(new ParameterizedTypeReference<Map<String, Object>>() {});
                    if (body == null || !(body.get("result") instanceof Map<?, ?> result)) {
                        throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "ServiceNow " + table + " creation returned invalid payload");
                    }
                    return (Map<String, Object>) result;
                },
                failure -> {
                    log.error("ServiceNow {} creation failed: {}", table, failure.getMessage(), failure);
                    throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "ServiceNow " + table + " creation failed");
                });
    }

    /**
     * Updates an existing record in ServiceNow via Table API PATCH.
     */
    public Map<String, Object> updateRecord(String table, String sysId, Map<String, Object> payload) {
        requireConfiguration();
        return circuitBreakers.create("serviceNow").run(
                () -> {
                    String authHeader = buildAuthorizationHeader();
                    Map<String, Object> body = restClient.patch()
                            .uri(properties.baseUrl() + "/api/now/table/" + table + "/" + sysId)
                            .headers(headers -> headers.set("Authorization", authHeader))
                            .contentType(MediaType.APPLICATION_JSON)
                            .body(payload)
                            .retrieve()
                            .body(new ParameterizedTypeReference<Map<String, Object>>() {});
                    if (body == null || !(body.get("result") instanceof Map<?, ?> result)) {
                        throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "ServiceNow " + table + " update returned invalid payload");
                    }
                    return (Map<String, Object>) result;
                },
                failure -> {
                    log.error("ServiceNow {} update failed for {}: {}", table, sysId, failure.getMessage(), failure);
                    throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "ServiceNow " + table + " update failed");
                });
    }

    /**
     * Updates an incident in ServiceNow (supplying mandatory resolution fields for Resolved/Closed states)
     * and returns the updated record with normalized reference display values.
     */
    public Map<String, Object> updateIncidentWithDisplayValues(String sysId, Map<String, Object> payload) {
        Map<String, Object> updatePayload = new HashMap<>(payload != null ? payload : Collections.emptyMap());
        String state = updatePayload.get("state") != null ? String.valueOf(updatePayload.get("state")).trim()
                : (updatePayload.get("incident_state") != null ? String.valueOf(updatePayload.get("incident_state")).trim() : "");
        if ("6".equals(state) || "7".equals(state)) {
            if (!updatePayload.containsKey("close_code") || String.valueOf(updatePayload.get("close_code")).isBlank()) {
                updatePayload.put("close_code", "Solution provided");
            }
            if (!updatePayload.containsKey("close_notes") || String.valueOf(updatePayload.get("close_notes")).isBlank()) {
                updatePayload.put("close_notes", "Resolved via Northstar Service Hub by assigned engineer.");
            }
        }
        updateRecord("incident", sysId, updatePayload);
        return getIncidentWithDisplayValues(sysId);
    }

    /**
     * Retrieves an existing record from ServiceNow by table and sys_id.
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> getRecord(String table, String sysId) {
        return getRecord(table, sysId, false);
    }

    /**
     * Retrieves an incident record with display values preserved for reference fields.
     */
    public Map<String, Object> getIncidentWithDisplayValues(String sysId) {
        return normalizeDisplayRecord(getRecord("incident", sysId, true));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> getRecord(String table, String sysId, boolean includeDisplayValues) {
        requireConfiguration();
        return circuitBreakers.create("serviceNow").run(
                () -> {
                    String authHeader = buildAuthorizationHeader();
                    String uri = properties.baseUrl() + "/api/now/table/" + table + "/" + sysId
                            + (includeDisplayValues ? "?sysparm_display_value=all" : "");
                    Map<String, Object> body = restClient.get()
                            .uri(uri)
                            .headers(headers -> headers.set("Authorization", authHeader))
                            .retrieve()
                            .body(new ParameterizedTypeReference<Map<String, Object>>() {});
                    if (body == null || !(body.get("result") instanceof Map<?, ?> result)) {
                        throw new ResponseStatusException(HttpStatus.NOT_FOUND, "ServiceNow " + table + " record not found");
                    }
                    return (Map<String, Object>) result;
                },
                failure -> {
                    log.error("ServiceNow {} read failed for {}: {}", table, sysId, failure.getMessage(), failure);
                    throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "ServiceNow " + table + " read failed");
                });
    }

    /**
     * Retrieves detailed catalog item metadata and variables from Service Catalog API or sc_cat_item table.
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> getCatalogItemDetails(String sysId) {
        requireConfiguration();
        return circuitBreakers.create("serviceNow").run(
                () -> {
                    String authHeader = buildAuthorizationHeader();
                    try {
                        Map<String, Object> body = restClient.get()
                                .uri(properties.baseUrl() + "/api/sn_sc/servicecatalog/items/" + sysId)
                                .headers(headers -> headers.set("Authorization", authHeader))
                                .retrieve()
                                .body(new ParameterizedTypeReference<Map<String, Object>>() {});
                        if (body != null && body.get("result") instanceof Map<?, ?> result) {
                            return (Map<String, Object>) result;
                        }
                    } catch (Exception ex) {
                        log.debug("sn_sc API not available for item {}, falling back to sc_cat_item table: {}", sysId, ex.getMessage());
                    }
                    return getRecord("sc_cat_item", sysId);
                },
                failure -> {
                    log.error("ServiceNow catalog item read failed for {}: {}", sysId, failure.getMessage(), failure);
                    throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "ServiceNow catalog item read failed");
                });
    }

    /**
     * Queries a list of records from any ServiceNow table with query filters and limit.
     */
    public List<Map<String, Object>> queryRecords(String table, String query, int limit) {
        return queryRecords(table, query, limit, false);
    }

    /**
     * Queries incident records with display values preserved on reference fields (assigned_to, assignment_group, caller_id).
     */
    public List<Map<String, Object>> queryIncidentsWithDisplayValues(String query, int limit) {
        return queryRecords("incident", query, limit, true).stream()
                .map(ServiceNowApiClient::normalizeDisplayRecord)
                .toList();
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> queryRecords(String table, String query, int limit, boolean includeDisplayValues) {
        requireConfiguration();
        return circuitBreakers.create("serviceNow").run(
                () -> {
                    String authHeader = buildAuthorizationHeader();
                    String uri = properties.baseUrl() + "/api/now/table/" + table + "?sysparm_limit=" + limit;
                    if (includeDisplayValues) {
                        uri += "&sysparm_display_value=all";
                    }
                    if (query != null && !query.isBlank()) {
                        uri += "&sysparm_query=" + query;
                    }
                    Map<String, Object> body = restClient.get()
                            .uri(uri)
                            .headers(headers -> headers.set("Authorization", authHeader))
                            .retrieve()
                            .body(new ParameterizedTypeReference<Map<String, Object>>() {});
                    if (body != null && body.get("result") instanceof List<?> list) {
                        return (List<Map<String, Object>>) list;
                    }
                    return Collections.emptyList();
                },
                failure -> {
                    log.error("ServiceNow {} query failed: {}", table, failure.getMessage());
                    return Collections.emptyList();
                });
    }

    private static final Set<String> REFERENCE_FIELDS = Set.of(
            "assigned_to", "assignment_group", "caller_id", "business_service",
            "service_offering", "parent", "opened_by", "resolved_by", "closed_by");

    private static final Set<String> DISPLAY_CHOICE_FIELDS = Set.of(
            "category", "subcategory", "contact_type");

    @SuppressWarnings("unchecked")
    private static Map<String, Object> normalizeDisplayRecord(Map<String, Object> raw) {
        if (raw == null) return null;
        Map<String, Object> normalized = new HashMap<>();
        for (Map.Entry<String, Object> entry : raw.entrySet()) {
            String key = entry.getKey();
            Object val = entry.getValue();
            if (val instanceof Map<?, ?> pair && (pair.containsKey("value") || pair.containsKey("display_value"))) {
                Object rawValue = pair.get("value");
                Object dispValue = pair.get("display_value");
                if (REFERENCE_FIELDS.contains(key)) {
                    Map<String, Object> ref = new HashMap<>();
                    ref.put("value", rawValue != null ? String.valueOf(rawValue) : "");
                    ref.put("display_value", dispValue != null ? String.valueOf(dispValue) : "");
                    normalized.put(key, ref);
                } else if (DISPLAY_CHOICE_FIELDS.contains(key)) {
                    String chosen = (dispValue != null && !String.valueOf(dispValue).isBlank())
                            ? String.valueOf(dispValue)
                            : (rawValue != null ? String.valueOf(rawValue) : "");
                    normalized.put(key, chosen);
                } else {
                    normalized.put(key, rawValue != null ? String.valueOf(rawValue) : "");
                }
            } else {
                normalized.put(key, val);
            }
        }
        return normalized;
    }

    /**
     * Aggregates live operational ticket counts across all 4 ServiceNow tables directly via Table API.
     */
    public Map<String, Object> getLiveDashboardStats() {
        Map<String, Object> stats = new HashMap<>();
        try {
            List<Map<String, Object>> incs = queryRecords("incident", "active=true^ORDERBYDESCsys_created_on", 100);
            List<Map<String, Object>> reqs = queryRecords("sc_req_item", "active=true^ORDERBYDESCsys_created_on", 100);
            List<Map<String, Object>> chgs = queryRecords("change_request", "active=true^ORDERBYDESCsys_created_on", 100);
            List<Map<String, Object>> prbs = queryRecords("problem", "active=true^ORDERBYDESCsys_created_on", 100);

            long p1Count = incs.stream().filter(i -> "1".equals(String.valueOf(i.get("priority")))).count();
            long pendingApprovals = chgs.stream().filter(c -> "requested".equalsIgnoreCase(String.valueOf(c.get("approval")))).count();

            stats.put("openIncidents", incs.size());
            stats.put("p1Incidents", p1Count);
            stats.put("activeRequests", reqs.size());
            stats.put("totalChanges", chgs.size());
            stats.put("pendingApprovals", pendingApprovals);
            stats.put("activeProblems", prbs.size());
            stats.put("source", "ServiceNow Live Table API");
        } catch (Exception e) {
            log.error("Failed to aggregate live ServiceNow stats: {}", e.getMessage());
        }
        return stats;
    }

    /**
     * Submits a new incident to the ServiceNow Table API with idempotency and default assignment group.
     */
    public Map<String, Object> createIncident(Map<String, Object> payload) {
        String correlationId = payload.get("correlation_id") != null ? String.valueOf(payload.get("correlation_id")).trim() : null;
        if (correlationId != null && !correlationId.isBlank()) {
            Map<String, Object> existing = getRecordByCorrelation("incident", correlationId);
            if (existing != null) {
                log.info("Returning existing ServiceNow incident for correlation_id: {}", correlationId);
                return existing;
            }
        }
        Map<String, Object> incidentPayload = new HashMap<>(payload);
        if (incidentPayload.get("assignment_group") != null
                && String.valueOf(incidentPayload.get("assignment_group")).isBlank()) {
            incidentPayload.remove("assignment_group");
        }
        return createRecord("incident", incidentPayload);
    }

    /**
     * Queries a ServiceNow table by correlation_id to enforce idempotency across retries.
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> getRecordByCorrelation(String table, String correlationId) {
        if (correlationId == null || correlationId.isBlank()) return null;
        try {
            String authHeader = buildAuthorizationHeader();
            Map<String, Object> body = restClient.get()
                    .uri(properties.baseUrl() + "/api/now/table/" + table + "?sysparm_query=correlation_id=" + correlationId + "&sysparm_limit=1")
                    .headers(headers -> headers.set("Authorization", authHeader))
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
            if (body != null && body.get("result") instanceof List<?> list && !list.isEmpty()) {
                return (Map<String, Object>) list.get(0);
            }
        } catch (Exception ex) {
            log.debug("Correlation check failed for table {} key {}: {}", table, correlationId, ex.getMessage());
        }
        return null;
    }

    /**
     * Looks up an existing ServiceNow user by user_name in sys_user.
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> getUserByUsername(String username) {
        if (username == null || username.isBlank()) return null;
        try {
            String authHeader = buildAuthorizationHeader();
            Map<String, Object> body = restClient.get()
                    .uri(properties.baseUrl() + "/api/now/table/sys_user?sysparm_query=user_name=" + username.trim() + "&sysparm_limit=1")
                    .headers(headers -> headers.set("Authorization", authHeader))
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
            if (body != null && body.get("result") instanceof List<?> list && !list.isEmpty()) {
                return (Map<String, Object>) list.get(0);
            }
        } catch (Exception ex) {
            log.debug("User lookup failed for username {}: {}", username, ex.getMessage());
        }
        return null;
    }

    /**
     * Resolves a user's 32-character ServiceNow sys_id from a sys_id, username, or corporate email.
     * Never silently defaults to System Administrator; throws BAD_REQUEST if unresolvable.
     */
    private String resolveApproverSysId(String identifier) {
        if (identifier == null || identifier.isBlank()) return null;
        String value = identifier.trim();
        if (value.length() == 32 && value.matches("^[0-9a-fA-F]{32}$")) {
            try {
                Map<String, Object> user = getRecord("sys_user", value);
                if (user != null && user.get("sys_id") != null) return String.valueOf(user.get("sys_id"));
            } catch (Exception ignored) {}
        }
        for (String field : List.of("user_name", "email", "name", "employee_number")) {
            List<Map<String, Object>> matches = queryRecords("sys_user", field + "=" + value, 1);
            if (!matches.isEmpty() && matches.get(0).get("sys_id") != null) {
                return String.valueOf(matches.get(0).get("sys_id"));
            }
        }
        if (value.contains("@")) {
            List<Map<String, Object>> matches = queryRecords("sys_user", "user_name=" + value.substring(0, value.indexOf('@')), 1);
            if (!matches.isEmpty() && matches.get(0).get("sys_id") != null) {
                return String.valueOf(matches.get(0).get("sys_id"));
            }
        }
        return null;
    }

    public String resolveUserSysId(String identifier) {
        if (identifier == null || identifier.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Requester identity (requested_for) is required");
        }
        String trimmed = identifier.trim();
        // 1. Direct sys_id check (32 hex characters)
        if (trimmed.length() == 32 && trimmed.matches("^[0-9a-fA-F]{32}$")) {
            try {
                Map<String, Object> existing = getRecord("sys_user", trimmed);
                if (existing != null && existing.get("sys_id") != null) {
                    return String.valueOf(existing.get("sys_id"));
                }
            } catch (Exception ignored) {}
        }
        // 2. Query by user_name
        List<Map<String, Object>> byUser = queryRecords("sys_user", "user_name=" + trimmed, 1);
        if (!byUser.isEmpty() && byUser.get(0).get("sys_id") != null) {
            return String.valueOf(byUser.get(0).get("sys_id"));
        }
        // 3. Query by email
        List<Map<String, Object>> byEmail = queryRecords("sys_user", "email=" + trimmed, 1);
        if (!byEmail.isEmpty() && byEmail.get(0).get("sys_id") != null) {
            return String.valueOf(byEmail.get(0).get("sys_id"));
        }
        // 4. If email provided, also try prefix before @ as user_name
        if (trimmed.contains("@")) {
            String prefix = trimmed.substring(0, trimmed.indexOf('@'));
            List<Map<String, Object>> byPrefix = queryRecords("sys_user", "user_name=" + prefix, 1);
            if (!byPrefix.isEmpty() && byPrefix.get(0).get("sys_id") != null) {
                return String.valueOf(byPrefix.get(0).get("sys_id"));
            }
        }
        // 5. Query by employee_number
        List<Map<String, Object>> byEmp = queryRecords("sys_user", "employee_number=" + trimmed, 1);
        if (!byEmp.isEmpty() && byEmp.get(0).get("sys_id") != null) {
            return String.valueOf(byEmp.get(0).get("sys_id"));
        }
        // Never attach a request to the administrator when the requester identity is unknown.
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "Could not resolve ServiceNow user sys_id for identifier: " + identifier);
    }

    private String extractSysId(Object obj) {
        if (obj == null) return null;
        if (obj instanceof Map<?, ?> m) {
            if (m.get("value") != null) return String.valueOf(m.get("value")).trim();
            if (m.get("sys_id") != null) return String.valueOf(m.get("sys_id")).trim();
        }
        String str = String.valueOf(obj).trim();
        if (str.length() == 32 && str.matches("^[0-9a-fA-F]{32}$")) return str;
        return null;
    }

    /**
     * Resolves user identity, group memberships, and effective roles from ServiceNow.
     * Table references: sys_user, sys_user_grmember, sys_group_has_role.
     */
    public Map<String, Object> getUserIdentity(String identifier) {
        if (identifier == null || identifier.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "User identifier is required");
        }
        String userSysId = resolveUserSysId(identifier);
        Map<String, Object> userRecord = getRecord("sys_user", userSysId);
        if (userRecord == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "ServiceNow user not found for: " + identifier);
        }

        Map<String, Object> identity = new HashMap<>();
        identity.put("sysId", userSysId);
        identity.put("username", userRecord.get("user_name"));
        identity.put("fullName", userRecord.get("name"));
        identity.put("email", userRecord.get("email"));
        identity.put("active", "true".equalsIgnoreCase(String.valueOf(userRecord.get("active"))));
        identity.put("department", userRecord.get("department") instanceof Map<?, ?> m ? m.get("display_value") : userRecord.get("department"));

        // Query group memberships: sys_user_grmember
        List<Map<String, Object>> groupMemberships = queryRecords("sys_user_grmember", "user=" + userSysId, 50);
        List<String> groupNames = new ArrayList<>();
        List<String> groupSysIds = new ArrayList<>();
        for (Map<String, Object> gm : groupMemberships) {
            Object grpObj = gm.get("group");
            String gId = extractSysId(grpObj);
            if (gId != null) groupSysIds.add(gId);

            if (grpObj instanceof Map<?, ?> gMap && gMap.get("display_value") != null) {
                groupNames.add(String.valueOf(gMap.get("display_value")));
            } else if (gId != null) {
                try {
                    Map<String, Object> grpRec = getRecord("sys_user_group", gId);
                    if (grpRec != null && grpRec.get("name") != null) {
                        groupNames.add(String.valueOf(grpRec.get("name")));
                    }
                } catch (Exception ignored) {}
            }
        }
        identity.put("groups", groupNames);

        // Derive effective roles from group memberships
        Set<String> roles = new HashSet<>();
        for (String gName : groupNames) {
            String norm = gName.trim();
            if (norm.equalsIgnoreCase("Employee Group")) roles.add("EMPLOYEE");
            else if (norm.equalsIgnoreCase("Manager Group")) roles.add("MANAGER");
            else if (norm.equalsIgnoreCase("ITSM Team")) roles.add("ITSM_ANALYST");
            else if (norm.equalsIgnoreCase("ITSM Management")) roles.add("ITSM_MANAGER");
            else if (norm.equalsIgnoreCase("Asset Management Team")) roles.add("ASSET_MANAGER");
            else if (norm.equalsIgnoreCase("Asset Support Team")) roles.add("ASSET_TECHNICIAN");
            else if (norm.equalsIgnoreCase("Change Management Team")) roles.add("CHANGE_MANAGER");
            else if (norm.equalsIgnoreCase("System Administration Team")) roles.add("ADMIN");
        }

        for (String gId : groupSysIds) {
            List<Map<String, Object>> groupRoles = queryRecords("sys_group_has_role", "group=" + gId, 50);
            for (Map<String, Object> gr : groupRoles) {
                Object roleObj = gr.get("role");
                if (roleObj instanceof Map<?, ?> rMap && rMap.get("display_value") != null) {
                    roles.add(String.valueOf(rMap.get("display_value")).toUpperCase());
                } else {
                    String roleId = extractSysId(roleObj);
                    if (roleId != null) {
                        try {
                            Map<String, Object> roleRec = getRecord("sys_user_role", roleId);
                            if (roleRec != null && roleRec.get("name") != null) {
                                roles.add(String.valueOf(roleRec.get("name")).toUpperCase());
                            }
                        } catch (Exception ignored) {}
                    }
                }
            }
        }

        // Check if user is System Administrator
        if ("admin".equalsIgnoreCase(String.valueOf(userRecord.get("user_name")))) {
            roles.add("ADMIN");
            roles.add("MANAGER_ADMIN");
            roles.add("MANAGER");
        }

        if (roles.isEmpty()) {
            roles.add("EMPLOYEE");
        }

        identity.put("roles", new ArrayList<>(roles));
        return identity;
    }

    /** Submits a catalog order through ServiceNow's Service Catalog API so catalog flows execute. */
    public Map<String, Object> createRequest(Map<String, Object> payload) {
        String correlationId = payload.get("correlation_id") != null ? String.valueOf(payload.get("correlation_id")).trim() : null;
        if (correlationId != null && !correlationId.isBlank()) {
            Map<String, Object> existingReq = getRecordByCorrelation("sc_request", correlationId);
            if (existingReq != null) {
                log.info("Returning existing ServiceNow request for correlation_id: {}", correlationId);
                Map<String, Object> existingRitm = getRecordByCorrelation("sc_req_item", correlationId);
                Map<String, Object> combined = new HashMap<>(existingReq);
                combined.put("request_number", existingReq.get("number"));
                combined.put("request_sys_id", existingReq.get("sys_id"));
                if (existingRitm != null) {
                    combined.put("ritm_number", existingRitm.get("number"));
                    combined.put("ritm_sys_id", existingRitm.get("sys_id"));
                    if (Boolean.parseBoolean(String.valueOf(payload.getOrDefault("skip_approval", false)))) {
                        autoApproveCatalogItem(String.valueOf(existingRitm.get("sys_id")), String.valueOf(existingReq.get("sys_id")));
                    }
                }
                return combined;
            }
        }

        Map<String, Object> requestVariables = payload.get("variables") instanceof Map<?, ?> map
                ? (Map<String, Object>) map : Collections.emptyMap();
        List<Map<String, Object>> cartItems = parseCatalogCart(requestVariables.get("cartItems"));
        // Service Catalog API requires a real catalog item; never silently substitute an unrelated item.
        Object rawCatItem = payload.get("cat_item");
        if ((rawCatItem == null || String.valueOf(rawCatItem).isBlank()) && !cartItems.isEmpty())
            rawCatItem = cartItems.get(0).get("serviceNowItemId");
        String catItemSysId = rawCatItem == null ? null : String.valueOf(rawCatItem).trim();
        if (catItemSysId == null || !catItemSysId.matches("[0-9a-fA-F]{32}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "A valid ServiceNow catalog item is required to submit this request");
        }

        // Resolve requested_for to a valid ServiceNow sys_user sys_id (never silently fallback to admin)
        Object rawReqFor = payload.get("requested_for");
        String reqFor = resolveUserSysId(rawReqFor != null ? String.valueOf(rawReqFor) : null);
        Object rawQuantity = payload.get("quantity");
        int quantity = 1;
        try { if (rawQuantity != null) quantity = Integer.parseInt(String.valueOf(rawQuantity)); }
        catch (NumberFormatException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid catalog quantity"); }
        if (quantity < 1 || quantity > 50) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Catalog quantity must be between 1 and 50");

        if (cartItems.isEmpty()) {
            cartItems = List.of(Map.of("serviceNowItemId", catItemSysId, "quantity", quantity, "variables", requestVariables));
        }

        synchronized (catalogCartLock) {
            String authHeader = buildAuthorizationHeader();
            Map<String, Object> currentCart = restClient.get()
                    .uri(properties.baseUrl() + "/api/sn_sc/servicecatalog/cart")
                    .headers(headers -> headers.set("Authorization", authHeader))
                    .retrieve().body(new ParameterizedTypeReference<Map<String, Object>>() {});
            Object resultObject = currentCart == null ? null : currentCart.get("result");
            if (resultObject instanceof Map<?, ?> cart && cart.get("items") instanceof List<?> items && !items.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "The ServiceNow integration user's cart is not empty; clear its existing items before submitting this order");
            }

            String cartId = null;
            try {
                for (Map<String, Object> item : cartItems) {
                    Object rawItemId = item.get("serviceNowItemId");
                    String itemId = rawItemId == null ? null : String.valueOf(rawItemId).trim();
                    if (itemId == null || !itemId.matches("[0-9a-fA-F]{32}")) {
                        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Every cart item must map to an active ServiceNow catalog item");
                    }
                    int itemQuantity = 1;
                    try { itemQuantity = Integer.parseInt(String.valueOf(item.getOrDefault("quantity", 1))); }
                    catch (NumberFormatException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid cart item quantity"); }
                    if (itemQuantity < 1 || itemQuantity > 50) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cart item quantity must be between 1 and 50");

                    Map<String, Object> mergedVars = new HashMap<>(requestVariables);
                    if (item.get("variables") instanceof Map<?, ?> vars) {
                        vars.forEach((k, v) -> mergedVars.put(String.valueOf(k), v));
                    }
                    mergedVars.putIfAbsent("requested_for", reqFor);
                    Object existingJustification = mergedVars.get("justification");
                    if (existingJustification == null || String.valueOf(existingJustification).isBlank()) {
                        Object fallbackReason = mergedVars.get("reason");
                        if (fallbackReason == null || String.valueOf(fallbackReason).isBlank()) {
                            fallbackReason = payload.get("short_description");
                        }
                        mergedVars.put("justification", fallbackReason != null && !String.valueOf(fallbackReason).isBlank()
                                ? String.valueOf(fallbackReason)
                                : "Asset purchase request");
                    }

                    Map<String, Object> addBody = new HashMap<>();
                    addBody.put("sysparm_quantity", itemQuantity);
                    addBody.put("sysparm_requested_for", reqFor);
                    addBody.put("variables", mergedVars);
                    Map<String, Object> addResponse = restClient.post()
                            .uri(properties.baseUrl() + "/api/sn_sc/servicecatalog/items/" + itemId + "/add_to_cart")
                            .headers(headers -> headers.set("Authorization", authHeader))
                            .contentType(MediaType.APPLICATION_JSON).body(addBody).retrieve()
                            .body(new ParameterizedTypeReference<Map<String, Object>>() {});
                    if (addResponse != null && addResponse.get("result") instanceof Map<?, ?> added && added.get("cart_id") != null)
                        cartId = String.valueOf(added.get("cart_id"));
                }

                Map<String, Object> orderResponse = restClient.post()
                        .uri(properties.baseUrl() + "/api/sn_sc/servicecatalog/cart/submit_order?sysparm_requested_for=" + reqFor)
                        .headers(headers -> headers.set("Authorization", authHeader))
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(Map.of("sysparm_requested_for", reqFor))
                        .retrieve()
                        .body(new ParameterizedTypeReference<Map<String, Object>>() {});
                if (orderResponse == null || !(orderResponse.get("result") instanceof Map<?, ?> order)) {
                    throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "ServiceNow catalog checkout returned an invalid response");
                }

                Map<String, Object> combined = new HashMap<>();
                String requestId = order.get("request_id") == null ? null : String.valueOf(order.get("request_id"));
                Object rawRequestNumber = order.get("request_number") == null ? order.get("number") : order.get("request_number");
                String requestNumber = rawRequestNumber == null ? "" : String.valueOf(rawRequestNumber);
                combined.put("request_sys_id", requestId);
                combined.put("request_number", requestNumber);
                combined.put("number", requestNumber);
                combined.put("sys_id", requestId);
                List<Map<String, Object>> ritms = List.of();
                if (requestId != null) {
                    for (int attempt = 0; attempt < 8; attempt++) {
                        ritms = queryRecords("sc_req_item", "request=" + requestId + "^ORDERBYsys_created_on", 50);
                        if (!ritms.isEmpty()) break;
                        try { Thread.sleep(400L); }
                        catch (InterruptedException ex) {
                            Thread.currentThread().interrupt();
                            break;
                        }
                    }
                }
                String managerSysId = resolveUserManagerSysId(reqFor);
                if (requestId != null) {
                    Map<String, Object> reqPatch = new HashMap<>();
                    reqPatch.put("requested_for", reqFor);
                    if (correlationId != null && !correlationId.isBlank()) {
                        reqPatch.put("correlation_id", correlationId);
                    }
                    updateRecord("sc_request", requestId, reqPatch);
                }
                for (Map<String, Object> ritm : ritms) {
                    if (ritm.get("sys_id") == null) continue;
                    String ritmSysId = String.valueOf(ritm.get("sys_id"));
                    updateRecord("sc_req_item", ritmSysId, Map.of("requested_for", reqFor));
                    if (Boolean.parseBoolean(String.valueOf(payload.getOrDefault("skip_approval", false)))) {
                        autoApproveCatalogItem(ritmSysId, requestId, managerSysId);
                    } else {
                        ensureManualApprovalRecord(ritmSysId, requestId, managerSysId);
                    }
                }
                if (!ritms.isEmpty()) {
                    Map<String, Object> first = ritms.get(0);
                    combined.put("ritm_sys_id", first.get("sys_id"));
                    combined.put("ritm_number", first.get("number"));
                    combined.put("sys_id", first.get("sys_id"));
                }
                return combined;
            } catch (RuntimeException failure) {
                if (cartId != null) {
                    try { restClient.delete().uri(properties.baseUrl() + "/api/sn_sc/servicecatalog/cart/" + cartId + "/empty")
                            .headers(headers -> headers.set("Authorization", authHeader)).retrieve().toBodilessEntity(); }
                    catch (RuntimeException cleanupFailure) { log.warn("Could not empty incomplete ServiceNow cart {}", cartId); }
                }
                throw failure;
            }
        }
    }

    private List<Map<String, Object>> parseCatalogCart(Object rawCart) {
        if (rawCart instanceof List<?> list) return (List<Map<String, Object>>) list;
        if (rawCart instanceof String json && !json.isBlank()) {
            try { return objectMapper.readValue(json, new TypeReference<List<Map<String, Object>>>() {}); }
            catch (Exception ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid cart item data"); }
        }
        return new ArrayList<>();
    }

    private String resolveUserManagerSysId(String userSysId) {
        if (userSysId == null || userSysId.isBlank()) return null;
        try {
            List<Map<String, Object>> users = queryRecords("sys_user", "sys_id=" + userSysId, 1);
            if (!users.isEmpty() && users.get(0).get("manager") instanceof Map<?, ?> mgrRef && mgrRef.get("value") != null) {
                String mgr = String.valueOf(mgrRef.get("value")).trim();
                return mgr.isBlank() ? null : mgr;
            }
        } catch (RuntimeException ex) {
            log.warn("Could not resolve manager for sys_user {}: {}", userSysId, ex.getMessage());
        }
        return null;
    }

    private List<Map<String, Object>> waitForCatalogApprovals(String ritmSysId) {
        List<Map<String, Object>> approvals = List.of();
        for (int attempt = 0; attempt < 12; attempt++) {
            approvals = queryRecords("sysapproval_approver", "sysapproval=" + ritmSysId + "^source_table=sc_req_item", 20);
            if (!approvals.isEmpty()) break;
            try { Thread.sleep(250L); }
            catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                log.warn("Interrupted while waiting for catalog approval rows on {}", ritmSysId);
                break;
            }
        }
        return approvals;
    }

    private void autoApproveCatalogItem(String ritmSysId, String requestSysId) {
        autoApproveCatalogItem(ritmSysId, requestSysId, null);
    }

    private void autoApproveCatalogItem(String ritmSysId, String requestSysId, String managerSysId) {
        // The portal's <$1,000 policy is an explicit automatic approval rule. Resolve any
        // approval rows created by the attached flow so its Wait for Approval action can continue.
        List<Map<String, Object>> approvals = waitForCatalogApprovals(ritmSysId);
        String comment = "Auto-approved under the Northstar catalog policy for requests below $1,000.";
        for (Map<String, Object> approval : approvals) {
            Object approvalId = approval.get("sys_id");
            if (approvalId == null) continue;
            Map<String, Object> patch = new HashMap<>();
            if (!"approved".equalsIgnoreCase(String.valueOf(approval.get("state")))) {
                patch.put("state", "approved");
                patch.put("comments", comment);
            }
            if (managerSysId != null && approval.get("approver") instanceof Map<?, ?> appRef
                    && "6816f79cc0a8016401c5a33be04be441".equals(String.valueOf(appRef.get("value")))) {
                patch.put("approver", managerSysId);
            }
            if (!patch.isEmpty()) {
                updateRecord("sysapproval_approver", String.valueOf(approvalId), patch);
            }
        }
        if (approvals.isEmpty() && managerSysId != null) {
            Map<String, Object> auditApproval = new HashMap<>();
            auditApproval.put("sysapproval", ritmSysId);
            auditApproval.put("document_id", ritmSysId);
            auditApproval.put("source_table", "sc_req_item");
            auditApproval.put("approver", managerSysId);
            auditApproval.put("state", "approved");
            auditApproval.put("comments", comment);
            createRecord("sysapproval_approver", auditApproval);
        }
        updateRecord("sc_req_item", ritmSysId, Map.of("approval", "approved"));
        if (requestSysId != null && !requestSysId.isBlank()) {
            updateRecord("sc_request", requestSysId, Map.of("approval", "approved"));
        }
        log.info("Auto-approved ServiceNow catalog item {} (approvals={})", ritmSysId, approvals.size());
    }

    private void ensureManualApprovalRecord(String ritmSysId, String requestSysId, String managerSysId) {
        List<Map<String, Object>> approvals = waitForCatalogApprovals(ritmSysId);
        if (approvals.isEmpty() && managerSysId != null) {
            Map<String, Object> manualApproval = new HashMap<>();
            manualApproval.put("sysapproval", ritmSysId);
            manualApproval.put("document_id", ritmSysId);
            manualApproval.put("source_table", "sc_req_item");
            manualApproval.put("approver", managerSysId);
            manualApproval.put("state", "requested");
            manualApproval.put("comments", "Pending manual manager approval under the Northstar >=$1,000 policy.");
            createRecord("sysapproval_approver", manualApproval);
        } else {
            for (Map<String, Object> approval : approvals) {
                Object approvalId = approval.get("sys_id");
                if (approvalId != null && managerSysId != null && approval.get("approver") instanceof Map<?, ?> appRef
                        && "6816f79cc0a8016401c5a33be04be441".equals(String.valueOf(appRef.get("value")))) {
                    updateRecord("sysapproval_approver", String.valueOf(approvalId), Map.of("approver", managerSysId));
                }
            }
        }
        updateRecord("sc_req_item", ritmSysId, Map.of("approval", "requested"));
        if (requestSysId != null && !requestSysId.isBlank()) {
            updateRecord("sc_request", requestSysId, Map.of("approval", "requested"));
        }
    }

    /**
     * Records a manual manager approval or rejection decision against the active ServiceNow
     * sysapproval_approver record(s) and synchronizes the parent sc_req_item / sc_request.
     */
    public Map<String, Object> decideApproval(String ritmSysId, boolean approve, String comment) {
        String targetState = approve ? "approved" : "rejected";
        String auditComment = (comment != null && !comment.isBlank())
                ? comment.trim()
                : (approve ? "Approved by manager in Northstar Service Hub." : "Rejected by manager in Northstar Service Hub.");

        List<Map<String, Object>> ritmList = queryRecords("sc_req_item", "sys_id=" + ritmSysId, 1);
        String resolvedRitmSysId = ritmSysId;
        String reqSysId = null;
        if (!ritmList.isEmpty()) {
            if (ritmList.get(0).get("request") instanceof Map<?, ?> reqRef && reqRef.get("value") != null) {
                reqSysId = String.valueOf(reqRef.get("value"));
            }
        } else {
            // Handle case where externalId was stored as sc_request sys_id
            reqSysId = ritmSysId;
            List<Map<String, Object>> byReq = queryRecords("sc_req_item", "request=" + ritmSysId + "^ORDERBYsys_created_on", 10);
            if (!byReq.isEmpty() && byReq.get(0).get("sys_id") != null) {
                resolvedRitmSysId = String.valueOf(byReq.get(0).get("sys_id"));
            }
        }

        List<Map<String, Object>> approvals = new ArrayList<>(
                queryRecords("sysapproval_approver", "sysapproval=" + resolvedRitmSysId + "^source_table=sc_req_item", 20));
        if (reqSysId != null && !reqSysId.isBlank()) {
            approvals.addAll(queryRecords("sysapproval_approver", "sysapproval=" + reqSysId, 20));
        }

        int updatedCount = 0;
        for (Map<String, Object> approval : approvals) {
            Object approvalId = approval.get("sys_id");
            String currentState = String.valueOf(approval.get("state"));
            if (approvalId == null || targetState.equalsIgnoreCase(currentState)) continue;
            if ("cancelled".equalsIgnoreCase(currentState) || "not_required".equalsIgnoreCase(currentState)) continue;
            updateRecord("sysapproval_approver", String.valueOf(approvalId), Map.of(
                    "state", targetState,
                    "comments", auditComment));
            updatedCount++;
        }

        if (reqSysId != null && !reqSysId.isBlank()) {
            if (approve) {
                updateRecord("sc_request", reqSysId, Map.of("approval", "approved"));
            } else {
                updateRecord("sc_request", reqSysId, Map.of(
                        "approval", "rejected",
                        "request_state", "closed_rejected"));
            }
        }

        Map<String, Object> ritmUpdate = new HashMap<>();
        ritmUpdate.put("approval", targetState);
        ritmUpdate.put("work_notes", auditComment);
        if (!approve) {
            ritmUpdate.put("state", "4");
            ritmUpdate.put("stage", "Request Cancelled");
        }
        updateRecord("sc_req_item", resolvedRitmSysId, ritmUpdate);

        // When parent REQ approval completes, the RITM fulfillment flow may spawn a new
        // sysapproval_approver row (e.g., requested) 1-2s later; auto-resolve it so sc_task is created.
        if (approve) {
            for (int attempt = 0; attempt < 8; attempt++) {
                try { Thread.sleep(500L); } catch (InterruptedException ex) { Thread.currentThread().interrupt(); break; }
                List<Map<String, Object>> pendingRitmApps = queryRecords(
                        "sysapproval_approver", "sysapproval=" + resolvedRitmSysId + "^state=requested", 20);
                if (!pendingRitmApps.isEmpty()) {
                    for (Map<String, Object> approval : pendingRitmApps) {
                        Object approvalId = approval.get("sys_id");
                        if (approvalId != null) {
                            updateRecord("sysapproval_approver", String.valueOf(approvalId), Map.of(
                                    "state", "approved",
                                    "comments", auditComment));
                            updatedCount++;
                        }
                    }
                    break;
                }
            }
        }

        Map<String, Object> result = new HashMap<>();
        result.put("ritmSysId", ritmSysId);
        result.put("decision", targetState);
        result.put("approvalsUpdated", updatedCount);
        return result;
    }

    /**
     * Submits a new problem to the ServiceNow Table API.
     */
    public Map<String, Object> createProblem(Map<String, Object> payload) {
        return createRecord("problem", payload);
    }

    /**
     * Submits a new change request to the ServiceNow Table API.
     */
    public Map<String, Object> createChange(Map<String, Object> payload) {
        return createRecord("change_request", payload);
    }

    /**
     * Executes the catalog fetch with up to 4 retry attempts and exponential backoff.
     *
     * <p><b>Purpose:</b> Provides resilience against transient network anomalies and upstream 5xx errors.
     *
     * <p><b>Downstream / Workflow:</b> Repeatedly invokes {@link #fetchCatalog(int)} until successful or retries
     * are exhausted, sleeping with exponential delay between attempts.
     *
     * @param limit Maximum number of records to retrieve.
     * @return List of catalog item maps retrieved from ServiceNow.
     */
    private List<Map<String, Object>> readCatalogWithRetry(int limit) {
        RuntimeException lastFailure = null;
        for (int attempt = 0; attempt < 4; attempt++) {
            try {
                return fetchCatalog(limit);
            } catch (RestClientResponseException exception) {
                if (!exception.getStatusCode().is5xxServerError()) throw exception;
                lastFailure = exception;
            } catch (ResourceAccessException exception) {
                lastFailure = exception;
            }
            if (attempt < 3) {
                try {
                    Thread.sleep(200L << attempt);
                } catch (InterruptedException exception) {
                    Thread.currentThread().interrupt();
                    throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "ServiceNow request was interrupted");
                }
            }
        }
        throw lastFailure == null ? new IllegalStateException("ServiceNow request failed") : lastFailure;
    }

    /**
     * Dispatches an authenticated GET request to the ServiceNow Table API.
     *
     * <p><b>Purpose:</b> Queries the {@code sc_cat_item} table using the most compatible auth strategy:
     * Basic Auth when username+password are configured (required for ServiceNow PDIs where the "unscoped API"
     * restriction blocks OAuth Bearer tokens), falling back to OAuth2 Bearer in production environments.
     *
     * <p><b>Downstream / Workflow:</b> Selects auth strategy via {@link #buildAuthorizationHeader()},
     * issues HTTP GET to the Table API, and extracts the {@code result} list of item maps.
     *
     * @param limit Query record limit.
     * @return List of catalog item attribute maps from the "result" field of the response.
     */
    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> fetchCatalog(int limit) {
        String authHeader = buildAuthorizationHeader();
        Map<String, Object> body = restClient.get()
                .uri(properties.baseUrl() + "/api/now/table/sc_cat_item?sysparm_fields=sys_id,name,short_description,category,active&sysparm_limit=" + limit + "&sysparm_query=active=true")
                .headers(headers -> headers.set("Authorization", authHeader))
                .retrieve()
                .body(new ParameterizedTypeReference<Map<String, Object>>() {});
        if (body == null || !(body.get("result") instanceof List<?> result)) {
            return Collections.emptyList();
        }
        return (List<Map<String, Object>>) result;
    }

    /**
     * Builds the HTTP Authorization header value using the optimal strategy for this environment.
     *
     * <p><b>Purpose:</b> Selects Basic Auth for ServiceNow PDIs (where OAuth Bearer is blocked by the
     * "Access to unscoped API" restriction) or OAuth2 Bearer for production instances with client_credentials enabled.
     *
     * <p><b>Downstream / Workflow:</b> Called by {@link #fetchCatalog(int)} on every request. Basic Auth
     * credentials are Base64-encoded from {@code username:password}. OAuth path calls {@link #acquireToken()}.
     *
     * @return The full "Authorization: ..." header value string.
     */
    private String buildAuthorizationHeader() {
        if (properties.hasPasswordGrant()) {
            // Use Basic Auth for PDI environments — ServiceNow PDIs block Bearer tokens on unscoped REST APIs.
            String credentials = properties.username() + ":" + properties.password();
            String encoded = Base64.getEncoder().encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
            return "Basic " + encoded;
        }
        // Production: use OAuth2 Bearer token (requires client_credentials grant enabled in Application Registry)
        Token token = acquireToken();
        return "Bearer " + token.accessToken();
    }

    /**
     * Obtains an OAuth2 access token via password or client_credentials grant, caching until 30s before expiry.
     *
     * <p><b>Purpose:</b> Manages OAuth2 token lifecycle for production ServiceNow instances.
     * Not used when Basic Auth is active (PDI environments).
     *
     * <p><b>Downstream / Workflow:</b> Checks in-memory cache; if expired, selects the appropriate grant
     * type, POSTs to {@code properties.tokenUri()}, caches the result, and returns it.
     *
     * @return A valid {@link Token} object.
     */
    private synchronized Token acquireToken() {
        Instant now = Instant.now();
        if (cachedToken != null && now.isBefore(tokenExpiresAt.minusSeconds(30))) {
            return cachedToken;
        }
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("client_id", properties.clientId());
        form.add("client_secret", properties.clientSecret());

        if (properties.hasPasswordGrant()) {
            form.add("grant_type", "password");
            form.add("username", properties.username());
            form.add("password", properties.password());
        } else {
            form.add("grant_type", "client_credentials");
        }

        Token token = restClient.post()
                .uri(properties.tokenUri())
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(Token.class);
        if (token == null || token.accessToken() == null || token.accessToken().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "ServiceNow OAuth returned no access token");
        }
        long expiresIn = token.expiresIn() > 0 ? token.expiresIn() : 300;
        cachedToken = token;
        tokenExpiresAt = now.plusSeconds(expiresIn);
        return cachedToken;
    }

    /**
     * Asserts that ServiceNow credentials and URLs are configured.
     *
     * <p><b>Purpose:</b> Fails fast with HTTP 503 if the service has not been supplied with ServiceNow credentials.
     *
     * <p><b>Downstream / Workflow:</b> Evaluated before entering network call pathways.
     */
    private void requireConfiguration() {
        if (!properties.credentialsConfigured()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "ServiceNow integration is not configured");
        }
    }

    /**
     * Data record representing the OAuth2 token payload returned by ServiceNow.
     *
     * <p><b>Purpose:</b> Deserializes the JSON token response containing the access token string, token type, and expiration seconds.
     *
     * <p><b>Downstream / Workflow:</b> Used internally by {@link #acquireToken()} and cached for Bearer authorization headers.
     *
     * @param accessToken The Bearer access token string.
     * @param tokenType The token type (usually "Bearer").
     * @param expiresIn Time to live in seconds.
     */
    public record Token(
            @JsonProperty("access_token") String accessToken,
            @JsonProperty("token_type") String tokenType,
            @JsonProperty("expires_in") long expiresIn) {}
}
