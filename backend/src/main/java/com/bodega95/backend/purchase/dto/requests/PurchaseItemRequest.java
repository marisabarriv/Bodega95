package com.bodega95.backend.purchase.dto.requests;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.math.BigDecimal;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PurchaseItemRequest {

    @NotNull(message = "El producto es obligatorio.")
    private UUID productId;

    @NotNull(message = "La cantidad es obligatoria.")
    @DecimalMin(
            value = "0.01",
            message = "La cantidad debe ser mayor que cero."
    )
    private BigDecimal quantity;

    /**
     * Costo por unidad. Obligatorio si no se compró por paquete; si llegan
     * packagePrice y unitsPerPackage, lo calcula el servidor.
     */
    @DecimalMin(
            value = "0.01",
            message = "El costo unitario debe ser mayor que cero."
    )
    private BigDecimal unitCost;

    /** Precio de un paquete (opcional, junto con unitsPerPackage). */
    @DecimalMin(
            value = "0.01",
            message = "El precio del paquete debe ser mayor que cero."
    )
    private BigDecimal packagePrice;

    /** Unidades por paquete (opcional, junto con packagePrice). */
    @jakarta.validation.constraints.Min(
            value = 1,
            message = "Las unidades por paquete deben ser al menos 1."
    )
    private Integer unitsPerPackage;

    /** Vencimiento del lote (opcional). */
    private java.time.LocalDate expirationDate;
}