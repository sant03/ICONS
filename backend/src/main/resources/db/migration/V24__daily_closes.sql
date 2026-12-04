CREATE TABLE daily_closes (
    id                  BIGINT          AUTO_INCREMENT PRIMARY KEY,
    tenant_id           BIGINT          NOT NULL,
    code                VARCHAR(20)     NOT NULL,
    close_date          DATE            NOT NULL,
    period_type         VARCHAR(20)     NOT NULL,
    period_label        VARCHAR(100)    NOT NULL,

    expected_sales      DECIMAL(12,2)   NOT NULL DEFAULT 0.00,
    expected_orders     DECIMAL(12,2)   NOT NULL DEFAULT 0.00,
    expected_total      DECIMAL(12,2)   NOT NULL DEFAULT 0.00,
    pending_total       DECIMAL(12,2)   NOT NULL DEFAULT 0.00,

    cash_counted        DECIMAL(12,2)   NOT NULL DEFAULT 0.00,
    bank_transfers      DECIMAL(12,2)   NOT NULL DEFAULT 0.00,
    minor_expenses      DECIMAL(12,2)   NOT NULL DEFAULT 0.00,
    reported_total      DECIMAL(12,2)   NOT NULL DEFAULT 0.00,
    difference          DECIMAL(12,2)   NOT NULL DEFAULT 0.00,

    notes               VARCHAR(1000),
    closed_by_user_id   BIGINT          NOT NULL,
    closed_by_username  VARCHAR(100)    NOT NULL,

    created_at          DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    created_by          VARCHAR(100)    NOT NULL DEFAULT 'SYSTEM',
    updated_at          DATETIME(6),
    updated_by          VARCHAR(100),

    UNIQUE KEY uq_daily_closes_tenant_date (tenant_id, close_date),
    UNIQUE KEY uq_daily_closes_tenant_code (tenant_id, code),
    INDEX idx_daily_closes_tenant_date (tenant_id, close_date DESC),
    FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
