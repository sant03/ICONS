-- =============================================================================
-- V16 – Ajuste de permisos de pedidos por rol
-- =============================================================================

-- Auxiliar: puede crear y editar pedidos (ya tiene ORDERS_VIEW)
INSERT INTO role_permissions (role_id, permission_id)
SELECT 3, id FROM permissions WHERE code = 'ORDERS_CREATE';

INSERT INTO role_permissions (role_id, permission_id)
SELECT 3, id FROM permissions WHERE code = 'ORDERS_EDIT';

-- Delivery: corregir ORDERS_VIEW (V6 usó código antiguo ORDER_VIEW que ya no existe)
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 4, id FROM permissions WHERE code = 'ORDERS_VIEW';
