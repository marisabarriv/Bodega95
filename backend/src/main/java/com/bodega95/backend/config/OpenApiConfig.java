package com.bodega95.backend.config;

import org.springframework.context.annotation.Configuration;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.info.Info;

/** Título y descripción de la documentación de la API (Swagger). */
@Configuration
@OpenAPIDefinition(
        info = @Info(
                title = "Bodega 95 API",
                version = "1.0",
                description = "Ventas, inventario, compras y caja del punto de venta Bodega 95."
        )
)
public class OpenApiConfig {

}
