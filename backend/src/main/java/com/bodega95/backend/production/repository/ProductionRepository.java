package com.bodega95.backend.production.repository;

import java.util.Optional;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import com.bodega95.backend.production.entity.Production;

@Repository
public interface ProductionRepository extends JpaRepository<Production, UUID> {

    /** Historial de producciones, de la más reciente a la más antigua. */
    @EntityGraph(attributePaths = {"createdBy"})
    List<Production> findAllByOrderByCreatedAtDesc();

    /** Operación ya registrada con ese identificador del dispositivo. */
    Optional<Production> findByClientRequestId(UUID clientRequestId);
}
