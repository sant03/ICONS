ALTER TABLE scheduled_purchase_order_rules ADD COLUMN business_line_id BIGINT NULL;
ALTER TABLE scheduled_purchase_order_rules ADD CONSTRAINT fk_scheduled_rules_business_line FOREIGN KEY (business_line_id) REFERENCES business_lines(id);

CREATE INDEX idx_scheduled_rules_bline ON scheduled_purchase_order_rules(tenant_id, business_line_id);
