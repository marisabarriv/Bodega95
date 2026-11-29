package com.bodega95.backend.purchase.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Lote comprado que vence pronto (o venció hace poco). Sin valores de
 * dinero: lo ve también el vendedor en Inventario.
 *
 * lotRemaining es una ESTIMACIÓN de cuántas unidades quedan de este lote:
 * el sistema no sabe de qué lote salió cada venta, así que supone que se
 * vende primero lo más viejo (primero en entrar, primero en salir).
 * currentStock son las existencias totales del producto.
 */
public record ExpiringProductResponse(
        UUID productId,
        String productName,
        String unitAbbreviation,
        LocalDate expirationDate,
        BigDecimal purchasedQuantity,
        LocalDateTime purchasedAt,
        BigDecimal lotRemaining,
        BigDecimal currentStock) {
}
