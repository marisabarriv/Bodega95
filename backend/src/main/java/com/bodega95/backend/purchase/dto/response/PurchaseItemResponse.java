package com.bodega95.backend.purchase.dto.response;

import java.math.BigDecimal;
import java.util.UUID;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PurchaseItemResponse {
    private UUID id;
    private UUID productId;
    private String productName;
    private String unitAbbreviation;
    private String unitName;
    private BigDecimal quantity;
    private BigDecimal unitCost;
    private BigDecimal subtotal;
    private BigDecimal packagePrice;
    private Integer unitsPerPackage;
    private java.time.LocalDate expirationDate;
}
