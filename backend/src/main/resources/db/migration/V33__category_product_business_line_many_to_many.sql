-- Junction table: category <-> business_line (many-to-many)
CREATE TABLE category_business_lines (
    category_id      BIGINT NOT NULL,
    business_line_id BIGINT NOT NULL,
    PRIMARY KEY (category_id, business_line_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE category_business_lines ADD CONSTRAINT fk_cbl_category
    FOREIGN KEY (category_id) REFERENCES categories(id);

ALTER TABLE category_business_lines ADD CONSTRAINT fk_cbl_business_line
    FOREIGN KEY (business_line_id) REFERENCES business_lines(id);

-- Junction table: product <-> business_line (many-to-many)
CREATE TABLE product_business_lines (
    product_id       BIGINT NOT NULL,
    business_line_id BIGINT NOT NULL,
    PRIMARY KEY (product_id, business_line_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE product_business_lines ADD CONSTRAINT fk_pbl_product
    FOREIGN KEY (product_id) REFERENCES products(id);

ALTER TABLE product_business_lines ADD CONSTRAINT fk_pbl_business_line
    FOREIGN KEY (business_line_id) REFERENCES business_lines(id);

-- Migrate existing products.business_line_id into junction table
INSERT INTO product_business_lines (product_id, business_line_id)
SELECT id, business_line_id FROM products
WHERE business_line_id IS NOT NULL;

-- Remove the old single-value FK and column from products
ALTER TABLE products DROP FOREIGN KEY fk_products_business_line;

DROP INDEX idx_products_bline ON products;

ALTER TABLE products DROP COLUMN business_line_id;
