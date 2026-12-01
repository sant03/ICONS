-- V14: vincular órdenes de compra generadas a la regla programada
ALTER TABLE purchase_orders
    ADD COLUMN scheduled_rule_id BIGINT NULL AFTER scheduled_date;

ALTER TABLE purchase_orders
    ADD CONSTRAINT fk_purchase_orders_scheduled_rule
        FOREIGN KEY (scheduled_rule_id) REFERENCES scheduled_purchase_order_rules(id)
        ON DELETE SET NULL;

CREATE INDEX idx_purchase_orders_scheduled_rule_status
    ON purchase_orders (tenant_id, scheduled_rule_id, status);
