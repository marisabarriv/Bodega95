-- =========================================================
-- V25 (Bodega 95): detalles de las compras.
--
-- purchase.supplier: a quién se le compró (p. ej. «Distriloiza Bovea»).
-- purchase.paid_by: socio que pagó (Lorena, Luz Mery, Joskin o Luisfer).
-- purchase.payment_method: CASH, TRANSFER o MIXED (igual que en ventas).
-- purchase_item.package_price / units_per_package: si se compró por
--   paquete; el servidor calcula unit_cost = package_price / units_per_package.
-- purchase_item.expiration_date: vencimiento del lote (opcional), para
--   avisar en Inventario de lo que vence pronto.
-- =========================================================

ALTER TABLE purchase
    ADD COLUMN supplier VARCHAR(100),
    ADD COLUMN paid_by VARCHAR(50),
    ADD COLUMN payment_method VARCHAR(20)
        CONSTRAINT ck_purchase_payment_method
        CHECK (payment_method IN ('CASH', 'TRANSFER', 'MIXED'));

ALTER TABLE purchase_item
    ADD COLUMN package_price NUMERIC(12,2) CHECK (package_price > 0),
    ADD COLUMN units_per_package INTEGER CHECK (units_per_package > 0),
    ADD COLUMN expiration_date DATE;

CREATE INDEX idx_purchase_item_expiration_date
    ON purchase_item (expiration_date)
    WHERE expiration_date IS NOT NULL;
