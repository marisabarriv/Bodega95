-- =========================================================
-- V24 (Bodega 95): cierre de caja diario y gastos de caja.
--
-- cash_expense: gastos pagados con plata de la caja durante el día
--   (hielo, transporte, etc.). Se restan del efectivo esperado.
--
-- cash_closing: un cierre por día (business_date UNIQUE). Guarda lo que
--   calculó el sistema con las ventas del día y lo que se contó:
--     expected_cash       = opening_base + cash_sales - cash_expenses
--     cash_difference     = counted_cash - expected_cash
--     transfer_difference = counted_transfer - transfer_sales
--   (counted_transfer: lo que se ve recibido en Nequi; es opcional).
--   Como las ventas, un cierre guardado no se edita ni se borra.
-- =========================================================

CREATE TABLE cash_expense (
    id UUID PRIMARY KEY,
    business_date DATE NOT NULL,
    description VARCHAR(150) NOT NULL,
    amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
    client_request_id UUID,
    created_by UUID REFERENCES app_user(id),
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL,
    CONSTRAINT uk_cash_expense_client_request_id UNIQUE (client_request_id)
);

CREATE INDEX idx_cash_expense_business_date ON cash_expense (business_date);

CREATE TABLE cash_closing (
    id UUID PRIMARY KEY,
    business_date DATE NOT NULL,
    sales_count INTEGER NOT NULL,
    total_sales NUMERIC(12,2) NOT NULL,
    opening_base NUMERIC(12,2) NOT NULL CHECK (opening_base >= 0),
    cash_sales NUMERIC(12,2) NOT NULL,
    transfer_sales NUMERIC(12,2) NOT NULL,
    delivery_count INTEGER NOT NULL,
    delivery_fees NUMERIC(12,2) NOT NULL,
    cash_expenses NUMERIC(12,2) NOT NULL,
    expected_cash NUMERIC(12,2) NOT NULL,
    counted_cash NUMERIC(12,2) NOT NULL CHECK (counted_cash >= 0),
    cash_difference NUMERIC(12,2) NOT NULL,
    counted_transfer NUMERIC(12,2) CHECK (counted_transfer >= 0),
    transfer_difference NUMERIC(12,2),
    observations VARCHAR(255),
    client_request_id UUID,
    created_by UUID REFERENCES app_user(id),
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL,
    CONSTRAINT uk_cash_closing_business_date UNIQUE (business_date),
    CONSTRAINT uk_cash_closing_client_request_id UNIQUE (client_request_id)
);
