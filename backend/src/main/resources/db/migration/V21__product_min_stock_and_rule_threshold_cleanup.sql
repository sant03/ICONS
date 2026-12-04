-- Add min_stock to products: status threshold (low stock / available).
ALTER TABLE products
    ADD COLUMN min_stock INT NOT NULL DEFAULT 0;

-- minPurchase must always be > minStock and never 0.
UPDATE products
SET min_purchase = 1
WHERE min_purchase < 1;

UPDATE products
SET min_purchase = min_stock + 1
WHERE min_purchase <= min_stock;

-- Stock/hybrid scheduled rules now use each product's minStock.
ALTER TABLE scheduled_purchase_order_rules
    DROP COLUMN min_stock_threshold;
