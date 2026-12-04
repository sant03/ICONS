-- Actualizar nombre del tenant a Plastifreddy
UPDATE tenants SET name = 'Plastifreddy', slug = 'plastifreddy' WHERE id = 1;

-- Categorias de productos
INSERT INTO categories (id, tenant_id, name, created_at, created_by) VALUES
    (1,  1, 'Escolar',          NOW(6), 'SYSTEM'),
    (2,  1, 'Belleza',          NOW(6), 'SYSTEM'),
    (3,  1, 'Perfumes',         NOW(6), 'SYSTEM'),
    (4,  1, 'Aseo Personal',    NOW(6), 'SYSTEM'),
    (5,  1, 'Aseo General',     NOW(6), 'SYSTEM'),
    (6,  1, 'Cocina',           NOW(6), 'SYSTEM'),
    (7,  1, 'Salud',            NOW(6), 'SYSTEM'),
    (8,  1, 'Desechables',      NOW(6), 'SYSTEM'),
    (9,  1, 'Bolsas de Libra',  NOW(6), 'SYSTEM'),
    (10, 1, 'Hielos',           NOW(6), 'SYSTEM'),
    (11, 1, 'Bolsas de Kilo',   NOW(6), 'SYSTEM'),
    (12, 1, 'Bolsas de Papel',  NOW(6), 'SYSTEM'),
    (13, 1, 'Bolsas Pequeñas',  NOW(6), 'SYSTEM'),
    (14, 1, 'Maquinas',         NOW(6), 'SYSTEM'),
    (15, 1, 'Bolsas de Basura', NOW(6), 'SYSTEM');

-- Productos (sin linked_product_id primero)
INSERT INTO products (id, tenant_id, code, reference, category_id, stock, min_purchase, purchase_price, sale_price, unit, blocked, min_stock, created_at, created_by) VALUES
    (1,  1, 'BD-1',  'Paquete Jumbo Normal (Pqt)', 15, 0, 10, 1600.00, 4000.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (2,  1, 'BD-2',  'Bolsa Extra Jumbo',           15, 0, 20, 420.00,  900.00,  'Und', 0, 0, NOW(6), 'SYSTEM'),
    (3,  1, 'AP-1',  'Pañitos Húmedos',              4, 0,  6, 2400.00, 4000.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (4,  1, 'AP-2',  'Copitos de Oido',               4, 0, 12, 1000.00, 1500.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (5,  1, 'BD-3',  '1 Libra',                      9, 0,  6, 380.00,  1600.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (6,  1, 'BD-4',  '1/2 Libra',                    9, 0,  8, 320.00,  1500.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (7,  1, 'BD-5',  '3 Libras',                     9, 0, 12, 680.00,  2200.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (8,  1, 'BD-6',  '2 Libras',                     9, 0,  6, 480.00,  1800.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (9,  1, 'BD-7',  '2 Kilos',                     11, 0, 10, 1400.00, 3500.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (10, 1, 'BP-1',  'Pastillera',                   13, 0,  2, 300.00,  1400.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (11, 1, 'BD-8',  '3 Kilos',                     11, 0, 10, 1800.00, 4000.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (12, 1, 'BD-9',  '5 Kilos',                     11, 0,  6, 2500.00, 5500.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (13, 1, 'BD-10', '10 Kilos',                    11, 0,  3, 3400.00, 7500.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (14, 1, 'BD-11', '15 Kilos',                    11, 0, 15, 0.00,    9000.00, 'Pqt', 0, 5, NOW(6), 'SYSTEM'),
    (15, 1, 'BD-12', '25 Kilos',                    11, 0,  2, 5500.00, 11000.00,'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (16, 1, 'CH-1',  'Hielo Jumbo Azul',            10, 0,  5, 900.00,  2800.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (17, 1, 'HI-1',  'Hielo Largo',                 10, 0,  6, 450.00,  1600.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (18, 1, 'HI-2',  'Hielo Corto',                 10, 0,  2, 400.00,  1400.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (19, 1, 'BP-2',  'Boli Largo',                  13, 0,  6, 300.00,  1300.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (20, 1, 'BP-3',  'Boli Corto',                  13, 0,  2, 200.00,  1100.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (21, 1, 'BD-13', 'Paquete Jumbo Normal (Und)',   15, 0,  1, 160.00,  400.00,  'Und', 0, 0, NOW(6), 'SYSTEM'),
    (22, 1, 'BD-14', 'Bolsa De Papel 3 Libras',     12, 0,  1, 5200.00, 9000.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (23, 1, 'DE-1',  'Vasos 7 Onzas',                8, 0,  2, 950.00,  2000.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (24, 1, 'DE-2',  'Porta J1',                      8, 0, 10, 300.00,  700.00,  'Und', 0, 4, NOW(6), 'SYSTEM'),
    (25, 1, 'DE-3',  'Porta Hamburguesas',             8, 0, 10, 250.00,  700.00,  'Und', 0, 4, NOW(6), 'SYSTEM'),
    (26, 1, 'DE-4',  'Porta J2',                      8, 0, 10, 300.00,  700.00,  'Und', 0, 4, NOW(6), 'SYSTEM'),
    (27, 1, 'DE-5',  'Servilletas',                    8, 0,  2, 2200.00, 3800.00, 'Pqt', 0, 1, NOW(6), 'SYSTEM'),
    (28, 1, 'DE-6',  'Cucharas (Pqt)',                 8, 0,  1, 4000.00, 20000.00,'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (29, 1, 'DE-7',  'Cucharas (Und)',                 8, 0,  1, 40.00,   200.00,  'Und', 0, 0, NOW(6), 'SYSTEM'),
    (30, 1, 'DE-8',  'Cuchillos (Pqt)',                8, 0,  1, 4000.00, 20000.00,'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (31, 1, 'DE-9',  'Cuchillos (Und)',                8, 0,  1, 40.00,   200.00,  'Und', 0, 0, NOW(6), 'SYSTEM'),
    (32, 1, 'DE-10', 'Tenedores (Pqt)',                8, 0,  1, 4000.00, 20000.00,'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (33, 1, 'DE-11', 'Tenedores (Und)',                8, 0,  1, 40.00,   200.00,  'Und', 0, 0, NOW(6), 'SYSTEM'),
    (34, 1, 'DE-12', 'Pitillos',                       8, 0,  2, 800.00,  2000.00, 'Pqt', 0, 1, NOW(6), 'SYSTEM'),
    (35, 1, 'DE-13', 'Plato De Comida N°23',          8, 0,  1, 5700.00, 8000.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (36, 1, 'DE-14', 'Plato de Comida N°18',          8, 0,  1, 4300.00, 6500.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (37, 1, 'MA-1',  'Pilas AAA (Pqt)',               14, 0, 12, 855.00,  3600.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (38, 1, 'MA-2',  'Pilas AAA (Und)',               14, 0,  1, 427.00,  1800.00, 'Und', 0, 0, NOW(6), 'SYSTEM'),
    (39, 1, 'SA-1',  'Jeringa',                        7, 0,  1, 300.00,  700.00,  'Und', 0, 0, NOW(6), 'SYSTEM'),
    (40, 1, 'SA-2',  'Algodón',                        7, 0,  1, 1300.00, 2500.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (41, 1, 'SA-3',  'Alcohol Pequeño',                7, 0,  1, 3194.00, 4200.00, 'Und', 0, 0, NOW(6), 'SYSTEM'),
    (42, 1, 'SA-4',  'Curitas',                        7, 0,  1, 58.00,   200.00,  'Und', 0, 0, NOW(6), 'SYSTEM'),
    (43, 1, 'SA-5',  'Sevedol (Pqt)',                  7, 0,  1, 11660.00,20000.00,'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (44, 1, 'SA-6',  'Sevedol (Und)',                  7, 0,  1, 1000.00, 2000.00, 'Und', 0, 0, NOW(6), 'SYSTEM'),
    (45, 1, 'SA-7',  'Tapabocas',                      7, 0,  1, 130.00,  700.00,  'Und', 0, 0, NOW(6), 'SYSTEM'),
    (46, 1, 'SA-8',  'Gasa',                           7, 0,  1, 283.00,  700.00,  'Und', 0, 0, NOW(6), 'SYSTEM'),
    (47, 1, 'ES-1',  'Corrector (Liquid Paper)',       1, 0,  1, 1250.00, 2500.00, 'Und', 0, 0, NOW(6), 'SYSTEM'),
    (48, 1, 'ES-2',  'Crayones',                       1, 0,  1, 2000.00, 3800.00, 'Und', 0, 0, NOW(6), 'SYSTEM'),
    (49, 1, 'ES-3',  'Colores Pequeños',               1, 0,  1, 900.00,  2000.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (50, 1, 'ES-4',  'Colores Grandes',                1, 0,  1, 3000.00, 6000.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (51, 1, 'ES-5',  'Lapicero Rojo',                  1, 0,  1, 500.00,  1400.00, 'Und', 0, 0, NOW(6), 'SYSTEM'),
    (52, 1, 'ES-6',  'Lapicero Negro',                 1, 0,  1, 541.00,  1400.00, 'Und', 0, 0, NOW(6), 'SYSTEM'),
    (53, 1, 'ES-7',  'Lapicero Azul',                  1, 0,  1, 416.00,  1400.00, 'Und', 0, 0, NOW(6), 'SYSTEM'),
    (54, 1, 'ES-8',  'Goma Grande',                    1, 0,  1, 2000.00, 3800.00, 'Und', 0, 0, NOW(6), 'SYSTEM'),
    (55, 1, 'ES-9',  'Goma Pequeña',                   1, 0,  1, 700.00,  1800.00, 'Und', 0, 0, NOW(6), 'SYSTEM'),
    (56, 1, 'ES-10', 'Cartulina Entera',               1, 0,  1, 750.00,  2500.00, 'Und', 0, 0, NOW(6), 'SYSTEM'),
    (57, 1, 'ES-11', 'Media Cartulina',                1, 0,  1, 375.00,  1500.00, 'Und', 0, 0, NOW(6), 'SYSTEM'),
    (58, 1, 'ES-12', '1/8 Cartulina (Pqt)',           1, 0,  1, 1850.00, 4900.00, 'Pqt', 0, 0, NOW(6), 'SYSTEM'),
    (59, 1, 'ES-13', '1/8 Cartulina (Und)',           1, 0,  1, 262.00,  700.00,  'Und', 0, 0, NOW(6), 'SYSTEM'),
    (60, 1, 'ES-14', 'Plastilina Barra',               1, 0,  2, 1000.00, 2000.00, 'Und', 0, 0, NOW(6), 'SYSTEM'),
    (61, 1, 'ES-15', 'Plastilina Caja Grande',         1, 0,  2, 2000.00, 4000.00, 'Pqt', 0, 1, NOW(6), 'SYSTEM'),
    (62, 1, 'ES-16', 'Plastilina Pequeña',             1, 0,  2, 1000.00, 2000.00, 'Und', 0, 1, NOW(6), 'SYSTEM'),
    (63, 1, 'ES-17', 'Lápiz Económico',                1, 0, 12, 250.00,  1000.00, 'Und', 0, 4, NOW(6), 'SYSTEM'),
    (64, 1, 'ES-18', 'Lápiz Normal',                   1, 0, 12, 541.00,  1400.00, 'Und', 0, 4, NOW(6), 'SYSTEM'),
    (65, 1, 'ES-19', 'Lápiz Rojo',                     1, 0, 10, 680.00,  1400.00, 'Und', 0, 4, NOW(6), 'SYSTEM'),
    (66, 1, 'ES-20', 'Borrador',                        1, 0, 24, 137.00,  700.00,  'Und', 0, 4, NOW(6), 'SYSTEM'),
    (67, 1, 'ES-21', 'Silicona en barra',              1, 0,  6, 400.00,  1800.00, 'Und', 0, 3, NOW(6), 'SYSTEM'),
    (68, 1, 'ES-22', 'Silicona Liquida',               1, 0,  3, 1400.00, 2500.00, 'Und', 0, 1, NOW(6), 'SYSTEM'),
    (69, 1, 'ES-23', 'Sacapunta',                       1, 0, 24, 250.00,  700.00,  'Und', 0, 5, NOW(6), 'SYSTEM'),
    (70, 1, 'ES-24', 'Tijeras De Colores',             1, 0, 12, 1000.00, 2000.00, 'Und', 0, 3, NOW(6), 'SYSTEM'),
    (71, 1, 'ES-25', 'Libreta Grande 100 Hojas',      1, 0, 12, 2200.00, 3800.00, 'Und', 0, 4, NOW(6), 'SYSTEM'),
    (72, 1, 'ES-26', 'Tijeras Negras',                  1, 0,  6, 950.00,  2200.00, 'Und', 0, 3, NOW(6), 'SYSTEM'),
    (73, 1, 'ES-27', 'Libreta Grande 50 Hojas',       1, 0, 12, 1650.00, 3000.00, 'Und', 0, 4, NOW(6), 'SYSTEM');

-- Vincular productos empaquetados con su version unitaria
UPDATE products SET linked_product_id = 21, units_per_package = 10  WHERE id = 1;
UPDATE products SET linked_product_id = 1                           WHERE id = 21;
UPDATE products SET linked_product_id = 29, units_per_package = 100 WHERE id = 28;
UPDATE products SET linked_product_id = 28                          WHERE id = 29;
UPDATE products SET linked_product_id = 31, units_per_package = 100 WHERE id = 30;
UPDATE products SET linked_product_id = 30                          WHERE id = 31;
UPDATE products SET linked_product_id = 33, units_per_package = 100 WHERE id = 32;
UPDATE products SET linked_product_id = 32                          WHERE id = 33;
UPDATE products SET linked_product_id = 38, units_per_package = 1   WHERE id = 37;
UPDATE products SET linked_product_id = 37                          WHERE id = 38;
UPDATE products SET linked_product_id = 44, units_per_package = 10  WHERE id = 43;
UPDATE products SET linked_product_id = 43                          WHERE id = 44;
UPDATE products SET linked_product_id = 59, units_per_package = 7   WHERE id = 58;
UPDATE products SET linked_product_id = 58                          WHERE id = 59;

-- Actualizar secuencia de slug del tenant
UPDATE sequences SET next_value = 1 WHERE tenant_id = 1 AND name = 'SUPPLIER';
