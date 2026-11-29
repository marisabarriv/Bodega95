package com.bodega95.backend.cashclosing.entity;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import com.bodega95.backend.common.entity.AuditableEntity;
import com.bodega95.backend.user.entity.User;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.SuperBuilder;

/**
 * Cierre de caja de un día. Guarda lo que calculó el sistema y lo que se
 * contó. No se edita ni se borra.
 */
@Entity
@Table(name = "cash_closing")
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
public class CashClosing extends AuditableEntity {

    @Column(name = "business_date", nullable = false, unique = true)
    private LocalDate businessDate;

    @Column(name = "sales_count", nullable = false)
    private Integer salesCount;

    @Column(name = "total_sales", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalSales;

    @Column(name = "opening_base", nullable = false, precision = 12, scale = 2)
    private BigDecimal openingBase;

    @Column(name = "cash_sales", nullable = false, precision = 12, scale = 2)
    private BigDecimal cashSales;

    @Column(name = "transfer_sales", nullable = false, precision = 12, scale = 2)
    private BigDecimal transferSales;

    @Column(name = "delivery_count", nullable = false)
    private Integer deliveryCount;

    @Column(name = "delivery_fees", nullable = false, precision = 12, scale = 2)
    private BigDecimal deliveryFees;

    @Column(name = "cash_expenses", nullable = false, precision = 12, scale = 2)
    private BigDecimal cashExpenses;

    @Column(name = "expected_cash", nullable = false, precision = 12, scale = 2)
    private BigDecimal expectedCash;

    @Column(name = "counted_cash", nullable = false, precision = 12, scale = 2)
    private BigDecimal countedCash;

    @Column(name = "cash_difference", nullable = false, precision = 12, scale = 2)
    private BigDecimal cashDifference;

    /** Lo que se ve recibido en Nequi / transferencias. Opcional. */
    @Column(name = "counted_transfer", precision = 12, scale = 2)
    private BigDecimal countedTransfer;

    @Column(name = "transfer_difference", precision = 12, scale = 2)
    private BigDecimal transferDifference;

    /** Efectivo que se deja en la caja: la base del día siguiente. */
    @Column(name = "cash_left", nullable = false, precision = 12, scale = 2)
    private BigDecimal cashLeft;

    /** Efectivo que se sacó al cerrar (contado - lo que se deja). */
    @Column(name = "withdrawn", nullable = false, precision = 12, scale = 2)
    private BigDecimal withdrawn;

    @Column(length = 255)
    private String observations;

    @Column(name = "client_request_id", unique = true)
    private UUID clientRequestId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by")
    private User createdBy;
}
