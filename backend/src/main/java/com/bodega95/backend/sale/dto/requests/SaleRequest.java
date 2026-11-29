package com.bodega95.backend.sale.dto.requests;

import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.DecimalMin;
import java.math.BigDecimal;

import com.bodega95.backend.sale.entity.PaymentMethod;
import com.bodega95.backend.sale.entity.SaleType;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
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
public class SaleRequest {

    @Size(max = 255, message = "Las observaciones no pueden superar los 255 caracteres.")
    private String observations;

    @NotNull(message = "Los productos de la venta son obligatorios.")
    @NotEmpty(message = "La venta debe tener al menos un producto.")
    private List<@Valid SaleItemRequest> items;

    /**
     * Opcional. Identificador único que genera el dispositivo. Si llega
     * una venta con un identificador ya registrado, se devuelve la venta
     * existente en lugar de crear otra.
     */
    private UUID clientRequestId;

    /** Opcional. Hora en que se hizo la venta sin conexión (con zona horaria). */
    private OffsetDateTime offlineCreatedAt;

    /** Efectivo, transferencia (Nequi) o mixto. */
    @NotNull(message = "El medio de pago es obligatorio.")
    private PaymentMethod paymentMethod;

    /**
     * Solo en pago MIXTO: cuánto se pagó en efectivo. El resto del total
     * (calculado en el servidor) es la transferencia.
     */
    @DecimalMin(value = "0.01", message = "El valor en efectivo debe ser mayor que cero.")
    private BigDecimal cashAmount;

    /** Mesa, para llevar o domicilio. */
    @NotNull(message = "El tipo de venta es obligatorio.")
    private SaleType saleType;

    /** Bodega del domicilio (obligatoria si es domicilio). El valor lo fija el servidor. */
    @Size(max = 50, message = "La bodega no puede superar los 50 caracteres.")
    private String deliveryLocation;
}