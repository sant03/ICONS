-- Product price variants (named prices for the same product)
CREATE TABLE product_price_variants (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id   BIGINT NOT NULL,
    product_id  BIGINT NOT NULL,
    label       VARCHAR(80) NOT NULL,
    price       DECIMAL(12,2) NOT NULL,
    created_at  DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_product_price_variants_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    INDEX idx_product_price_variants_tenant_product (tenant_id, product_id)
);

-- Store selected price variant on sale/order items
ALTER TABLE sale_items ADD COLUMN price_variant_label VARCHAR(80) NULL;
ALTER TABLE customer_order_items ADD COLUMN price_variant_label VARCHAR(80) NULL;
