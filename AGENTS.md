# AGENTS.md — Northstar ITSM Platform & ServiceNow PDI Migration Guide

This file provides repository context, architectural contracts, and operational instructions for agents working on **Northstar Bank Service Hub** (`d:\capstone`), with a primary focus on **rebuilding and automating everything on a fresh ServiceNow Personal Developer Instance (PDI)**.

> **Active Target ServiceNow PDI**:
> - **Base URL**: `https://dev530722.service-now.com`
> - **Instance Link**: https://dev530722.service-now.com/now/nav/ui/classic/params/target/ui_page.do%3Fsys_id%3D878503e08311131001e0b9c6feaad34b
> - *(Store username, password, and OAuth client credentials only in `backend/.env` — never commit secrets here.)*

---

## 1. Project Overview & Architecture

Northstar ITSM is a full-stack IT Service Management platform connecting a React portal to a Spring Boot microservices backend and a live ServiceNow Cloud PDI.

- **Frontend**: React 19, TypeScript, Material UI, React Router 7, Vite (`frontend/`). No Redux.
  - Primary local dev URL: `http://localhost:5173` (Docker Nginx: `http://localhost:3001`).
  - API base path: `/api` (proxied to API Gateway `http://localhost:7777`).
- **Backend**: Java 25, Spring Boot 4.1.1, Spring Cloud 2025.1.4 (`backend/`).
  - **Service Registry (Eureka)**: port `8761` (Docker host `8762`).
  - **API Gateway**: port `8080` (Docker host `7777`) — validates HS256 JWT, strips `/api` for `/api/integration/**`, forwards verified identity.
  - **Auth Service** (`northstar_auth`): port `8088` — users, BCrypt passwords, reporting hierarchy, org groups, HS256 JWT issuance, ServiceNow user sync.
  - **Catalog Service** (Redis cache): port `8081` (Docker host `18081`) — caches `sc_cat_item` projection (5-minute TTL).
  - **Request Service** (`northstar_request_service`, RabbitMQ outbox): port `8082` (Docker host `18082`) — catalog requests & approvals.
  - **Incident Service** (`northstar_incident_service`): port `8087`.
  - **Problem Service** (`problem_db`): port `8089`.
  - **Change Service** (`change_management`): port `8091`.
  - **ServiceNow Integration** (egress boundary): internal port `8089` (Docker host `18089`) — sole authorized outbound client to ServiceNow REST APIs.
- **Infrastructure**: MySQL 8.0 (`3307`), Redis 7 (`6380`), RabbitMQ 3 (`5673` / mgmt `15673`).

> **Note on Auth Strategy**: ServiceNow PDIs block Bearer tokens on unscoped Table APIs. `ServiceNowApiClient` automatically uses **Basic Auth** when `SERVICENOW_USERNAME` and `SERVICENOW_PASSWORD` are set, and OAuth2 `client_credentials` otherwise. Always store real credentials only in `backend/.env` (never commit secrets).

---

## 2. ServiceNow PDI Rebuild Strategy (Scripted vs. Manual)

When migrating to a fresh ServiceNow PDI, split the work cleanly:

### Automate via Scripting (Table API / Python / PowerShell)
Run idempotent scripts against the new PDI using Basic Auth:
1. **Groups (`sys_user_group`) & Roles (`sys_user_role`, `sys_group_has_role`)** — see Section 3.
2. **Users (`sys_user`), Group Memberships (`sys_user_grmember`), & Reporting Managers (`sys_user.manager`)** — see Section 3.
3. **Custom Fields (`sys_dictionary`)**:
   - `change_request.u_cab_status` (String / Choice: `Pending`, `Approved`, `Rejected`).
   - `incident.u_problem_id` (Reference → `problem`).
4. **Business Rules (`sys_script`)**:
   - `Northstar Sync Approval to Stage` on `sc_req_item` (`before` insert/update, `active=true`, `advanced=true`):
     ```javascript
     (function executeRule(current, previous) {
       if (current.approval == 'approved') {
         current.stage = 'fulfillment';
         if (current.state == 1) current.state = 2;
       } else if (current.approval == 'rejected') {
         current.stage = 'Request Cancelled';
         current.state = 4;
       }
     })(current, previous);
     ```
5. **Catalog Binding (`sc_cat_item.flow_designer_flow`)** — bind active catalog items to the new **Workflow #1** `sys_id` after Flow Designer publication.
6. **Scripted REST APIs (`sys_ws_definition`, `sys_ws_operation`)** — see Section 4 (can be scripted via Table API or created in Studio/UI).
7. **Seed / Demo Records** — sample `sc_request`, `sc_req_item`, `incident`, `problem`, `change_request`, and `sysapproval_approver` rows via `scratch/` scripts or `seed-data.ps1`.

### Build Manually in Flow Designer UI
ServiceNow Flow Designer stores compiled flow logic, triggers, actions, and published snapshots across protected internal tables (`sys_hub_flow`, `sys_hub_flow_version`, `sys_hub_action_instance`, `sys_hub_trigger_instance`). Creating a row in `sys_hub_flow` via REST alone does **not** build an executable trigger/action graph. Build and **Publish/Activate** all **8 flows** in Flow Designer UI using **`ServiceNow_8_Workflows_Setup_Guide.pdf`**.

---

## 3. Users, Roles, Groups & Hierarchy

### Portal Roles (`PortalRole.java`)
- `EMPLOYEE` — standard self-service requester.
- `MANAGER` — reporting-hierarchy manager; eligible approver; can raise Change Requests.
- `MANAGER_ADMIN` — full administrative & managerial privileges.

### Organizational Groups (`OrganizationalGroup.java` & `UserProxyController.java`)
Create these in `sys_user_group` and update `GROUP_SYS_IDS` in `UserProxyController.java`:
- `COMPANY_INFRASTRUCTURE`
- `CORPORATE`
- `GENERAL`
- `MANAGEMENT`

### Functional Support & Approval Groups (`setup_groups_and_roles.py`)
Create these in `sys_user_group`, assign the `itil` role via `sys_group_has_role`, and add group members (including `admin`):

| Group Name | Purpose | Default Lead / Username |
|---|---|---|
| `Service Desk Tier 1` | L1 incident triage & employee assistance | `aarav` (Aarav Sharma) |
| `Identity & Access Admin` | Access provisioning & role delegation | — |
| `Network Operations Lead` | Network, VPN, SSL, routing ops | `rohan` (Rohan Mehta) |
| `Hardware Support Specialist` | Hardware provisioning, repair, ATM/device ops | `daniel` (Daniel Hayes) |
| `Core Banking DBA` | Transactional ledger & database ops | `neha` (Neha Kulkarni) |
| `CAB Approval` | Change Advisory Board approval committee | `sanchit`, `sravanthi` |
| `Problem Analyzers` | RCA investigation & KEDB curation | — |

### Standard Seeded Users (`02-seed-users.sql`, `seed-data.ps1`, `IncidentProxyController.java`)
| Username | Full Name | Email | Portal Role | Dept / Org Group |
|---|---|---|---|---|
| `yashasvi` | Yashasvi | `admin@northstar.local` | `MANAGER_ADMIN` | IT / Management (`EMP-00001`) |
| `sarah.jenkins` / `sarah` | Sarah Jenkins | `sarah.jenkins@northstar.local` | `MANAGER_ADMIN` | IT / `COMPANY_INFRASTRUCTURE` (`EMP-10002`) |
| `neha` | Neha Kulkarni | `core.dba@northstar.local` | `MANAGER_ADMIN` | IT / Core Banking DBA |
| `alex.rivera` / `alex` | Alex Rivera | `alex.rivera@northstar.local` | `MANAGER` | `SOFTWARE_ENGINEERING` / `COMPANY_INFRASTRUCTURE` (`EMP-10001`) |
| `aarav` | Aarav Sharma | — | `MANAGER` | Service Desk Tier 1 |
| `rohan` | Rohan Mehta | — | `MANAGER` | Network Operations Lead |
| `daniel` | Daniel Hayes | — | `MANAGER` | Hardware Support Specialist |
| `sanchit` | Sanchit CAB | — | `MANAGER` | CAB Approval (designated CAB approver) |
| `sravanthi` | Sravanthi CAB | — | `MANAGER` | CAB Approval (designated CAB approver) |
| `elena.rostova` | Elena Rostova | `elena.rostova@northstar.local` | `EMPLOYEE` | `CUSTOMER_SUPPORT` / `COMPANY_INFRASTRUCTURE` (`EMP-10003`) |
| `david.kim` | David Kim | `david.kim@northstar.local` | `EMPLOYEE` | `FINANCE` / `CORPORATE` (`EMP-10004`) |
| `priya.patel` | Priya Patel | `priya.patel@northstar.local` | `EMPLOYEE` | `HUMAN_RESOURCES` / `GENERAL` (`EMP-10005`) |
| `marcus.vance` | Marcus Vance | `marcus.vance@northstar.local` | `EMPLOYEE` | `OPERATIONS` / `COMPANY_INFRASTRUCTURE` (`EMP-10006`) |
| `emily` | Emily Watson | `emily.watson@northstar.local` | `EMPLOYEE` | IT |

> **Required ServiceNow Roles**: `itil`, `admin`, `sn_change_write`, `sn_problem_write`, `catalog`.
> **Note**: `UserProxyController.java` derives roles from `sys_user_grmember` + `sys_group_has_role` on login. Special group-name mappings in `ServiceNowApiClient.getUserIdentity`: `Employee Group`→`EMPLOYEE`, `Manager Group`→`MANAGER`, `ITSM Team`→`ITSM_ANALYST`, `ITSM Management`→`ITSM_MANAGER`, `Asset Management Team`→`ASSET_MANAGER`, `Asset Support Team`→`ASSET_TECHNICIAN`, `Change Management Team`→`CHANGE_MANAGER`, `System Administration Team`→`ADMIN`.

---

## 4. Required ServiceNow Scripted REST APIs

`ServiceNowApiClient.java` invokes two Scripted REST APIs on the PDI. When migrating to a new PDI, recreate both APIs and update the vendor namespace prefix (currently `1579495`) in `ServiceNowApiClient.java`.

### Common Security Contract (All Endpoints)
- **Header**: `X-Northstar-JWT` containing the caller's HS256 JWT issued by `auth-service` (`issuer: northstar-auth`, `audience: northstar-portal`).
- **Behavior**: Verify JWT signature/expiry using the shared secret, resolve the caller's `sys_user`, impersonate/run under caller context so ACLs apply and `sys_created_by` / `opened_by` / `caller_id` / `requested_for` reflect the real user.
- **Response envelope**: Standard ServiceNow `{ "result": ... }`.

### API 1: Northstar Unified ITSM API
**Base Path**: `/api/<scope>/northstar_itsm` (legacy: `/api/1579495/northstar_itsm`)

| Method | Relative Path | Purpose |
|---|---|---|
| `GET` | `/stats` | Aggregate active KPIs (`openIncidents`, `p1Incidents`, `activeRequests`, `totalChanges`, `pendingApprovals`, `activeProblems`) scoped by ACLs |
| `GET` | `/requests?limit={n}` | List `sc_req_item` records |
| `POST` | `/requests` | Submit catalog request (`sc_request` + `sc_req_item`) under caller identity |
| `GET` | `/requests/{sysId}` | Get single `sc_req_item` / `sc_request` |
| `PATCH` | `/requests/{sysId}` | Update `sc_req_item` (e.g., approval, state, work_notes) |
| `GET` | `/incidents?limit={n}` | List `incident` records |
| `POST` | `/incidents` | Create `incident` under caller identity (triggers Flow #2) |
| `GET` | `/incidents/{sysId}` | Get single `incident` |
| `GET` | `/incidents/{sysId}/lifecycle` | Bundle: incident + journal (`work_notes`, `comments`) + `sys_flow_context` |
| `POST` | `/incidents/{sysId}/comments` | Post comment/work note (`{ "comment", "internal" }`) |
| `POST` | `/incidents/{sysId}/transition` | State transition (`1,2,3,6,7,8`), `close_code`, `close_notes`, `work_notes` (state `6` triggers Flow #3) |
| `PATCH` | `/incidents/{sysId}` | Update `incident` fields |
| `GET` | `/problems?limit={n}` | List `problem` records |
| `POST` | `/problems` | Create `problem` under caller identity (triggers Flow #5) |
| `GET` | `/problems/{sysId}` | Get single `problem` |
| `GET` | `/problems/{sysId}/lifecycle` | Bundle: problem + linked incidents (`u_problem_id`) + linked `change_request` (`rfc`) + journal + `sys_flow_context` |
| `POST` | `/problems/{sysId}/comments` | Post work note/comment (`{ "comment", "internal" }`) |
| `POST` | `/problems/{sysId}/link-incident` | Link incident via `incident.u_problem_id` (`{ "incidentSysId" }`) |
| `GET` | `/changes?limit={n}` | List `change_request` records |
| `POST` | `/changes` | Create `change_request` under Manager/Admin identity (`chg_model` mapped per type; triggers Flow #8) |
| `GET` | `/changes/{sysId}` | Get single `change_request` |
| `GET` | `/changes/{sysId}/lifecycle` | Bundle: change + `sysapproval_approver` rows + journal + `sys_flow_context` |
| `POST` | `/changes/{sysId}/approvals/{approvalSysId}/decision` | Approve/reject CAB approval (`{ "decision": "approved\|rejected", "comments" }`) |
| `POST` | `/changes/{sysId}/transition` | Progress post-CAB state (`-2,-1,0,3,4`) or post work note (`targetState: "note"`) |
| `PATCH` | `/changes/{sysId}` | Update `change_request` fields |

### API 2: Northstar Problem Lifecycle API
**Base Path**: `/api/<scope>/northstar_problem` (legacy: `/api/1579495/northstar_problem`)

| Method | Relative Path | Purpose |
|---|---|---|
| `POST` | `/{sysId}/transition` | Transition `problem` state (`101→102→103→104→106→107`) honoring ServiceNow `ProblemModel`, Data Policies (`assigned_to` required for `102+`), and ACLs; accepts `cause_notes`, `fix_notes`, `workaround`, `resolution_code` (`fix_applied`, `risk_accepted`, `canceled`, `duplicate`), `known_error`, `work_notes`. |

---

## 5. The 8 ServiceNow Flow Designer Workflows

See **`ServiceNow_8_Workflows_Setup_Guide.pdf`** for full step-by-step build instructions.

| # | Flow Name | Table | PDI `sys_id` | Where Referenced in Code |
|---|---|---|---|---|
| 1 | Northstar - Service Catalog Request Fulfillment | `sc_req_item` | `ab8e4efb8355d75001e0b9c6feaad3b2` | `CatalogWorkflowPolicy.java`, `scratch/bind_catalog_items.py`, `bind_all_catalog.py` |
| 2 | Northstar - Automated Incident Triage & Routing | `incident` | `4d7481fb831d975001e0b9c6feaad34c` | `IncidentProxyController.java`, `IncidentLifecycleCard.tsx` |
| 3 | Auto-Close Resolved Incident | `incident` | `fecb5db783dd975001e0b9c6feaad3f6` | `IncidentProxyController.java`, `IncidentLifecycleCard.tsx` |
| 4 | Auto-Create & Link Problem | `incident` → `problem` | `b6a8c1f3835d975001e0b9c6feaad3bd` | `IncidentLifecycleCard.tsx`, `ProblemLifecycleDialog.tsx` |
| 5 | Northstar - Problem Investigation & Root Cause | `problem` | `c09e453f835d975001e0b9c6feaad34b` | `ProblemProxyController.java`, `ProblemLifecycleDialog.tsx` |
| 6 | Auto-Resolve Incidents from Fixed Problem | `problem` → `incident` | `63ff0df3839d975001e0b9c6feaad30d` | `ProblemProxyController.java`, `ProblemLifecycleDialog.tsx` |
| 7 | Create Normal Change from Problem Fix | `problem` → `change_request` | `0cc449fb831d975001e0b9c6feaad3b1` | `ProblemProxyController.java`, `ProblemLifecycleDialog.tsx` |
| 8 | Northstar - Change Request CAB Approval Workflow | `change_request` | `51f941f3835d975001e0b9c6feaad34d` | `ChangeProxyController.java` |

---

## 6. Hardcoded PDI Values to Update After Migration

When pointing `backend/.env` at a new ServiceNow PDI, search and replace all legacy `sys_id`s and scope prefixes:
1. `backend/.env`: `SERVICENOW_BASE_URL`, `SERVICENOW_CLIENT_ID`, `SERVICENOW_CLIENT_SECRET`, `SERVICENOW_TOKEN_URI`, `SERVICENOW_USERNAME`, `SERVICENOW_PASSWORD`.
2. `backend/servicenow-integration/src/main/java/com/northstar/integration/client/ServiceNowApiClient.java`:
   - Scope prefix `/api/1579495/northstar_itsm` and `/api/1579495/northstar_problem`
   - Change model IDs (`chg_model`): Standard, Normal, Emergency (check `chg_model` table on the new PDI; OOTB IDs usually match).
3. `backend/servicenow-integration/src/main/java/com/northstar/integration/controller/UserProxyController.java`: `GROUP_SYS_IDS`.
4. `backend/servicenow-integration/src/main/java/com/northstar/integration/controller/IncidentProxyController.java`: Flow IDs (#2, #3) and `UNASSIGNED_GROUP_LEAD_USERNAMES` group `sys_id`s.
5. `backend/servicenow-integration/src/main/java/com/northstar/integration/controller/ProblemProxyController.java`: Flow IDs (#5, #6, #7) and `DEFAULT_ASSIGNEE_SYS_ID`.
6. `backend/servicenow-integration/src/main/java/com/northstar/integration/controller/ChangeProxyController.java`: Flow ID (#8) and `CATEGORY_ASSIGNMENT_GROUPS`.
7. `frontend/src/livento/IncidentLifecycleCard.tsx`: `KNOWN_FLOW_NAMES` (#2, #3, #4).
8. `frontend/src/livento/ProblemLifecycleDialog.tsx`: `KNOWN_PROBLEM_FLOWS` (#5, #6, #7).
9. `frontend/src/livento/LiventoServiceNowView.tsx`: Display instance URL string.

---

## 7. Key Status & State Mappings

Reference: `backend/servicenow-integration/src/main/java/com/northstar/integration/mapping/ServiceNowStatusMapping.java`

- **Incident (`incident.state`)**: `1`=New, `2`=In Progress, `3`=On Hold, `6`=Resolved, `7`=Closed, `8`=Canceled.
- **Problem (`problem.state`)**: `101`=New, `102`=Assess, `103`=Root Cause Analysis, `104`=Fix in Progress, `106`=Resolved, `107`=Closed.
- **Change (`change_request.state`)**: `-2`=Scheduled, `-1`=Implement, `0`=Review, `3`=Closed, `4`=Canceled.
- **RITM (`sc_req_item.state`)**: `1`=Open (`PENDING_APPROVAL`), `2`=Work in Progress (`IN_PROGRESS`), `3`=Closed Complete (`COMPLETED`), `4`=Closed Incomplete (`REJECTED`), `7/8`=Skipped/Cancelled.
- **RITM (`sc_req_item.stage`)**: Read-only workflow field — updated by the `Northstar Sync Approval to Stage` Business Rule when `approval` changes.

---

## 8. Build, Run & Agent Conventions

- **Local backend build** (skip Docker Maven rebuilds on low RAM):
  ```powershell
  cd d:\capstone\backend\<module>
  mvn clean package -DskipTests
  docker cp target\<module>-0.1.0-SNAPSHOT.jar itsm-<module>:/app/app.jar
  docker restart itsm-<module>
  ```
- **Local frontend build & deploy**:
  ```powershell
  cd d:\capstone\frontend
  npm run build
  docker cp dist\. itsm-frontend:/usr/share/nginx/html/
  docker exec itsm-frontend nginx -s reload
  ```
- **Verify endpoints**: Gateway `http://localhost:7777/actuator/health`, Frontend `http://localhost:3001`.
- **Testing**: `npm test` in `frontend/`, `mvn -B verify` in `backend/`.
- **Security**: Never commit `backend/.env`, plaintext passwords, JWT secrets, or ServiceNow credentials.
- **Idempotency**: Always deduplicate users by `email`/`user_name`/`employee_number`, groups by `name`, and tickets by `correlation_id`.
- **Scratch scripts**: Put one-off scripts in `scratch/` (already gitignored).
