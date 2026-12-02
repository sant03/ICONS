ALTER TABLE customer_orders
    ADD COLUMN amount_paid DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER total_amount,
    ADD COLUMN amount_due  DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER amount_paid;

-- Back-fill existing rows based on payment_status
UPDATE customer_orders
SET amount_paid = CASE
        WHEN payment_status = 'Pagado' THEN total_amount
        ELSE 0.00
    END,
    amount_due = CASE
        WHEN payment_status = 'Pagado' THEN 0.00
        ELSE total_amount
    END;
