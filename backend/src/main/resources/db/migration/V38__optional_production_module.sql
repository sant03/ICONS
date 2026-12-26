-- Optional production module, enabled per business line.
-- All existing catalog, stock, sales, purchase and order tables stay untouched.

ALTER TABLE business_lines
    ADD COLUMN production_enabled BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE prod_materials (
    id                 BIGINT          AUTO_INCREMENT PRIMARY KEY,
    tenant_id          BIGINT          NOT NULL,
    business_line_id   BIGINT          NOT NULL,
    code               VARCHAR(50)     NOT NULL,
    reference          VARCHAR(150)    NOT NULL,
    unit               VARCHAR(10)     NOT NULL DEFAULT 'Und',
    purchase_pack_size INT             NOT NULL DEFAULT 1,
    stock              INT             NOT NULL DEFAULT 0,
    min_stock          INT             NOT NULL DEFAULT 0,
    min_purchase       INT             NOT NULL DEFAULT 1,
    purchase_price     DECIMAL(12,2)   NOT NULL DEFAULT 0.00,
    deleted_at         DATETIME(6),
    created_at         DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    created_by         VARCHAR(100)    NOT NULL DEFAULT 'SYSTEM',
    updated_at         DATETIME(6),
    updated_by         VARCHAR(100),
    UNIQUE KEY uk_prod_material_code (tenant_id, business_line_id, code),
    UNIQUE KEY uk_prod_material_ref (tenant_id, business_line_id, reference),
    FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    FOREIGN KEY (business_line_id) REFERENCES business_lines(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE prod_product_settings (
    id                BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id         BIGINT NOT NULL,
    business_line_id  BIGINT NOT NULL,
    product_id        BIGINT NOT NULL,
    daily_target      INT,
    created_at        DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    created_by        VARCHAR(100) NOT NULL DEFAULT 'SYSTEM',
    updated_at        DATETIME(6),
    updated_by        VARCHAR(100),
    UNIQUE KEY uk_prod_product_settings (tenant_id, business_line_id, product_id),
    FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    FOREIGN KEY (business_line_id) REFERENCES business_lines(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE prod_recipe (
    id                BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id         BIGINT NOT NULL,
    business_line_id  BIGINT NOT NULL,
    product_id        BIGINT NOT NULL,
    material_id       BIGINT NOT NULL,
    quantity_per_unit INT    NOT NULL,
    created_at        DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    created_by        VARCHAR(100) NOT NULL DEFAULT 'SYSTEM',
    updated_at        DATETIME(6),
    updated_by        VARCHAR(100),
    UNIQUE KEY uk_prod_recipe (tenant_id, business_line_id, product_id, material_id),
    FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    FOREIGN KEY (business_line_id) REFERENCES business_lines(id),
    FOREIGN KEY (product_id) REFERENCES products(id),
    FOREIGN KEY (material_id) REFERENCES prod_materials(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE prod_runs (
    id                BIGINT       AUTO_INCREMENT PRIMARY KEY,
    tenant_id         BIGINT       NOT NULL,
    business_line_id  BIGINT       NOT NULL,
    code              VARCHAR(20)  NOT NULL,
    run_date          DATE         NOT NULL,
    status            VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
    comment           VARCHAR(255),
    created_at        DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    created_by        VARCHAR(100) NOT NULL DEFAULT 'SYSTEM',
    updated_at        DATETIME(6),
    updated_by        VARCHAR(100),
    UNIQUE KEY uk_prod_run_code (tenant_id, code),
    FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    FOREIGN KEY (business_line_id) REFERENCES business_lines(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE prod_run_items (
    id               BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id        BIGINT NOT NULL,
    business_line_id BIGINT NOT NULL,
    run_id           BIGINT NOT NULL,
    product_id       BIGINT NOT NULL,
    quantity         INT    NOT NULL,
    created_at       DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    created_by       VARCHAR(100) NOT NULL DEFAULT 'SYSTEM',
    updated_at       DATETIME(6),
    updated_by       VARCHAR(100),
    FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    FOREIGN KEY (business_line_id) REFERENCES business_lines(id),
    FOREIGN KEY (run_id) REFERENCES prod_runs(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE prod_run_consumptions (
    id                BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id         BIGINT NOT NULL,
    business_line_id  BIGINT NOT NULL,
    run_item_id       BIGINT NOT NULL,
    material_id       BIGINT NOT NULL,
    quantity_per_unit INT    NOT NULL,
    quantity_consumed INT    NOT NULL,
    created_at        DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    created_by        VARCHAR(100) NOT NULL DEFAULT 'SYSTEM',
    updated_at        DATETIME(6),
    updated_by        VARCHAR(100),
    FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    FOREIGN KEY (business_line_id) REFERENCES business_lines(id),
    FOREIGN KEY (run_item_id) REFERENCES prod_run_items(id),
    FOREIGN KEY (material_id) REFERENCES prod_materials(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE prod_material_movements (
    id               BIGINT       AUTO_INCREMENT PRIMARY KEY,
    tenant_id        BIGINT       NOT NULL,
    business_line_id BIGINT       NOT NULL,
    material_id      BIGINT       NOT NULL,
    type             VARCHAR(30)  NOT NULL,
    quantity         INT          NOT NULL,
    stock_after      INT          NOT NULL,
    reason           VARCHAR(255),
    reference_type   VARCHAR(30),
    reference_id     BIGINT,
    created_at       DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    created_by       VARCHAR(100) NOT NULL DEFAULT 'SYSTEM',
    updated_at       DATETIME(6),
    updated_by       VARCHAR(100),
    FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    FOREIGN KEY (business_line_id) REFERENCES business_lines(id),
    FOREIGN KEY (material_id) REFERENCES prod_materials(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
