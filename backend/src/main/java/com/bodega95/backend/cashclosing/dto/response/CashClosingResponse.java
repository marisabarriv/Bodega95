package com.bodega95.backend.cashclosing.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

public record CashClosingResponse(
        UUID id,
        LocalDate businessDate,
        int salesCount,
        BigDecimal totalSales,
        BigDecimal openingBase,
        BigDecimal cashSales,
        BigDecimal transferSales,
        int deliveryCount,
        BigDecimal deliveryFees,
        BigDecimal cashExpenses,
        BigDecimal expectedCash,
        BigDecimal countedCash,
        BigDecimal cashDifference,
        BigDecimal countedTransfer,
        BigDecimal transferDifference,
        BigDecimal cashLeft,
        BigDecimal withdrawn,
        String observations,
        String createdByUsername,
        LocalDateTime createdAt) {
}
