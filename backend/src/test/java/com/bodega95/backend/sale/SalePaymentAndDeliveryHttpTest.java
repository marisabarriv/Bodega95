package com.bodega95.backend.sale;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.bodega95.backend.support.IntegrationTestBase;

/**
 * Bodega 95: medio de pago (efectivo, Nequi/transferencia, mixto), tipo de
 * venta y domicilio. El valor del domicilio lo fija el servidor
 * (app.delivery-fee = 1.000).
 */
@AutoConfigureMockMvc
class SalePaymentAndDeliveryHttpTest extends IntegrationTestBase {

    @Autowired private MockMvc mvc;

    private ResultActions sell(String json) throws Exception {
        return mvc.perform(post("/api/sales")
                .with(user("admintest").roles("ADMIN"))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json));
    }

    private static String items(UUID productId, int quantity) {
        return "\"items\":[{\"productId\":\"" + productId + "\",\"quantity\":" + quantity + "}]";
    }

    @Test
    void ventaEnMesaEnEfectivoTodoElTotalEsEfectivo() throws Exception {

        UUID empanada = saleProduct("2500", "20").getId();

        sell("{\"paymentMethod\":\"CASH\",\"saleType\":\"TABLE\"," + items(empanada, 2) + "}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.total").value(5000.0))
                .andExpect(jsonPath("$.cashAmount").value(5000.0))
                .andExpect(jsonPath("$.transferAmount").value(0.0))
                .andExpect(jsonPath("$.deliveryFee").value(0.0))
                .andExpect(jsonPath("$.saleType").value("TABLE"))
                .andExpect(jsonPath("$.sellerUsername").value("admintest"));
    }

    @Test
    void domicilioSinBodegaNoSeGuardaNiDescuentaInventario() throws Exception {

        UUID empanada = saleProduct("2500", "20").getId();

        sell("{\"paymentMethod\":\"CASH\",\"saleType\":\"DELIVERY\"," + items(empanada, 1) + "}")
                .andExpect(status().isBadRequest());
        sell("{\"paymentMethod\":\"CASH\",\"saleType\":\"DELIVERY\",\"deliveryLocation\":\"   \","
                + items(empanada, 1) + "}")
                .andExpect(status().isBadRequest());

        assertThat(stock(empanada)).isEqualByComparingTo("20");
    }

    @Test
    void domicilioPorNequiSumaElValorDelDomicilioYNoSePuedeForzarOtro() throws Exception {

        UUID gaseosa = saleProduct("3000", "20").getId();

        // El cliente intenta cobrar otro valor de domicilio: se ignora.
        sell("{\"paymentMethod\":\"TRANSFER\",\"saleType\":\"DELIVERY\",\"deliveryLocation\":\"37\","
                + "\"deliveryFee\":5000,\"total\":1," + items(gaseosa, 2) + "}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.total").value(7000.0))
                .andExpect(jsonPath("$.deliveryFee").value(1000.0))
                .andExpect(jsonPath("$.deliveryLocation").value("37"))
                .andExpect(jsonPath("$.paymentMethod").value("TRANSFER"))
                .andExpect(jsonPath("$.cashAmount").value(0.0))
                .andExpect(jsonPath("$.transferAmount").value(7000.0));

        assertThat(stock(gaseosa)).isEqualByComparingTo("18");
    }

    @Test
    void pagoMixtoRepartePorEfectivoYTransferencia() throws Exception {

        UUID empanada = saleProduct("2500", "20").getId();

        sell("{\"paymentMethod\":\"MIXED\",\"cashAmount\":2000,\"saleType\":\"TAKEAWAY\","
                + items(empanada, 2) + "}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.total").value(5000.0))
                .andExpect(jsonPath("$.cashAmount").value(2000.0))
                .andExpect(jsonPath("$.transferAmount").value(3000.0));

        // Sin efectivo, con todo el total en efectivo o con más del total: no.
        sell("{\"paymentMethod\":\"MIXED\",\"saleType\":\"TABLE\"," + items(empanada, 1) + "}")
                .andExpect(status().isBadRequest());
        sell("{\"paymentMethod\":\"MIXED\",\"cashAmount\":2500,\"saleType\":\"TABLE\","
                + items(empanada, 1) + "}")
                .andExpect(status().isBadRequest());
        sell("{\"paymentMethod\":\"MIXED\",\"cashAmount\":9000,\"saleType\":\"TABLE\","
                + items(empanada, 1) + "}")
                .andExpect(status().isBadRequest());

        assertThat(stock(empanada)).isEqualByComparingTo("18");
    }

    @Test
    void medioDePagoYTipoDeVentaSonObligatorios() throws Exception {

        UUID tinto = saleProduct("1500", "20").getId();

        sell("{\"saleType\":\"TABLE\"," + items(tinto, 1) + "}")
                .andExpect(status().isBadRequest());
        sell("{\"paymentMethod\":\"CASH\"," + items(tinto, 1) + "}")
                .andExpect(status().isBadRequest());
        sell("{\"paymentMethod\":\"TARJETA\",\"saleType\":\"TABLE\"," + items(tinto, 1) + "}")
                .andExpect(status().isBadRequest());
    }

    @Test
    void ventaSinConexionReenviadaNoSeDuplicaYConservaPagoYTipo() throws Exception {

        UUID tinto = saleProduct("1500", "20").getId();
        String json = "{\"clientRequestId\":\"" + UUID.randomUUID() + "\","
                + "\"offlineCreatedAt\":\"2026-11-27T09:15:00-05:00\","
                + "\"paymentMethod\":\"TRANSFER\",\"saleType\":\"TAKEAWAY\"," + items(tinto, 1) + "}";

        String first = sell(json).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String second = sell(json).andExpect(status().isCreated())
                .andExpect(jsonPath("$.paymentMethod").value("TRANSFER"))
                .andExpect(jsonPath("$.saleType").value("TAKEAWAY"))
                .andReturn().getResponse().getContentAsString();

        assertThat(com.jayway.jsonpath.JsonPath.<String>read(second, "$.id"))
                .isEqualTo(com.jayway.jsonpath.JsonPath.<String>read(first, "$.id"));
        assertThat(stock(tinto)).isEqualByComparingTo("19");
    }
}
