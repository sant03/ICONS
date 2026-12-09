ALTER TABLE products ADD COLUMN business_line_id BIGINT NULL;
ALTER TABLE products ADD CONSTRAINT fk_products_business_line FOREIGN KEY (business_line_id) REFERENCES business_lines(id);

ALTER TABLE sales ADD COLUMN business_line_id BIGINT NULL;
ALTER TABLE sales ADD CONSTRAINT fk_sales_business_line FOREIGN KEY (business_line_id) REFERENCES business_lines(id);

ALTER TABLE customer_orders ADD COLUMN business_line_id BIGINT NULL;
ALTER TABLE customer_orders ADD CONSTRAINT fk_customer_orders_business_line FOREIGN KEY (business_line_id) REFERENCES business_lines(id);

ALTER TABLE purchases ADD COLUMN business_line_id BIGINT NULL;
ALTER TABLE purchases ADD CONSTRAINT fk_purchases_business_line FOREIGN KEY (business_line_id) REFERENCES business_lines(id);

ALTER TABLE purchase_orders ADD COLUMN business_line_id BIGINT NULL;
ALTER TABLE purchase_orders ADD CONSTRAINT fk_purchase_orders_business_line FOREIGN KEY (business_line_id) REFERENCES business_lines(id);

CREATE INDEX idx_products_bline ON products(tenant_id, business_line_id);
CREATE INDEX idx_sales_bline ON sales(tenant_id, business_line_id);
CREATE INDEX idx_customer_orders_bline ON customer_orders(tenant_id, business_line_id);
CREATE INDEX idx_purchases_bline ON purchases(tenant_id, business_line_id);
CREATE INDEX idx_purchase_orders_bline ON purchase_orders(tenant_id, business_line_id);
