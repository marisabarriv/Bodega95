-- =========================================================
-- V26 (Bodega 95): la base de la caja sale del cierre anterior.
--
-- cash_left: efectivo que se deja en la caja al cerrar; es la base con
--   la que abre el día siguiente (opening_base del próximo cierre).
-- withdrawn: efectivo que se sacó de la caja al cerrar
--   (counted_cash - cash_left).
-- Cierres anteriores: se dejó todo lo contado.
-- =========================================================

ALTER TABLE cash_closing
    ADD COLUMN cash_left NUMERIC(12,2),
    ADD COLUMN withdrawn NUMERIC(12,2);

UPDATE cash_closing SET cash_left = counted_cash, withdrawn = 0;

ALTER TABLE cash_closing
    ALTER COLUMN cash_left SET NOT NULL,
    ALTER COLUMN withdrawn SET NOT NULL,
    ADD CONSTRAINT ck_cash_closing_cash_left
        CHECK (cash_left >= 0 AND cash_left <= counted_cash
               AND withdrawn = counted_cash - cash_left);
