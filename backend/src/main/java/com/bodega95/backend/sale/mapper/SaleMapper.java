package com.bodega95.backend.sale.mapper;

import com.bodega95.backend.sale.dto.requests.SaleRequest;
import com.bodega95.backend.sale.dto.response.SaleResponse;
import com.bodega95.backend.sale.dto.response.SaleItemResponse;
import com.bodega95.backend.sale.entity.Sale;
import com.bodega95.backend.sale.entity.SaleItem;

import org.mapstruct.BeanMapping;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;
import org.mapstruct.NullValuePropertyMappingStrategy;

@Mapper(componentModel = "spring")
public interface SaleMapper {

    @Mapping(target = "id", ignore = true)
    @Mapping(target = "createdAt", ignore = true)
    @Mapping(target = "updatedAt", ignore = true)
    @Mapping(target = "items", ignore = true)
    @Mapping(target = "total", ignore = true)
    @Mapping(target = "createdBy", ignore = true)
    @Mapping(target = "offlineCreatedAt", ignore = true)
    @Mapping(target = "cashAmount", ignore = true)
    @Mapping(target = "transferAmount", ignore = true)
    @Mapping(target = "deliveryFee", ignore = true)
    @Mapping(target = "paymentMethod", ignore = true)
    @Mapping(target = "saleType", ignore = true)
    @Mapping(target = "deliveryLocation", ignore = true)
    Sale toEntity(SaleRequest request);

    @Mapping(target = "items", source = "items")
    @Mapping(target = "sellerUsername", source = "createdBy.username")
    SaleResponse toResponse(Sale sale);

    @Mapping(target = "productId", source = "product.id")
    @Mapping(target = "productName", source = "product.name")
    @Mapping(target = "unitAbbreviation", source = "product.unit.abbreviation")
    @Mapping(target = "unitName", source = "product.unit.name")
    @Mapping(target = "categoryName", source = "product.category.name")
    SaleItemResponse toItemResponse(SaleItem item);

    @BeanMapping(
        nullValuePropertyMappingStrategy =
            NullValuePropertyMappingStrategy.IGNORE
    )
    @Mapping(target = "id", ignore = true)
    @Mapping(target = "createdAt", ignore = true)
    @Mapping(target = "updatedAt", ignore = true)
    @Mapping(target = "items", ignore = true)
    @Mapping(target = "total", ignore = true)
    @Mapping(target = "createdBy", ignore = true)
    @Mapping(target = "clientRequestId", ignore = true)
    @Mapping(target = "offlineCreatedAt", ignore = true)
    @Mapping(target = "cashAmount", ignore = true)
    @Mapping(target = "transferAmount", ignore = true)
    @Mapping(target = "deliveryFee", ignore = true)
    @Mapping(target = "paymentMethod", ignore = true)
    @Mapping(target = "saleType", ignore = true)
    @Mapping(target = "deliveryLocation", ignore = true)
    void updateEntity(
        SaleRequest request,
        @MappingTarget Sale sale
    );
}