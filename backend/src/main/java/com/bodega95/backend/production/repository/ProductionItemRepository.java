package com.bodega95.backend.production.repository;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import com.bodega95.backend.production.entity.ProductionItem;

@Repository
public interface ProductionItemRepository extends JpaRepository<ProductionItem, UUID> {
}