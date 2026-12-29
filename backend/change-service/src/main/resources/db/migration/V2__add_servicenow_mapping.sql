ALTER TABLE change_requests
    ADD COLUMN servicenow_sys_id VARCHAR(32) NULL,
    ADD COLUMN servicenow_sync_status VARCHAR(24) NULL,
    ADD COLUMN servicenow_sync_error TEXT NULL,
    ADD UNIQUE KEY uq_change_requests_servicenow_sys_id (servicenow_sys_id);
