package com.bodega95.backend.purchase.entity;

import java.util.UUID;

import com.bodega95.backend.common.entity.AuditableEntity;
import com.bodega95.backend.user.entity.User;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.SuperBuilder;

import java.math.BigDecimal;

@Entity
@Table(name = "purchase")
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
public class Purchase extends AuditableEntity {

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal total;

    @Column(length = 255)
    private String observations;

    @OneToMany(mappedBy = "purchase", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private java.util.List<PurchaseItem> items = new java.util.ArrayList<>();

    /** Usuario que registró la compra. NULL en compras anteriores a V15. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by")
    private User createdBy;

    /**
     * Identificador que genera el dispositivo para esta operación. Si llega
     * dos veces (reintento tras un corte de conexión), no se repite.
     */
    @Column(name = "client_request_id", unique = true)
    private UUID clientRequestId;

    /** A quién se le compró. */
    @Column(length = 100)
    private String supplier;

    /** Socio que pagó la compra. */
    @Column(name = "paid_by", length = 50)
    private String paidBy;

    /** Cómo se pagó: efectivo, transferencia o mixto. */
    @Enumerated(EnumType.STRING)
    @Column(name = "payment_method", length = 20)
    private com.bodega95.backend.sale.entity.PaymentMethod paymentMethod;
}
