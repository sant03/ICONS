-- Assign the 3 existing completed orders to the "Bolsas" business line
UPDATE customer_orders
SET business_line_id = (
    SELECT id FROM business_lines
    WHERE name = 'Bolsas' AND deleted_at IS NULL
    LIMIT 1
)
WHERE business_line_id IS NULL
  AND deleted_at IS NULL;
