package com.bodega95.backend.sale.dto.response;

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
public class SaleItemResponse {

    private UUID id;

    private UUID productId;

    private String productName;
    private String unitAbbreviation;
    private String unitName;

    private BigDecimal quantity;

    private BigDecimal unitPrice;

    private BigDecimal discountPercentage;

    private BigDecimal finalUnitPrice;

    private BigDecimal subtotal;
    /** Categoría del producto (para exportar a Excel). */
    private String categoryName;
}
