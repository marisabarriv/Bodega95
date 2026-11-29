package com.bodega95.backend.purchase.dto.response;

import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PurchaseResponse {

    private UUID id;
    private BigDecimal total;
    private String observations;
    private String createdByUsername;
    private LocalDateTime createdAt;
    private List<PurchaseItemResponse> items;
    private String supplier;
    private String paidBy;
    private com.bodega95.backend.sale.entity.PaymentMethod paymentMethod;
}