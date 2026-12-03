package com.northstar.request.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Shared workflow policy helper aligning local request validation, routing, and ServiceNow sync
 * with both active ServiceNow Flow Designer workflows:
 * <ul>
 *   <li>{@code Northstar - Service Catalog Request Fulfillment} ({@code 2de5cb8e2fb817107528118a6fa4e345})</li>
 *   <li>{@code North-star: Asset Request Automation} ({@code 8e2298fe2f3c1b107528118a6fa4e306})</li>
 * </ul>
 */
public final class CatalogWorkflowPolicy {

    public static final String FLOW_CATALOG_FULFILLMENT = "Northstar - Service Catalog Request Fulfillment";
    public static final String FLOW_ASSET_REQUEST = "North-star: Asset Request Automation";
    public static final String ASSET_REQUEST_CAT_ITEM_SYS_ID = "f9f7943e2f7c1b107528118a6fa4e3e8";
    /** Default ServiceNow field name tracking Flow 2 Manager Review Gate completion. */
    public static final String DEFAULT_REVIEW_FLAG_FIELD = "u_manager_reviewed";

    public static final Set<String> VALID_ASSET_TYPES = Set.of(
            "laptop", "desktop", "monitor", "keyboard", "mouse", "headset"
    );

    /**
     * Authoritative mapping from Northstar catalog service names (lowercase) to ServiceNow
     * {@code sc_cat_item} 32-character sys_ids so both initial submissions and outage retries
     * always supply a valid catalog item identifier.
     */
    private static final Map<String, String> CATALOG_ITEM_SYS_IDS = Map.ofEntries(
            Map.entry("asset request", ASSET_REQUEST_CAT_ITEM_SYS_ID),
            Map.entry("asset purchase (monitors & peripherals)", "1d7e0b51186a1d001017ed13c02bccd6"),
            Map.entry("purchase an asset", "1d7e0b51186a1d001017ed13c02bccd6"),
            Map.entry("developer workstation & laptop", "774906834fbb4200086eeed18110c737"),
            Map.entry("developer laptop (mac)", "774906834fbb4200086eeed18110c737"),
            Map.entry("standard laptop (lenovo carbon x1)", "04b7e94b4f7b4200086eeed18110c7fd"),
            Map.entry("standard laptop", "04b7e94b4f7b4200086eeed18110c7fd"),
            Map.entry("development laptop (pc - dell xps 13)", "3cecd2350a0a0a6a013a3a35a5e41c07"),
            Map.entry("development laptop (pc)", "3cecd2350a0a0a6a013a3a35a5e41c07"),
            Map.entry("new employee equipment bundle", "8593cdaa2f74d7107528118a6fa4e3d4"),
            Map.entry("macbook air power adapter", "393193e6edd7d100ee518397ffc384fc"),
            Map.entry("lenovo thinkpad power adapter - 135w", "3e91b7ec901b2100772e740ccdbe25c7"),
            Map.entry("google pixel mobile device", "07d8173e9756cd1021983d1e6253af1d"),
            Map.entry("pixel 4a", "07d8173e9756cd1021983d1e6253af1d"),
            Map.entry("telephone extension (ip 560 phone)", "3d18a2e20a0a0a6a011d8f65faee3481"),
            Map.entry("telephone extension", "3d18a2e20a0a0a6a011d8f65faee3481"),
            Map.entry("cloud & database access grant", "039c516237b1300054b6a3549dbe5dfc"),
            Map.entry("access", "039c516237b1300054b6a3549dbe5dfc"),
            Map.entry("vpn & remote access gateway", "8b3ae7fedc1be1004ece5c08239e522b"),
            Map.entry("corp vpn", "8b3ae7fedc1be1004ece5c08239e522b"),
            Map.entry("database access (production & staging)", "c0c5b2db4fbf4200086eeed18110c718"),
            Map.entry("provision a database", "c0c5b2db4fbf4200086eeed18110c718"),
            Map.entry("role delegation & group rights", "01205b180a0a0b3000b6efd641d24b75"),
            Map.entry("request corporate email alias", "0317ba9d47120510f53d37d2846d43bb"),
            Map.entry("request email alias", "0317ba9d47120510f53d37d2846d43bb"),
            Map.entry("password & credential reset", "29a39e830a0a0b27007d1e200ad52253"),
            Map.entry("password reset", "29a39e830a0a0b27007d1e200ad52253"),
            Map.entry("enterprise software license", "8fd1ee7297c2019021983d1e6253af28"),
            Map.entry("standard software installation", "10d69689c611227600ffeba41c664824"),
            Map.entry("install software", "10d69689c611227600ffeba41c664824"),
            Map.entry("adobe acrobat pro license", "0e046da64fc3c2c0960f95bd0210c706"),
            Map.entry("adobe acrobat pro", "0e046da64fc3c2c0960f95bd0210c706"),
            Map.entry("cisco jabber softphone & telephony", "03e7c02c471e0950f53d37d2846d433c"),
            Map.entry("cisco jabber softphone", "03e7c02c471e0950f53d37d2846d433c")
    );

    private static final List<String> FLOW1_AUTO_APPROVED_ITEMS = List.of(
            "macbook air power adapter",
            "lenovo thinkpad power adapter - 135w",
            "password reset",
            "password & credential reset",
            "install software",
            "standard software installation",
            "request email alias",
            "request corporate email alias"
    );

    private CatalogWorkflowPolicy() {}

    public static boolean isAssetRequest(String serviceName) {
        return serviceName != null && "asset request".equalsIgnoreCase(serviceName.trim());
    }

    public static boolean isAssetPurchaseOnly(String serviceName) {
        if (serviceName == null) return false;
        String clean = serviceName.trim().toLowerCase(Locale.ROOT);
        return clean.startsWith("asset purchase") || "purchase an asset".equals(clean);
    }

    public static boolean isAssetWorkflowItem(String serviceName) {
        return isAssetRequest(serviceName) || isAssetPurchaseOnly(serviceName);
    }

    public static String resolveWorkflowName(String serviceName) {
        return isAssetRequest(serviceName) ? FLOW_ASSET_REQUEST : FLOW_CATALOG_FULFILLMENT;
    }

    /**
     * Checks whether a submitted request qualifies for policy auto-approval under Flow 1
     * (named auto-approved items or Asset Purchase under $1,000 USD).
     */
    public static boolean isAutoApproved(String serviceName, Map<String, String> fields) {
        if (serviceName == null) return false;
        String clean = serviceName.trim().toLowerCase(Locale.ROOT);
        if (FLOW1_AUTO_APPROVED_ITEMS.contains(clean)) {
            return true;
        }
        if (isAssetPurchaseOnly(serviceName) && fields != null) {
            try {
                String budget = fields.get("estimatedBudget");
                return budget != null && new BigDecimal(budget.trim()).compareTo(new BigDecimal("1000")) < 0;
            } catch (NumberFormatException ignored) {
                return false;
            }
        }
        return false;
    }

    /**
     * Resolves the Flow 1 companion approval group paired with {@code requested_for.manager}.
     */
    public static String resolveApproverGroup(String serviceName) {
        if (serviceName == null) return "Northstar - Management & Administration";
        String clean = serviceName.trim().toLowerCase(Locale.ROOT);
        if (clean.contains("database")) return "Database";
        if (clean.contains("vpn")) return "IT Securities";
        if (clean.contains("role delegation")) return "Identity & Access Admin";
        if ("access".equals(clean) || clean.contains("cloud")) return "Datacenter Engineering";
        return "Northstar - Management & Administration";
    }

    /**
     * Resolves the fulfillment assignment group from Flow 1 steps [31]-[40] and Flow 2 step [17].
     */
    public static String resolveFulfillmentGroup(String serviceName) {
        if (serviceName == null) return "Northstar - Service Desk";
        String clean = serviceName.trim().toLowerCase(Locale.ROOT);
        if (isAssetWorkflowItem(serviceName)
                || clean.contains("laptop")
                || clean.contains("workstation")
                || clean.contains("power adapter")
                || clean.contains("pixel")
                || clean.contains("telephone")
                || clean.contains("equipment bundle")
                || clean.contains("headset")) {
            return "Asset Support Team";
        }
        if ("access".equals(clean) || clean.contains("database") || clean.contains("cloud")) {
            return "Database";
        }
        if (clean.contains("vpn") || clean.contains("role delegation")) {
            return "IT Securities";
        }
        if (clean.contains("install software")
                || clean.contains("software installation")
                || clean.contains("adobe")
                || clean.contains("cisco jabber")
                || clean.contains("email alias")
                || clean.contains("software")) {
            return "Software";
        }
        return "Northstar - Service Desk";
    }

    /**
     * Populates workflow routing metadata into local {@code fieldsJson} state so the UI can display
     * flow attribution, approval group, fulfillment assignment group, and current gate.
     */
    public static void populateWorkflowMetadata(
            Map<String, String> fields,
            String serviceName,
            String workflowStage,
            String assignmentOverride,
            boolean autoApproved) {
        if (fields == null) return;
        fields.put("workflowName", resolveWorkflowName(serviceName));
        fields.put("workflowApproverGroup", resolveApproverGroup(serviceName));
        fields.put("workflowFulfillmentGroup", resolveFulfillmentGroup(serviceName));
        fields.put("workflowAutoApproved", String.valueOf(autoApproved));
        if (workflowStage != null && !workflowStage.isBlank()) {
            fields.put("workflowStage", workflowStage);
        }
        if (assignmentOverride != null && !assignmentOverride.isBlank()) {
            fields.put("workflowAssignment", assignmentOverride);
        } else {
            fields.remove("workflowAssignment");
        }
    }

    /**
     * Enriches ServiceNow REST payload variables so both Flow 1 and Flow 2 scripts read expected variable names.
     */
    public static void enrichServiceNowVariables(String serviceName, Map<String, String> fields, Map<String, Object> variablesOut) {
        if (fields == null || variablesOut == null) return;
        String empId = firstNonBlank(fields.get("employee_id"), fields.get("employeeId"));
        String empName = firstNonBlank(fields.get("employee_name"), fields.get("employeeName"), fields.get("requesterName"));
        String dept = firstNonBlank(fields.get("department"));
        String assetType = normalizeAssetType(firstNonBlank(fields.get("asset_type"), fields.get("assetType"), fields.get("assetCategory")));
        String assetModel = firstNonBlank(fields.get("asset_model"), fields.get("assetModel"));
        String justification = firstNonBlank(fields.get("business_justification"), fields.get("businessJustification"),
                fields.get("reason"), fields.get("justification"));
        String requiredDate = firstNonBlank(fields.get("required_date"), fields.get("requiredDate"), fields.get("neededBy"));

        if (empId != null) variablesOut.put("employee_id", empId);
        if (empName != null) variablesOut.put("employee_name", empName);
        if (dept != null) variablesOut.put("department", dept);
        if (assetType != null) variablesOut.put("asset_type", assetType);
        if (assetModel != null) variablesOut.put("asset_model", assetModel);
        if (justification != null) variablesOut.put("business_justification", justification);
        if (requiredDate != null) variablesOut.put("required_date", requiredDate);

        String existingCatItem = fields.get("cat_item");
        if (existingCatItem == null || existingCatItem.isBlank()) {
            String resolvedCatItem = resolveCatalogItemSysId(serviceName);
            if (resolvedCatItem != null) {
                fields.put("cat_item", resolvedCatItem);
            }
        }
    }

    /**
     * Resolves a ServiceNow {@code sc_cat_item} 32-char sys_id for the given catalog service name,
     * falling back gracefully for partial/variant labels.
     */
    public static String resolveCatalogItemSysId(String serviceName) {
        if (serviceName == null || serviceName.isBlank()) {
            return null;
        }
        String clean = serviceName.trim().toLowerCase(Locale.ROOT);
        String exact = CATALOG_ITEM_SYS_IDS.get(clean);
        if (exact != null) {
            return exact;
        }
        if (clean.contains("development laptop")) return "3cecd2350a0a0a6a013a3a35a5e41c07";
        if (clean.contains("developer workstation") || clean.contains("developer laptop")) return "774906834fbb4200086eeed18110c737";
        if (clean.contains("standard laptop")) return "04b7e94b4f7b4200086eeed18110c7fd";
        if (clean.contains("database access")) return "c0c5b2db4fbf4200086eeed18110c718";
        if (clean.contains("vpn")) return "8b3ae7fedc1be1004ece5c08239e522b";
        if (clean.contains("password")) return "29a39e830a0a0b27007d1e200ad52253";
        if (clean.contains("software installation") || clean.contains("install software")) return "10d69689c611227600ffeba41c664824";
        if (clean.contains("adobe")) return "0e046da64fc3c2c0960f95bd0210c706";
        if (clean.contains("cisco jabber")) return "03e7c02c471e0950f53d37d2846d433c";
        if (clean.contains("email alias")) return "0317ba9d47120510f53d37d2846d43bb";
        if (clean.contains("telephone extension")) return "3d18a2e20a0a0a6a011d8f65faee3481";
        return null;
    }

    /**
     * Initializes the ServiceNow Manager Review Gate flag on outbound request creation payloads
     * when applicable (Flow 2 Asset Request defaults to unreviewed {@code false}).
     */
    public static void applyInitialReviewFlag(
            String serviceName,
            Map<String, String> fields,
            Map<String, Object> snPayload,
            String reviewFlagField) {
        if (reviewFlagField == null || reviewFlagField.isBlank()) return;
        String fieldName = reviewFlagField.trim();
        if (isAssetRequest(serviceName)) {
            boolean reviewed = fields != null && "true".equalsIgnoreCase(fields.get(fieldName));
            if (fields != null) {
                fields.putIfAbsent(fieldName, String.valueOf(reviewed));
            }
            if (snPayload != null) {
                snPayload.put(fieldName, reviewed);
            }
        }
    }

    public static String normalizeAssetType(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String trimmed = raw.trim();
        for (String candidate : List.of("Laptop", "Desktop", "Monitor", "Keyboard", "Mouse", "Headset")) {
            if (candidate.equalsIgnoreCase(trimmed)) return candidate;
        }
        return trimmed;
    }

    public static boolean isValidAssetType(String raw) {
        return raw != null && VALID_ASSET_TYPES.contains(raw.trim().toLowerCase(Locale.ROOT));
    }

    public static boolean isNotPastDate(String isoDate) {
        LocalDate parsed = LocalDate.parse(isoDate.trim());
        return !parsed.isBefore(LocalDate.now());
    }

    public static String firstNonBlank(String... values) {
        if (values == null) return null;
        for (String v : values) {
            if (v != null && !v.isBlank()) return v.trim();
        }
        return null;
    }
}
