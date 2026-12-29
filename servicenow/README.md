# ServiceNow Instance Backup (Secret-Free)

Backup of the custom Northstar artifacts deployed on `https://dev530722.service-now.com` (captured `2026-12-29`).

- `script-includes/NorthstarJwtVerifier.js` — pure-JS HS256 JWT verifier (fails closed; no admin impersonation)
- `script-includes/NorthstarItsmApiHelper.js` — ACL-preserving (`GlideRecordSecure`) handler for `northstar_itsm` (25 operations) and `northstar_problem` (1 operation), including `sn_sc.CartJS` catalog checkout and `REQ` + `RITM` approval visibility
- `api-manifest.json` — `sys_id`s and metadata for the ACL, non-secret `sys_properties`, Scripted REST APIs/operations, 8 Flow Designer flows, functional groups, change models, custom fields, and business rules

**No secrets are stored here.** After restoring to a fresh ServiceNow PDI, set `northstar.jwt.secret` manually in `sys_properties` (`is_private=true`, `read_roles=admin`, `write_roles=admin`) to match `JWT_SIGNING_SECRET` in `backend/.env`.
