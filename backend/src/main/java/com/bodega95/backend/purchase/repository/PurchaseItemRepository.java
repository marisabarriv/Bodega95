package com.bodega95.backend.purchase.repository;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.bodega95.backend.purchase.entity.PurchaseItem;

public interface PurchaseItemRepository extends JpaRepository<PurchaseItem, UUID> {

    /**
     * Lotes con vencimiento entre since y until (incluidos) de productos
     * activos que aún tienen existencias, del que vence primero al último.
     * purchasedAfter: cuánto se compró del mismo producto en compras
     * posteriores a la de este lote.
     */
    @Query("""
            select new com.bodega95.backend.purchase.repository.ExpiringLotRow(
                p.id, p.name, u.abbreviation, i.expirationDate, i.quantity,
                pu.createdAt, inv.quantity,
                (select coalesce(sum(later.quantity), 0)
                   from PurchaseItem later
                  where later.product = p
                    and later.purchase.createdAt > pu.createdAt))
            from PurchaseItem i
                join i.product p
                join p.unit u
                join i.purchase pu,
                com.bodega95.backend.inventory.entity.Inventory inv
            where inv.product = p
              and p.active = true
              and inv.quantity > 0
              and i.expirationDate between :since and :until
            order by i.expirationDate asc, p.name asc
            """)
    List<ExpiringLotRow> findExpiring(
            @Param("since") LocalDate since,
            @Param("until") LocalDate until);
}
