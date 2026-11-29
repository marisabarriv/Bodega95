package com.bodega95.backend.purchase.controller;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.bodega95.backend.common.exception.BusinessException;
import com.bodega95.backend.purchase.dto.response.ExpiringProductResponse;
import com.bodega95.backend.purchase.repository.ExpiringLotRow;
import com.bodega95.backend.purchase.repository.PurchaseItemRepository;

import lombok.RequiredArgsConstructor;

/**
 * Productos que vencen pronto (ayuda para la visita sanitaria). Lo pueden
 * ver todos los usuarios con sesión: no muestra valores de dinero.
 */
@RestController
@RequiredArgsConstructor
public class ExpiringProductController {

    /** También se muestran los lotes vencidos en esta cantidad de días atrás. */
    private static final int RECENTLY_EXPIRED_DAYS = 7;

    private final PurchaseItemRepository purchaseItemRepository;

    @GetMapping("/api/expiring-products")
    @Transactional(readOnly = true)
    public List<ExpiringProductResponse> findExpiring(
            @RequestParam(defaultValue = "3") int days) {

        if (days < 0 || days > 60) {
            throw new BusinessException("Elige entre 0 y 60 días.");
        }

        LocalDate today = LocalDate.now();

        return purchaseItemRepository.findExpiring(
                        today.minusDays(RECENTLY_EXPIRED_DAYS), today.plusDays(days))
                .stream()
                .map(ExpiringProductController::estimate)
                .filter(lot -> lot.lotRemaining().signum() > 0)
                .toList();
    }

    /**
     * Cuánto queda del lote, suponiendo que se vende primero lo más viejo:
     * de las existencias actuales, lo comprado después de este lote es lo
     * más nuevo; lo que sobra (hasta la cantidad del lote) es de este lote.
     * Si da 0, el lote ya se vendió y no se muestra.
     */
    private static ExpiringProductResponse estimate(ExpiringLotRow row) {

        BigDecimal remaining = row.currentStock()
                .subtract(row.purchasedAfter())
                .max(BigDecimal.ZERO)
                .min(row.lotQuantity());

        return new ExpiringProductResponse(
                row.productId(),
                row.productName(),
                row.unitAbbreviation(),
                row.expirationDate(),
                row.lotQuantity(),
                row.purchasedAt(),
                remaining,
                row.currentStock());
    }
}
