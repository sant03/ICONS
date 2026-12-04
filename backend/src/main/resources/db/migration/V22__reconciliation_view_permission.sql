-- =============================================================================
-- V22 – Add RECONCILIATION_VIEW permission for non-delivery roles
-- =============================================================================

INSERT INTO permissions (code, description) VALUES ('RECONCILIATION_VIEW', 'Ver conciliación y arqueo de caja');

-- Gerencial (role 1)
INSERT INTO role_permissions (role_id, permission_id)
SELECT 1, id FROM permissions WHERE code = 'RECONCILIATION_VIEW';

-- Administrativo (role 2)
INSERT INTO role_permissions (role_id, permission_id)
SELECT 2, id FROM permissions WHERE code = 'RECONCILIATION_VIEW';

-- Auxiliar (role 3)
INSERT INTO role_permissions (role_id, permission_id)
SELECT 3, id FROM permissions WHERE code = 'RECONCILIATION_VIEW';
