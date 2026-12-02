-- =============================================================================
-- V18 – Permisos de Órdenes de Compra por rol
-- =============================================================================
-- Gerencial (1) y Administrativo (2): crear, editar, eliminar, automatizar, reabastecer
-- Auxiliar (3): solo ver y reabastecer stock
-- Delivery (4): solo consultar (ver)

-- 1) Crear permiso PURCHASE_ORDERS_RESTOCK (separado de EDIT)
INSERT INTO permissions (code, description)
VALUES ('PURCHASE_ORDERS_RESTOCK', 'Reabastecer stock desde orden de compra');

-- 2) Delivery: dar PURCHASE_ORDERS_VIEW (no lo tenía)
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 4, id FROM permissions WHERE code = 'PURCHASE_ORDERS_VIEW';

-- 3) Gerencial: asegurar que tiene PURCHASE_ORDERS_RESTOCK
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 1, id FROM permissions WHERE code = 'PURCHASE_ORDERS_RESTOCK';

-- 4) Administrativo: asegurar que tiene PURCHASE_ORDERS_RESTOCK
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 2, id FROM permissions WHERE code = 'PURCHASE_ORDERS_RESTOCK';

-- 5) Auxiliar: asegurar PURCHASE_ORDERS_VIEW y dar PURCHASE_ORDERS_RESTOCK
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 3, id FROM permissions WHERE code = 'PURCHASE_ORDERS_VIEW';

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 3, id FROM permissions WHERE code = 'PURCHASE_ORDERS_RESTOCK';

-- 6) Auxiliar: quitar CREATE, EDIT, DELETE si los tuviera (no debería, pero por seguridad)
DELETE rp FROM role_permissions rp
JOIN permissions p ON rp.permission_id = p.id
WHERE rp.role_id = 3
  AND p.code IN ('PURCHASE_ORDERS_CREATE', 'PURCHASE_ORDERS_EDIT', 'PURCHASE_ORDER_DELETE');

-- 7) Delivery: quitar CREATE, EDIT, DELETE, RESTOCK si los tuviera
DELETE rp FROM role_permissions rp
JOIN permissions p ON rp.permission_id = p.id
WHERE rp.role_id = 4
  AND p.code IN ('PURCHASE_ORDERS_CREATE', 'PURCHASE_ORDERS_EDIT', 'PURCHASE_ORDER_DELETE', 'PURCHASE_ORDERS_RESTOCK');
