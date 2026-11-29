-- =========================================================
-- V27 (Bodega 95): vistas de reporte para tableros (Looker Studio o
-- Excel conectado a la base). Nombres de columna en español, una fila
-- por producto vendido, con la hora real de la venta (la de sin conexión
-- si existe). El usuario de solo lectura «reportes» solo puede leer
-- estas vistas (docs/16-tableros.md).
-- =========================================================

CREATE VIEW reporte_ventas AS
SELECT
    s.id                                                   AS venta_id,
    upper(left(s.id::text, 8))                             AS numero_venta,
    coalesce(s.offline_created_at, s.created_at)           AS fecha_hora,
    coalesce(s.offline_created_at, s.created_at)::date     AS fecha,
    extract(hour FROM coalesce(s.offline_created_at, s.created_at))::int AS hora,
    p.name                                                 AS producto,
    pc.name                                                AS categoria,
    si.quantity                                            AS cantidad,
    si.final_unit_price                                    AS precio_unitario,
    si.subtotal                                            AS subtotal,
    s.total                                                AS total_venta,
    s.payment_method                                       AS medio_pago,
    s.cash_amount                                          AS efectivo_venta,
    s.transfer_amount                                      AS nequi_venta,
    s.sale_type                                            AS tipo_venta,
    s.delivery_location                                    AS bodega,
    s.delivery_fee                                         AS domicilio,
    u.username                                             AS vendedor
FROM sale s
JOIN sale_item si ON si.sale_id = s.id
JOIN product p ON p.id = si.product_id
LEFT JOIN product_category pc ON pc.id = p.category_id
LEFT JOIN app_user u ON u.id = s.created_by;

-- Una fila por venta (para sumar efectivo, Nequi y domicilios sin
-- repetirlos por cada producto).
CREATE VIEW reporte_ventas_resumen AS
SELECT
    s.id                                                   AS venta_id,
    coalesce(s.offline_created_at, s.created_at)           AS fecha_hora,
    coalesce(s.offline_created_at, s.created_at)::date     AS fecha,
    extract(hour FROM coalesce(s.offline_created_at, s.created_at))::int AS hora,
    s.total                                                AS total,
    s.payment_method                                       AS medio_pago,
    s.cash_amount                                          AS efectivo,
    s.transfer_amount                                      AS nequi,
    s.sale_type                                            AS tipo_venta,
    s.delivery_location                                    AS bodega,
    s.delivery_fee                                         AS domicilio,
    u.username                                             AS vendedor
FROM sale s
LEFT JOIN app_user u ON u.id = s.created_by;

CREATE VIEW reporte_cierres AS
SELECT
    c.business_date        AS fecha,
    c.sales_count          AS ventas,
    c.total_sales          AS total_vendido,
    c.opening_base         AS base,
    c.cash_sales           AS ventas_efectivo,
    c.transfer_sales       AS ventas_nequi,
    c.cash_expenses        AS gastos_caja,
    c.expected_cash        AS efectivo_esperado,
    c.counted_cash         AS efectivo_contado,
    c.cash_difference      AS diferencia_efectivo,
    c.counted_transfer     AS nequi_recibido,
    c.transfer_difference  AS diferencia_nequi,
    c.cash_left            AS se_dejo_en_caja,
    c.withdrawn            AS retirado,
    c.delivery_count       AS domicilios,
    c.delivery_fees        AS cobrado_domicilios,
    u.username             AS cerro
FROM cash_closing c
LEFT JOIN app_user u ON u.id = c.created_by;
