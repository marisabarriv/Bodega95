package com.bodega95.backend.sale.entity;

/**
 * Cómo se pagó una venta. En MIXED una parte entra en efectivo y otra por
 * transferencia (Nequi); los valores quedan en cashAmount y transferAmount.
 */
public enum PaymentMethod {
    /** Efectivo. */
    CASH,
    /** Nequi o transferencia. */
    TRANSFER,
    /** Parte en efectivo y parte por transferencia. */
    MIXED
}
