-- Persist profitability on sales and customer orders
ALTER TABLE sales
    ADD COLUMN total_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN profit DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN profit_margin DECIMAL(5,2) NOT NULL DEFAULT 0.00;

ALTER TABLE customer_orders
    ADD COLUMN total_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN profit DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN profit_margin DECIMAL(5,2) NOT NULL DEFAULT 0.00;
