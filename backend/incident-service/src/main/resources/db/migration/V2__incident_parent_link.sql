ALTER TABLE incidents ADD COLUMN parent_incident_id BINARY(16) NULL;
CREATE INDEX idx_incident_parent ON incidents (parent_incident_id);
