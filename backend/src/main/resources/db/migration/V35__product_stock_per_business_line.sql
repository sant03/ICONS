-- Independent stock per product per business line
CREATE TABLE product_stock (
    id               BIGINT       AUTO_INCREMENT PRIMARY KEY,
    product_id       BIGINT       NOT NULL,
    business_line_id BIGINT       NOT NULL,
    stock            INT          NOT NULL DEFAULT 0,
    min_stock        INT          NOT NULL DEFAULT 0,
    UNIQUE KEY uk_product_stock_bl (product_id, business_line_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE product_stock ADD CONSTRAINT fk_product_stock_product
    FOREIGN KEY (product_id) REFERENCES products(id);

ALTER TABLE product_stock ADD CONSTRAINT fk_product_stock_bl
    FOREIGN KEY (business_line_id) REFERENCES business_lines(id);

-- Migrate: first BL per product gets the full stock, rest get 0.
-- Step 1: insert first BL per product with actual stock values
INSERT INTO product_stock (product_id, business_line_id, stock, min_stock)
SELECT pbl.product_id, MIN(pbl.business_line_id), p.stock, p.min_stock
FROM product_business_lines pbl
JOIN products p ON p.id = pbl.product_id
WHERE p.deleted_at IS NULL
GROUP BY pbl.product_id, p.stock, p.min_stock;

-- Step 2: insert remaining BLs with stock=0
INSERT INTO product_stock (product_id, business_line_id, stock, min_stock)
SELECT pbl.product_id, pbl.business_line_id, 0, 0
FROM product_business_lines pbl
JOIN products p ON p.id = pbl.product_id
WHERE p.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM product_stock ps
    WHERE ps.product_id = pbl.product_id
      AND ps.business_line_id = pbl.business_line_id
  );
