package com.bodega95.backend.purchase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.bodega95.backend.common.exception.BusinessException;
import com.bodega95.backend.product.repository.ProductRepository;
import com.bodega95.backend.purchase.controller.ExpiringProductController;
import com.bodega95.backend.purchase.dto.requests.PurchaseItemRequest;
import com.bodega95.backend.purchase.dto.requests.PurchaseRequest;
import com.bodega95.backend.purchase.dto.response.PurchaseItemResponse;
import com.bodega95.backend.purchase.dto.response.PurchaseResponse;
import com.bodega95.backend.purchase.service.PurchaseService;
import com.bodega95.backend.sale.entity.PaymentMethod;
import com.bodega95.backend.support.IntegrationTestBase;

/** Bodega 95: proveedor, quién pagó, compra por paquete y vencimiento. */
class PurchaseDetailsTest extends IntegrationTestBase {

    @Autowired private PurchaseService purchaseService;
    @Autowired private ProductRepository productRepository;
    @Autowired private ExpiringProductController expiringProducts;
    @Autowired private com.bodega95.backend.sale.service.SaleService saleService;

    @Test
    void dosPaquetesDeSalserasA6200Con50UnidadesCuestan124CadaUna() {

        UUID salsera = saleProduct("500", "0").getId();
        LocalDate expiration = LocalDate.now().plusDays(2);

        PurchaseResponse purchase = purchaseService.create(PurchaseRequest.builder()
                .total(new BigDecimal("12400"))
                .supplier("  Distriloiza Bovea ")
                .paidBy("Lorena")
                .paymentMethod(PaymentMethod.TRANSFER)
                .items(List.of(PurchaseItemRequest.builder()
                        .productId(salsera)
                        .quantity(new BigDecimal("100"))
                        .packagePrice(new BigDecimal("6200"))
                        .unitsPerPackage(50)
                        .expirationDate(expiration)
                        .build()))
                .build());

        PurchaseItemResponse item = purchase.getItems().get(0);
        assertThat(item.getUnitCost()).isEqualByComparingTo("124");
        assertThat(item.getPackagePrice()).isEqualByComparingTo("6200");
        assertThat(item.getUnitsPerPackage()).isEqualTo(50);
        assertThat(item.getExpirationDate()).isEqualTo(expiration);
        assertThat(purchase.getSupplier()).isEqualTo("Distriloiza Bovea");
        assertThat(purchase.getPaidBy()).isEqualTo("Lorena");
        assertThat(purchase.getPaymentMethod()).isEqualTo(PaymentMethod.TRANSFER);
        assertThat(stock(salsera)).isEqualByComparingTo("100");

        // El costo del producto queda con el de la última compra.
        assertThat(productRepository.findById(salsera).orElseThrow().getPurchasePrice())
                .isEqualByComparingTo("124");

        // Aparece en "vence pronto" (3 días).
        assertThat(expiringProducts.findExpiring(3))
                .anySatisfy(lot -> {
                    assertThat(lot.productId()).isEqualTo(salsera);
                    assertThat(lot.expirationDate()).isEqualTo(expiration);
                    assertThat(lot.lotRemaining()).isEqualByComparingTo("100");
                    assertThat(lot.currentStock()).isEqualByComparingTo("100");
                });
        assertThat(expiringProducts.findExpiring(1))
                .noneSatisfy(lot -> assertThat(lot.productId()).isEqualTo(salsera));
    }

    @Test
    void editarElProductoNoBorraElCostoDeLaUltimaCompra() {

        var salsera = saleProduct("500", "0");
        purchaseService.create(PurchaseRequest.builder()
                .total(new BigDecimal("6200"))
                .items(List.of(PurchaseItemRequest.builder()
                        .productId(salsera.getId())
                        .quantity(new BigDecimal("50"))
                        .packagePrice(new BigDecimal("6200"))
                        .unitsPerPackage(50)
                        .build()))
                .build());

        // El socio cambia el precio de venta: el costo sigue en $124.
        productService.update(salsera.getId(), product("Comida", "und", "600", null)
                .name(salsera.getName())
                .initialStock(null)
                .build());

        var saved = productRepository.findById(salsera.getId()).orElseThrow();
        assertThat(saved.getUnitPrice()).isEqualByComparingTo("600");
        assertThat(saved.getPurchasePrice()).isEqualByComparingTo("124");
    }

    @Test
    void paqueteIncompletoOSinCostoNoSeAcepta() {

        UUID producto = saleProduct("500", "0").getId();

        assertThatThrownBy(() -> purchaseService.create(PurchaseRequest.builder()
                .total(new BigDecimal("6200"))
                .items(List.of(PurchaseItemRequest.builder()
                        .productId(producto).quantity(new BigDecimal("50"))
                        .packagePrice(new BigDecimal("6200")).build()))
                .build()))
                .isInstanceOf(BusinessException.class);

        assertThatThrownBy(() -> purchaseService.create(PurchaseRequest.builder()
                .total(new BigDecimal("6200"))
                .items(List.of(PurchaseItemRequest.builder()
                        .productId(producto).quantity(new BigDecimal("50")).build()))
                .build()))
                .isInstanceOf(BusinessException.class);

        assertThat(stock(producto)).isEqualByComparingTo("0");
    }

    private void buy(UUID productId, String quantity, LocalDate expiration) {
        purchaseService.create(PurchaseRequest.builder()
                .total(new BigDecimal(quantity).multiply(new BigDecimal("1000")))
                .items(List.of(PurchaseItemRequest.builder()
                        .productId(productId)
                        .quantity(new BigDecimal(quantity))
                        .unitCost(new BigDecimal("1000"))
                        .expirationDate(expiration)
                        .build()))
                .build());
    }

    private java.util.Optional<com.bodega95.backend.purchase.dto.response.ExpiringProductResponse> lotOf(UUID productId) {
        return expiringProducts.findExpiring(3).stream()
                .filter(lot -> lot.productId().equals(productId))
                .findFirst();
    }

    @Test
    void deToditoCon10UnidadesYSolo2DelLoteQueVenceMuestra2() {

        UUID detodito = saleProduct("3000", "0").getId();

        // Lote viejo: 2 unidades que vencen mañana. Después llegan 8 más
        // que vencen en un mes.
        buy(detodito, "2", LocalDate.now().plusDays(1));
        buy(detodito, "8", LocalDate.now().plusDays(30));

        var lot = lotOf(detodito).orElseThrow();
        assertThat(lot.lotRemaining()).as("quedan del lote que vence").isEqualByComparingTo("2");
        assertThat(lot.currentStock()).as("hay en total").isEqualByComparingTo("10");

        // Se venden 3: primero sale lo más viejo, así que el lote que
        // vencía ya se vendió y deja de aparecer.
        saleService.create(com.bodega95.backend.sale.dto.requests.SaleRequest.builder()
                .items(List.of(com.bodega95.backend.sale.dto.requests.SaleItemRequest.builder()
                        .productId(detodito).quantity(new BigDecimal("3")).specialPrice(false).build()))
                .build());

        assertThat(lotOf(detodito)).isEmpty();
    }

    @Test
    void siSeVendeParteDelLoteMuestraLoQueQueda() {

        UUID detodito = saleProduct("3000", "0").getId();
        buy(detodito, "5", LocalDate.now().plusDays(2));

        saleService.create(com.bodega95.backend.sale.dto.requests.SaleRequest.builder()
                .items(List.of(com.bodega95.backend.sale.dto.requests.SaleItemRequest.builder()
                        .productId(detodito).quantity(new BigDecimal("3")).specialPrice(false).build()))
                .build());

        assertThat(lotOf(detodito).orElseThrow().lotRemaining()).isEqualByComparingTo("2");
    }
}
