package com.bodega95.backend.sale.entity;

/** Dónde se entrega la venta. */
public enum SaleType {
    /** Se consume en el local. */
    TABLE,
    /** Para llevar. */
    TAKEAWAY,
    /** Domicilio a una bodega (se cobra el valor del domicilio). */
    DELIVERY
}
