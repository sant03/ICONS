CREATE TABLE business_lines (
    id              BIGINT          AUTO_INCREMENT PRIMARY KEY,
    tenant_id       BIGINT          NOT NULL,
    name            VARCHAR(100)    NOT NULL,
    description     VARCHAR(300),
    color           VARCHAR(7),
    status          VARCHAR(20)     NOT NULL DEFAULT 'ACTIVE',
    created_at      DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    created_by      VARCHAR(100)    NOT NULL DEFAULT 'SYSTEM',
    updated_at      DATETIME(6),
    updated_by      VARCHAR(100),
    deleted_at      DATETIME(6),
    UNIQUE (tenant_id, name),
    FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO permissions (code, description) VALUES
    ('BUSINESS_LINES_VIEW',   'Ver líneas de negocio'),
    ('BUSINESS_LINES_CREATE', 'Crear línea de negocio'),
    ('BUSINESS_LINES_EDIT',   'Editar línea de negocio'),
    ('BUSINESS_LINES_DELETE', 'Eliminar línea de negocio');
