package com.bodega95.backend.cashclosing.dto.requests;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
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
public class CashExpenseRequest {

    /** Día del gasto. Sin valor: hoy. */
    private LocalDate businessDate;

    @NotBlank(message = "Escribe en qué se gastó.")
    @Size(max = 150, message = "La descripción no puede superar los 150 caracteres.")
    private String description;

    @NotNull(message = "El valor es obligatorio.")
    @DecimalMin(value = "0.01", message = "El valor debe ser mayor que cero.")
    private BigDecimal amount;

    private UUID clientRequestId;
}
