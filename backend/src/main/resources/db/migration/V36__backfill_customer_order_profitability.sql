-- Backfill de rentabilidad para pedidos de cliente que quedaron con costo/utilidad/margen en 0
-- (caso reportado: pedidos completados de la línea "Bolsas" no recalculados antes del fix).
-- Recalcula desde items del pedido + precio de compra actual del producto.

-- 1) Pedidos con items propios
UPDATE customer_orders co
JOIN (
    SELECT
        coi.order_id,
        COALESCE(SUM(COALESCE(p.purchase_price, 0) * coi.quantity), 0) AS total_cost
    FROM customer_order_items coi
    LEFT JOIN products p ON p.id = coi.product_id
    GROUP BY coi.order_id
) calc ON calc.order_id = co.id
SET
    co.total_cost = calc.total_cost,
    co.profit = co.total_amount - calc.total_cost,
    co.profit_margin = CASE
        WHEN co.total_amount > 0 THEN ROUND(((co.total_amount - calc.total_cost) / co.total_amount) * 100, 2)
        ELSE 0
    END
WHERE co.total_cost = 0 AND co.profit = 0 AND co.profit_margin = 0;

-- 2) Pedidos sin items propios pero con ventas vinculadas (usa total_cost persistido en sales)
UPDATE customer_orders co
JOIN (
    SELECT
        cos.order_id,
        COALESCE(SUM(CASE WHEN s.cancelled_at IS NULL THEN s.total_cost ELSE 0 END), 0) AS total_cost
    FROM customer_order_sales cos
    JOIN sales s ON s.id = cos.sale_id
    GROUP BY cos.order_id
) calc ON calc.order_id = co.id
SET
    co.total_cost = calc.total_cost,
    co.profit = co.total_amount - calc.total_cost,
    co.profit_margin = CASE
        WHEN co.total_amount > 0 THEN ROUND(((co.total_amount - calc.total_cost) / co.total_amount) * 100, 2)
        ELSE 0
    END
WHERE co.total_cost = 0 AND co.profit = 0 AND co.profit_margin = 0
  AND NOT EXISTS (SELECT 1 FROM customer_order_items coi2 WHERE coi2.order_id = co.id);

-- 3) Fallback: pedidos sin items ni ventas vinculadas (costo desconocido = 0)
UPDATE customer_orders
SET
    profit = total_amount - total_cost,
    profit_margin = CASE
        WHEN total_amount > 0 THEN ROUND(((total_amount - total_cost) / total_amount) * 100, 2)
        ELSE 0
    END
WHERE total_cost = 0 AND profit = 0 AND profit_margin = 0 AND total_amount > 0
  AND id NOT IN (SELECT 1 FROM customer_order_items)
  AND id NOT IN (SELECT 1 FROM customer_order_sales);
