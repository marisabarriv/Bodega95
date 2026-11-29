package com.bodega95.backend.cashclosing.dto.requests;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CashClosingRequest {

    /** Día que se cierra. Sin valor: hoy. */
    private LocalDate businessDate;

    /**
     * Solo si no hay un cierre anterior (el primer día): base con la que
     * abrió la caja. Si hay cierre anterior se ignora: la base es lo que se
     * dejó en la caja en ese cierre.
     */
    @DecimalMin(value = "0", message = "La base inicial no puede ser negativa.")
    private BigDecimal openingBase;

    @NotNull(message = "El efectivo contado es obligatorio.")
    @DecimalMin(value = "0", message = "El efectivo contado no puede ser negativo.")
    private BigDecimal countedCash;

    /** Opcional: lo que se ve recibido en Nequi / transferencias. */
    @DecimalMin(value = "0", message = "Lo recibido por transferencia no puede ser negativo.")
    private BigDecimal countedTransfer;

    /**
     * Efectivo que se deja en la caja para mañana. Sin valor: todo lo
     * contado. Lo que no se deja se registra como retirado.
     */
    @DecimalMin(value = "0", message = "Lo que se deja en la caja no puede ser negativo.")
    private BigDecimal cashLeft;

    @Size(max = 255, message = "Las observaciones no pueden superar los 255 caracteres.")
    private String observations;

    /** Evita registrar dos veces el mismo cierre si se reenvía. */
    private UUID clientRequestId;
}
