package com.bodega95.backend.sale.repository;

import java.math.BigDecimal;

/**
 * Totales de ventas de un periodo (cierre de caja). Los valores nulos
 * (periodo sin ventas) quedan en cero.
 */
public record SaleTotals(
        long salesCount,
        BigDecimal total,
        BigDecimal cash,
        BigDecimal transfer,
        long deliveryCount,
        BigDecimal deliveryFees) {

    public SaleTotals(Long salesCount, BigDecimal total, BigDecimal cash,
            BigDecimal transfer, Long deliveryCount, BigDecimal deliveryFees) {
        this(salesCount == null ? 0 : salesCount,
                zeroIfNull(total), zeroIfNull(cash), zeroIfNull(transfer),
                deliveryCount == null ? 0 : deliveryCount,
                zeroIfNull(deliveryFees));
    }

    private static BigDecimal zeroIfNull(BigDecimal value) {
        return value == null ? BigDecimal.ZERO.setScale(2) : value;
    }
}
