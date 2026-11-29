package com.bodega95.backend.sale.repository;

import com.bodega95.backend.sale.entity.Sale;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface SaleRepository extends JpaRepository<Sale, UUID> {

    /**
     * Ventas de un periodo, de la más reciente a la más antigua, con
     * vendedor, productos y unidades en la misma consulta (sin una
     * consulta adicional por cada venta).
     */
    @EntityGraph(attributePaths = {"createdBy", "items", "items.product", "items.product.unit", "items.product.category"})
    List<Sale> findByCreatedAtGreaterThanEqualAndCreatedAtLessThanOrderByCreatedAtDesc(
            LocalDateTime start, LocalDateTime endExclusive);

    /**
     * Totales de las ventas hechas en un periodo para el cierre de caja.
     * Cuenta la hora real de la venta: la de sin conexión si existe, si no
     * la de registro.
     */
    @Query("""
            select new com.bodega95.backend.sale.repository.SaleTotals(
                count(s),
                sum(s.total),
                sum(s.cashAmount),
                sum(s.transferAmount),
                sum(case when s.saleType = com.bodega95.backend.sale.entity.SaleType.DELIVERY
                         then 1 else 0 end),
                sum(s.deliveryFee))
            from Sale s
            where coalesce(s.offlineCreatedAt, s.createdAt) >= :start
              and coalesce(s.offlineCreatedAt, s.createdAt) < :endExclusive
            """)
    SaleTotals sumBetween(
            @Param("start") LocalDateTime start,
            @Param("endExclusive") LocalDateTime endExclusive);

    /** Venta ya registrada con ese identificador del dispositivo. */
    Optional<Sale> findByClientRequestId(UUID clientRequestId);
}
