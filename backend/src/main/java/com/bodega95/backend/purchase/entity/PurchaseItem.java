package com.bodega95.backend.purchase.entity;

import com.bodega95.backend.product.entity.Product;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.SuperBuilder;

import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "purchase_item")
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
public class PurchaseItem {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "purchase_id", nullable = false)
    private Purchase purchase;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal quantity;

    @Column(name = "unit_cost", nullable = false, precision = 12, scale = 2)
    private BigDecimal unitCost;

    /** Precio del paquete, si se compró por paquete. */
    @Column(name = "package_price", precision = 12, scale = 2)
    private BigDecimal packagePrice;

    /** Unidades que trae cada paquete. */
    @Column(name = "units_per_package")
    private Integer unitsPerPackage;

    /** Vencimiento del lote (opcional). */
    @Column(name = "expiration_date")
    private java.time.LocalDate expirationDate;
}