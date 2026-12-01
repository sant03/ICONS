-- =============================================================================
-- V17 – Add available_for_dispatch flag to customer_orders
-- =============================================================================

ALTER TABLE customer_orders
    ADD COLUMN available_for_dispatch TINYINT(1) NOT NULL DEFAULT 0 AFTER comments;
