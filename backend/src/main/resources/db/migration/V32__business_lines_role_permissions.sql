-- =============================================================================
-- V32 – Assign BUSINESS_LINES permissions to roles
-- =============================================================================

-- Gerencial (role 1): all BL permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 1, id FROM permissions WHERE code = 'BUSINESS_LINES_VIEW';
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 1, id FROM permissions WHERE code = 'BUSINESS_LINES_CREATE';
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 1, id FROM permissions WHERE code = 'BUSINESS_LINES_EDIT';
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 1, id FROM permissions WHERE code = 'BUSINESS_LINES_DELETE';

-- Administrativo (role 2): all BL permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 2, id FROM permissions WHERE code = 'BUSINESS_LINES_VIEW';
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 2, id FROM permissions WHERE code = 'BUSINESS_LINES_CREATE';
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 2, id FROM permissions WHERE code = 'BUSINESS_LINES_EDIT';
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 2, id FROM permissions WHERE code = 'BUSINESS_LINES_DELETE';

-- Auxiliar (role 3): view only
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 3, id FROM permissions WHERE code = 'BUSINESS_LINES_VIEW';
