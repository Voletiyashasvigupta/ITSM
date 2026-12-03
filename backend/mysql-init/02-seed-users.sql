-- Seed sample managers and employees with first-name usernames if not already present
USE northstar_auth;

INSERT INTO portal_users (id, active, created_at, department, email, full_name, username, password_hash, role)
SELECT UUID_TO_BIN(UUID()), 1, NOW(6), 'IT', 'sarah.jenkins@northstar.local', 'Sarah Jenkins', 'sarah', '$2a$12$V.9iGqJra/YUfopM7R0VEu6FH8l7vLArj.p8zKA6pWYxZ0LN9oOR2', 'MANAGER'
WHERE NOT EXISTS (SELECT 1 FROM portal_users WHERE email = 'sarah.jenkins@northstar.local');

INSERT INTO portal_users (id, active, created_at, department, email, full_name, username, password_hash, role)
SELECT UUID_TO_BIN(UUID()), 1, NOW(6), 'IT', 'core.dba@northstar.local', 'Neha Kulkarni', 'neha', '$2a$12$V.9iGqJra/YUfopM7R0VEu6FH8l7vLArj.p8zKA6pWYxZ0LN9oOR2', 'MANAGER_ADMIN'
WHERE NOT EXISTS (SELECT 1 FROM portal_users WHERE email = 'core.dba@northstar.local');

INSERT INTO portal_users (id, active, created_at, department, email, full_name, username, password_hash, role)
SELECT UUID_TO_BIN(UUID()), 1, NOW(6), 'SOFTWARE_ENGINEERING', 'alex.rivera@northstar.local', 'Alex Rivera', 'alex', '$2a$12$V.9iGqJra/YUfopM7R0VEu6FH8l7vLArj.p8zKA6pWYxZ0LN9oOR2', 'EMPLOYEE'
WHERE NOT EXISTS (SELECT 1 FROM portal_users WHERE email = 'alex.rivera@northstar.local');

INSERT INTO portal_users (id, active, created_at, department, email, full_name, username, password_hash, role)
SELECT UUID_TO_BIN(UUID()), 1, NOW(6), 'IT', 'emily.watson@northstar.local', 'Emily Watson', 'emily', '$2a$12$V.9iGqJra/YUfopM7R0VEu6FH8l7vLArj.p8zKA6pWYxZ0LN9oOR2', 'EMPLOYEE'
WHERE NOT EXISTS (SELECT 1 FROM portal_users WHERE email = 'emily.watson@northstar.local');
