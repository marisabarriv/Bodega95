package com.bodega95.backend.cashclosing.repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import com.bodega95.backend.cashclosing.entity.CashClosing;

public interface CashClosingRepository extends JpaRepository<CashClosing, UUID> {

    @EntityGraph(attributePaths = {"createdBy"})
    Optional<CashClosing> findByBusinessDate(LocalDate businessDate);

    boolean existsByBusinessDate(LocalDate businessDate);

    @EntityGraph(attributePaths = {"createdBy"})
    List<CashClosing> findByBusinessDateBetweenOrderByBusinessDateDesc(
            LocalDate from, LocalDate to);

    Optional<CashClosing> findByClientRequestId(UUID clientRequestId);

    /** Último cierre antes de un día: de ahí sale la base de ese día. */
    Optional<CashClosing> findFirstByBusinessDateBeforeOrderByBusinessDateDesc(LocalDate day);
}
