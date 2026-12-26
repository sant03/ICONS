-- Explicit one-time opt-in for the existing "Venta de Hielos" business line.
-- This line already has products, stock and sales, so the UI guard intentionally blocks
-- switching it to production mode. Production runs add stock to this same business line.
-- No-op on databases where the line does not exist.
-- Verify afterwards:
--   SELECT id, tenant_id, name, production_enabled FROM business_lines WHERE deleted_at IS NULL;

UPDATE business_lines
   SET production_enabled = TRUE
 WHERE name = 'Venta de Hielos'
   AND deleted_at IS NULL;
