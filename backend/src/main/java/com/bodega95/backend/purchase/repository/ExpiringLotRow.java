package com.bodega95.backend.purchase.repository;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Lote con vencimiento, con las existencias actuales del producto y lo
 * que se compró de ese producto DESPUÉS de este lote (para estimar cuánto
 * queda del lote).
 */
public record ExpiringLotRow(
        UUID productId,
        String productName,
        String unitAbbreviation,
        LocalDate expirationDate,
        BigDecimal lotQuantity,
        LocalDateTime purchasedAt,
        BigDecimal currentStock,
        BigDecimal purchasedAfter) {
}
