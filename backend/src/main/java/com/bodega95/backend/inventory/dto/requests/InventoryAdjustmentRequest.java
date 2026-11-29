package com.bodega95.backend.inventory.dto.requests;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Ajuste por conteo: la cantidad real que hay en bodega.
 * El sistema registra la entrada o salida de la diferencia.
 */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class InventoryAdjustmentRequest {

    @NotNull(message = "El producto es obligatorio.")
    private UUID productId;

    @NotNull(message = "La cantidad contada es obligatoria.")
    @PositiveOrZero(message = "La cantidad contada no puede ser negativa.")
    private BigDecimal countedQuantity;

    // Obligatorio: el administrador debe poder entender cada ajuste sin
    // estar en el local (por ejemplo, "Vencido" o "Dañado – vaso roto").
    @NotBlank(message = "Escribe el motivo del ajuste (por ejemplo, Vencido, Dañado o Error de conteo).")
    @Size(max = 150, message = "El motivo no puede superar los 150 caracteres.")
    private String reason;
}
