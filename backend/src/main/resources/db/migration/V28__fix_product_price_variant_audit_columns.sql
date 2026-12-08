-- Fix missing audit columns on product_price_variants (V26 missed AuditableEntity columns)
ALTER TABLE product_price_variants
    ADD COLUMN created_by VARCHAR(100) NOT NULL DEFAULT 'SYSTEM',
    ADD COLUMN updated_at DATETIME(6) NULL,
    ADD COLUMN updated_by VARCHAR(100) NULL;
