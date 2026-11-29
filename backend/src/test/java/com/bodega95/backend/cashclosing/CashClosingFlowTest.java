package com.bodega95.backend.cashclosing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import com.bodega95.backend.cashclosing.dto.requests.CashClosingRequest;
import com.bodega95.backend.cashclosing.dto.requests.CashExpenseRequest;
import com.bodega95.backend.cashclosing.dto.response.CashClosingPreviewResponse;
import com.bodega95.backend.cashclosing.dto.response.CashClosingResponse;
import com.bodega95.backend.cashclosing.service.CashClosingService;
import com.bodega95.backend.common.exception.BusinessException;
import com.bodega95.backend.common.exception.DuplicateResourceException;
import com.bodega95.backend.sale.dto.requests.SaleItemRequest;
import com.bodega95.backend.sale.dto.requests.SaleRequest;
import com.bodega95.backend.sale.entity.PaymentMethod;
import com.bodega95.backend.sale.entity.SaleType;
import com.bodega95.backend.sale.service.SaleService;
import com.bodega95.backend.support.IntegrationTestBase;

/**
 * Cierre de caja diario (Bodega 95). La base de pruebas se reutiliza entre
 * ejecuciones y solo se permite un cierre por día, así que cada prueba usa
 * un día pasado al azar; las ventas de ese día se registran como ventas
 * sin conexión con la hora de ese día.
 */
@AutoConfigureMockMvc
class CashClosingFlowTest extends IntegrationTestBase {

    @Autowired private CashClosingService cashClosingService;
    @Autowired private SaleService saleService;
    @Autowired private MockMvc mvc;

    private static LocalDate randomPastDay() {
        return LocalDate.now().minusDays(ThreadLocalRandom.current().nextInt(400, 40000));
    }

    private void sellOn(LocalDate day, UUID productId, int quantity,
            PaymentMethod method, String cash, SaleType type, String location) {

        saleService.create(SaleRequest.builder()
                .items(List.of(SaleItemRequest.builder()
                        .productId(productId)
                        .quantity(BigDecimal.valueOf(quantity))
                        .specialPrice(false)
                        .build()))
                .paymentMethod(method)
                .cashAmount(cash == null ? null : new BigDecimal(cash))
                .saleType(type)
                .deliveryLocation(location)
                .clientRequestId(UUID.randomUUID())
                .offlineCreatedAt(OffsetDateTime.of(day, LocalTime.of(10, 0),
                        ZoneId.systemDefault().getRules().getOffset(day.atTime(10, 0))))
                .build());
    }

    @Test
    void cierreConBase200000CuadraYNoSePuedeRepetir() {

        LocalDate day = randomPastDay();
        UUID empanada = saleProduct("2500", "100").getId();
        UUID tinto = saleProduct("1500", "100").getId();

        // 2 empanadas + 1 tinto en efectivo = 6.500
        sellOn(day, empanada, 2, PaymentMethod.CASH, null, SaleType.TABLE, null);
        sellOn(day, tinto, 1, PaymentMethod.CASH, null, SaleType.TABLE, null);
        // Domicilio por Nequi: 2.500 + 1.000
        sellOn(day, empanada, 1, PaymentMethod.TRANSFER, null, SaleType.DELIVERY, "37");
        // Mixto: 5.000 → 2.000 efectivo + 3.000 Nequi
        sellOn(day, empanada, 2, PaymentMethod.MIXED, "2000", SaleType.TAKEAWAY, null);

        cashClosingService.addExpense(CashExpenseRequest.builder()
                .businessDate(day).description("Hielo").amount(new BigDecimal("3000")).build());

        CashClosingPreviewResponse preview = cashClosingService.preview(day);
        assertThat(preview.salesCount()).isEqualTo(4);
        assertThat(preview.totalSales()).isEqualByComparingTo("15000");
        assertThat(preview.cashSales()).isEqualByComparingTo("8500");
        assertThat(preview.transferSales()).isEqualByComparingTo("6500");
        assertThat(preview.deliveryCount()).isEqualTo(1);
        assertThat(preview.deliveryFees()).isEqualByComparingTo("1000");
        assertThat(preview.cashExpenses()).isEqualByComparingTo("3000");
        assertThat(preview.cashSalesMinusExpenses()).isEqualByComparingTo("5500");
        assertThat(preview.expenses()).hasSize(1);
        assertThat(preview.closing()).isNull();

        // La base sale del cierre anterior (la base de pruebas puede tener
        // cierres viejos); si no hay ninguno, se usa la que se escribe.
        BigDecimal base = preview.openingBase() != null
                ? preview.openingBase()
                : new BigDecimal("200000");
        // esperado = base + 8.500 - 3.000; se cuentan 500 menos.
        BigDecimal counted = base.add(new BigDecimal("5000"));

        UUID requestId = UUID.randomUUID();
        CashClosingRequest request = CashClosingRequest.builder()
                .businessDate(day)
                .openingBase(new BigDecimal("200000"))
                .countedCash(counted)
                .cashLeft(new BigDecimal("150000").min(counted))
                .countedTransfer(new BigDecimal("6500"))
                .observations("  Todo bien  ")
                .clientRequestId(requestId)
                .build();

        CashClosingResponse closing = cashClosingService.close(request);
        assertThat(closing.openingBase()).isEqualByComparingTo(base);
        assertThat(closing.expectedCash()).isEqualByComparingTo(base.add(new BigDecimal("5500")));
        assertThat(closing.cashLeft()).isEqualByComparingTo(new BigDecimal("150000").min(counted));
        assertThat(closing.withdrawn()).isEqualByComparingTo(counted.subtract(closing.cashLeft()));
        assertThat(closing.cashDifference()).isEqualByComparingTo("-500");
        assertThat(closing.transferDifference()).isEqualByComparingTo("0");
        assertThat(closing.observations()).isEqualTo("Todo bien");
        assertThat(closing.createdByUsername()).isEqualTo(ADMIN);

        // Reenvío del mismo cierre: devuelve el mismo, no falla.
        assertThat(cashClosingService.close(request).id()).isEqualTo(closing.id());

        // Otro cierre el mismo día: no.
        assertThatThrownBy(() -> cashClosingService.close(CashClosingRequest.builder()
                .businessDate(day)
                .openingBase(BigDecimal.ZERO)
                .countedCash(BigDecimal.ZERO)
                .build()))
                .isInstanceOf(DuplicateResourceException.class);

        // Con la caja cerrada no se anotan más gastos ese día.
        assertThatThrownBy(() -> cashClosingService.addExpense(CashExpenseRequest.builder()
                .businessDate(day).description("Bolsas").amount(BigDecimal.TEN).build()))
                .isInstanceOf(BusinessException.class);

        assertThat(cashClosingService.isClosed(day)).isTrue();
        assertThat(cashClosingService.preview(day).closing().id()).isEqualTo(closing.id());
        assertThat(cashClosingService.findClosings(day, day))
                .extracting(response -> response.id()).containsExactly(closing.id());
    }

    @Test
    void laBaseDeHoyEsLoQueSeDejoEnLaCajaAyerYSinTransferenciaNoHayDiferencia() {

        LocalDate yesterday = randomPastDay();
        LocalDate today = yesterday.plusDays(1);

        // Ayer: se contaron 60.000 y se dejaron 50.000 (se retiraron 10.000).
        CashClosingResponse first = cashClosingService.close(CashClosingRequest.builder()
                .businessDate(yesterday)
                .openingBase(new BigDecimal("60000"))
                .countedCash(new BigDecimal("60000"))
                .cashLeft(new BigDecimal("50000"))
                .build());
        assertThat(first.withdrawn()).isEqualByComparingTo(
                first.countedCash().subtract(new BigDecimal("50000")));

        CashClosingPreviewResponse preview = cashClosingService.preview(today);
        assertThat(preview.openingBase()).isEqualByComparingTo("50000");
        assertThat(preview.openingBaseFrom()).isEqualTo(yesterday);

        // Hoy: la base escrita se ignora; sin ventas se esperan 50.000.
        CashClosingResponse closing = cashClosingService.close(CashClosingRequest.builder()
                .businessDate(today)
                .openingBase(new BigDecimal("999999"))
                .countedCash(new BigDecimal("50000"))
                .build());

        assertThat(closing.salesCount()).isZero();
        assertThat(closing.openingBase()).isEqualByComparingTo("50000");
        assertThat(closing.expectedCash()).isEqualByComparingTo("50000");
        assertThat(closing.cashDifference()).isEqualByComparingTo("0");
        assertThat(closing.cashLeft()).as("sin valor: se deja todo").isEqualByComparingTo("50000");
        assertThat(closing.withdrawn()).isEqualByComparingTo("0");
        assertThat(closing.countedTransfer()).isNull();
        assertThat(closing.transferDifference()).isNull();
    }

    @Test
    void noSePuedeDejarMasDeLoContado() {

        assertThatThrownBy(() -> cashClosingService.close(CashClosingRequest.builder()
                .businessDate(randomPastDay())
                .openingBase(BigDecimal.ZERO)
                .countedCash(new BigDecimal("1000"))
                .cashLeft(new BigDecimal("2000"))
                .build()))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void elVendedorSoloTrabajaConLaCajaDeHoy() {

        LocalDate day = randomPastDay();
        loginAs(newSeller(), "SELLER");

        assertThatThrownBy(() -> cashClosingService.preview(day))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> cashClosingService.addExpense(CashExpenseRequest.builder()
                .businessDate(day).description("Hielo").amount(BigDecimal.TEN).build()))
                .isInstanceOf(BusinessException.class);

        assertThat(cashClosingService.preview(null).businessDate()).isEqualTo(LocalDate.now());
    }

    @Test
    void noSePermitenFechasFuturas() {

        LocalDate tomorrow = LocalDate.now().plusDays(1);

        assertThatThrownBy(() -> cashClosingService.preview(tomorrow))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void historialDeCierresSoloParaAdmin() throws Exception {

        mvc.perform(get("/api/cash-closings").with(user("vendedor").roles("SELLER")))
                .andExpect(status().isForbidden());
        // Por ahora el vendedor no ve los totales del día ni cierra la caja.
        mvc.perform(get("/api/cash-closings/preview").with(user("vendedor").roles("SELLER")))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/cash-closings").with(user("vendedor").roles("SELLER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"openingBase\":0,\"countedCash\":0}"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/cash-closings/preview").with(user("admintest").roles("ADMIN")))
                .andExpect(status().isOk());
        mvc.perform(get("/api/cash-expenses").with(user("vendedor").roles("SELLER")))
                .andExpect(status().isOk());
        mvc.perform(get("/api/cash-closings").with(user("admintest").roles("ADMIN")))
                .andExpect(status().isOk());
    }

    @Test
    void permisosDelVendedorEnCajaComprasYVencimientos() throws Exception {

        var seller = user("vendedor").roles("SELLER");
        String yesterday = LocalDate.now().minusDays(1).toString();

        // Puede anotar gastos de hoy y ver lo que vence (no tiene montos).
        mvc.perform(post("/api/cash-expenses").with(seller)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"description\":\"Hielo\",\"amount\":2000}"))
                .andExpect(status().isCreated());
        mvc.perform(get("/api/expiring-products").with(seller))
                .andExpect(status().isOk());
        // Puede saber si la caja de hoy ya se cerró (sin ver montos).
        mvc.perform(get("/api/cash-expenses/closed").with(seller))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers
                        .jsonPath("$.closed").isBoolean());

        // No puede anotar gastos de días anteriores.
        mvc.perform(post("/api/cash-expenses").with(seller)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"businessDate\":\"" + yesterday + "\",\"description\":\"Hielo\",\"amount\":2000}"))
                .andExpect(status().isBadRequest());

        // Compras, historial de ventas y productos (editar): solo ADMIN.
        mvc.perform(get("/api/purchases").with(seller)).andExpect(status().isForbidden());
        mvc.perform(post("/api/purchases").with(seller)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/sales").with(seller)).andExpect(status().isForbidden());
        mvc.perform(post("/api/products").with(seller)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());
    }
}
