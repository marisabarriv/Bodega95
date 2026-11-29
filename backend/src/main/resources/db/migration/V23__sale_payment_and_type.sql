-- =========================================================
-- V23 (Bodega 95): medio de pago, tipo de venta y domicilio.
--
-- payment_method: CASH (efectivo), TRANSFER (Nequi / transferencia) o
--   MIXED (una parte en efectivo y otra por transferencia).
-- cash_amount / transfer_amount: cuánto del total entró en efectivo y
--   cuánto por transferencia. Siempre suman el total de la venta. Con
--   esto el cierre de caja cuadra exacto aunque haya pagos mixtos.
-- sale_type: TABLE (mesa), TAKEAWAY (para llevar) o DELIVERY (domicilio).
-- delivery_location: número o nombre de la bodega (obligatorio en
--   domicilios).
-- delivery_fee: valor del domicilio (lo fija el servidor, app.delivery-fee);
--   0 si no es domicilio. Ya está incluido en total.
-- =========================================================

ALTER TABLE sale
    ADD COLUMN payment_method VARCHAR(20) NOT NULL DEFAULT 'CASH',
    ADD COLUMN cash_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN transfer_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN sale_type VARCHAR(20) NOT NULL DEFAULT 'TABLE',
    ADD COLUMN delivery_location VARCHAR(50),
    ADD COLUMN delivery_fee NUMERIC(12,2) NOT NULL DEFAULT 0;

-- Ventas anteriores: se registraron como efectivo.
UPDATE sale SET cash_amount = total;

ALTER TABLE sale
    ADD CONSTRAINT ck_sale_payment_method
        CHECK (payment_method IN ('CASH', 'TRANSFER', 'MIXED')),
    ADD CONSTRAINT ck_sale_type
        CHECK (sale_type IN ('TABLE', 'TAKEAWAY', 'DELIVERY')),
    ADD CONSTRAINT ck_sale_payment_amounts
        CHECK (cash_amount >= 0 AND transfer_amount >= 0
               AND cash_amount + transfer_amount = total),
    ADD CONSTRAINT ck_sale_delivery
        CHECK (delivery_fee >= 0
               AND (sale_type <> 'DELIVERY' OR delivery_location IS NOT NULL));
