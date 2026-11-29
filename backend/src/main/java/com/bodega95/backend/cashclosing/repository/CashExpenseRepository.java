package com.bodega95.backend.cashclosing.repository;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.bodega95.backend.cashclosing.entity.CashExpense;

public interface CashExpenseRepository extends JpaRepository<CashExpense, UUID> {

    @EntityGraph(attributePaths = {"createdBy"})
    List<CashExpense> findByBusinessDateOrderByCreatedAtAsc(LocalDate businessDate);

    @Query("select coalesce(sum(e.amount), 0) from CashExpense e where e.businessDate = :date")
    BigDecimal sumByBusinessDate(@Param("date") LocalDate date);

    Optional<CashExpense> findByClientRequestId(UUID clientRequestId);
}
