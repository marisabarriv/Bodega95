package com.bodega95.backend.cashclosing.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Lo que el sistema calcula para el cierre de un día.
 * cashSalesMinusExpenses es el efectivo que debe haber además de la base:
 * ventas en efectivo - gastos de caja. Si el día ya se cerró, closing trae
 * el cierre guardado; si no, es null.
 *
 * openingBase: lo que se dejó en la caja en el cierre anterior
 * (openingBaseFrom es la fecha de ese cierre). Ambos son null si no hay
 * ningún cierre anterior: el primer día la base se escribe a mano.
 */
public record CashClosingPreviewResponse(
        LocalDate businessDate,
        BigDecimal openingBase,
        LocalDate openingBaseFrom,
        long salesCount,
        BigDecimal totalSales,
        BigDecimal cashSales,
        BigDecimal transferSales,
        long deliveryCount,
        BigDecimal deliveryFees,
        BigDecimal cashExpenses,
        BigDecimal cashSalesMinusExpenses,
        List<CashExpenseResponse> expenses,
        CashClosingResponse closing) {
}
