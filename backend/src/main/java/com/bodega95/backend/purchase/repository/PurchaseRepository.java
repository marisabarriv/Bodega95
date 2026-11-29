package com.bodega95.backend.purchase.repository;

import java.util.Optional;

import com.bodega95.backend.purchase.entity.Purchase;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface PurchaseRepository extends JpaRepository<Purchase, UUID> {

    /** Historial de compras, de la más reciente a la más antigua. */
    @EntityGraph(attributePaths = {"createdBy"})
    List<Purchase> findAllByOrderByCreatedAtDesc();

    /** Operación ya registrada con ese identificador del dispositivo. */
    Optional<Purchase> findByClientRequestId(UUID clientRequestId);
}
