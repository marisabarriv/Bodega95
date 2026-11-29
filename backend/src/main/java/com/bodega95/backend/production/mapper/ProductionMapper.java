package com.bodega95.backend.production.mapper;

import com.bodega95.backend.production.dto.requests.ProductionRequest;
import com.bodega95.backend.production.dto.response.ProductionResponse;
import com.bodega95.backend.production.dto.response.ProductionItemResponse;
import com.bodega95.backend.production.entity.Production;
import com.bodega95.backend.production.entity.ProductionItem;

import org.mapstruct.BeanMapping;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;
import org.mapstruct.NullValuePropertyMappingStrategy;

@Mapper(componentModel = "spring")
public interface ProductionMapper {

    @Mapping(target = "id", ignore = true)
    @Mapping(target = "createdAt", ignore = true)
    @Mapping(target = "updatedAt", ignore = true)
    @Mapping(target = "items", ignore = true)
    @Mapping(target = "createdBy", ignore = true)
    Production toEntity(ProductionRequest request);

    @Mapping(target = "items", source = "items")
    @Mapping(target = "createdByUsername", source = "createdBy.username")
    ProductionResponse toResponse(Production production);

    @Mapping(target = "productId", source = "product.id")
    @Mapping(target = "productName", source = "product.name")
    @Mapping(target = "unitAbbreviation", source = "product.unit.abbreviation")
    @Mapping(target = "unitName", source = "product.unit.name")
    ProductionItemResponse toItemResponse(ProductionItem item);

    @BeanMapping(
        nullValuePropertyMappingStrategy =
            NullValuePropertyMappingStrategy.IGNORE
    )
    @Mapping(target = "id", ignore = true)
    @Mapping(target = "createdAt", ignore = true)
    @Mapping(target = "updatedAt", ignore = true)
    @Mapping(target = "items", ignore = true)
    @Mapping(target = "clientRequestId", ignore = true)
    @Mapping(target = "createdBy", ignore = true)
    void updateEntity(
        ProductionRequest request,
        @MappingTarget Production production
    );
}