package com.bodega95.backend.production.dto.response;

import java.math.BigDecimal;
import java.util.UUID;

import com.bodega95.backend.production.entity.ProductionItemType;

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
public class ProductionItemResponse {

    private UUID id;

    private UUID productId;

    private String productName;
    private String unitAbbreviation;
    private String unitName;

    private ProductionItemType type;

    private BigDecimal quantity;
}