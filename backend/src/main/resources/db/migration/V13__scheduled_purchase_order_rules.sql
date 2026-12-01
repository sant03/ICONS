-- V13: Reglas de generación automática de órdenes de compra

CREATE TABLE scheduled_purchase_order_rules (
    id                   BIGINT          AUTO_INCREMENT PRIMARY KEY,
    tenant_id            BIGINT          NOT NULL,
    name                 VARCHAR(150)    NOT NULL,
    supplier_id          BIGINT,
    supplier_name        VARCHAR(150),
    template_order_id    BIGINT,
    trigger_mode         VARCHAR(20)     NOT NULL DEFAULT 'SCHEDULE',
    frequency            VARCHAR(20)     NOT NULL DEFAULT 'WEEKLY',
    start_date           DATE            NOT NULL,
    execution_time       VARCHAR(5)      NOT NULL DEFAULT '08:00',
    week_days            VARCHAR(20),
    min_stock_threshold  INT             NOT NULL DEFAULT 10,
    auto_approve         BOOLEAN         NOT NULL DEFAULT TRUE,
    notify_email         BOOLEAN         NOT NULL DEFAULT TRUE,
    max_budget           DECIMAL(12,2)   NOT NULL DEFAULT 0.00,
    estimated_total      DECIMAL(12,2)   NOT NULL DEFAULT 0.00,
    items_count          INT             NOT NULL DEFAULT 0,
    active               BOOLEAN         NOT NULL DEFAULT TRUE,
    last_run_at          DATETIME(6),
    created_at           DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    created_by           VARCHAR(100)    NOT NULL DEFAULT 'SYSTEM',
    updated_at           DATETIME(6),
    updated_by           VARCHAR(100),
    FOREIGN KEY (tenant_id)         REFERENCES tenants(id),
    FOREIGN KEY (supplier_id)       REFERENCES suppliers(id) ON DELETE SET NULL,
    FOREIGN KEY (template_order_id) REFERENCES purchase_orders(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_scheduled_rules_tenant_active
    ON scheduled_purchase_order_rules (tenant_id, active);
