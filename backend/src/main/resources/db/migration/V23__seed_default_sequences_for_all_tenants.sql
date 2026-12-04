-- Seed default sequences for any tenant missing them (e.g. demo tenant)
INSERT IGNORE INTO sequences (tenant_id, name, prefix, next_value, padding)
SELECT t.id, s.name, s.prefix, s.next_value, s.padding
FROM tenants t
CROSS JOIN (
    SELECT 'SALE' AS name, 'V-' AS prefix, 1 AS next_value, 6 AS padding
    UNION ALL SELECT 'PURCHASE', 'C-', 1, 6
    UNION ALL SELECT 'CUSTOMER_ORDER', 'P-', 1, 6
    UNION ALL SELECT 'PURCHASE_ORDER', 'OC-', 1, 3
    UNION ALL SELECT 'PRODUCT', 'PR-', 1, 6
    UNION ALL SELECT 'SUPPLIER', 'SP-', 1, 4
    UNION ALL SELECT 'DISPATCH', 'DSP-', 1, 3
) s;
