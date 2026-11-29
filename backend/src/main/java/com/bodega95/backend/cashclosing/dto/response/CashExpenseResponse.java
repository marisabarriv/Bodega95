package com.bodega95.backend.cashclosing.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

public record CashExpenseResponse(
        UUID id,
        LocalDate businessDate,
        String description,
        BigDecimal amount,
        String createdByUsername,
        LocalDateTime createdAt) {
}
