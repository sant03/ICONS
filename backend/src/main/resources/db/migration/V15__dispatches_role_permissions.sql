-- =============================================================================
-- V15 – Ajuste de permisos de despachos por rol
-- =============================================================================

-- Auxiliar: puede crear y asignar despachos (ya tiene DISPATCH_VIEW y DRIVER_VIEW)
INSERT INTO role_permissions (role_id, permission_id)
SELECT 3, id FROM permissions WHERE code = 'DISPATCH_CREATE';

INSERT INTO role_permissions (role_id, permission_id)
SELECT 3, id FROM permissions WHERE code = 'DISPATCH_EDIT';
