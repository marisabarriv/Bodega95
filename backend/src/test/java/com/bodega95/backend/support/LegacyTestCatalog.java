package com.bodega95.backend.support;

import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import com.bodega95.backend.productcategory.entity.ProductCategory;
import com.bodega95.backend.productcategory.repository.ProductCategoryRepository;
import com.bodega95.backend.unit.entity.Unit;
import com.bodega95.backend.unit.repository.UnitRepository;

import lombok.RequiredArgsConstructor;

/**
 * Solo para PRUEBAS: la app ya no crea las categorías "Manta" y "Tela"
 * ni las unidades "#" y "m" (Bodega 95 usa und, kg, L y paq), pero las
 * pruebas de producción, personalizadas y ventas siguen usándolas como
 * ejemplo de producto entero y producto con decimales. Aquí se crean en
 * la base de pruebas si faltan.
 *
 * El nombre "Unidad" lo usa la unidad "und", por eso la unidad "#" de
 * prueba se llama "Unidad (#)" (en bases antiguas ya existe como "Unidad").
 * Al revés, en una base antigua donde "Unidad" es "#", la app no puede
 * crear "und" (el nombre es único); aquí se crea como "Unidad (und)" para
 * que saleProduct() funcione en cualquier base de pruebas.
 * Corre después de DataInitializer.
 */
@Component
@Order(Ordered.LOWEST_PRECEDENCE)
@Profile("test")
@RequiredArgsConstructor
public class LegacyTestCatalog implements CommandLineRunner {

    private final ProductCategoryRepository categoryRepository;
    private final UnitRepository unitRepository;

    @Override
    public void run(String... args) {
        category("Tela", 90);
        category("Manta", 91);
        unit("Unidad (#)", "#");
        unit("Metro", "m");
        unit("Unidad (und)", "und");
    }

    private void category(String name, int displayOrder) {
        if (categoryRepository.existsByNameIgnoreCase(name)) {
            return;
        }
        categoryRepository.save(ProductCategory.builder()
                .name(name)
                .description("Categoría de prueba.")
                .displayOrder(displayOrder)
                .active(true)
                .build());
    }

    private void unit(String name, String abbreviation) {
        if (unitRepository.existsByAbbreviationIgnoreCase(abbreviation)
                || unitRepository.existsByNameIgnoreCase(name)) {
            return;
        }
        unitRepository.save(Unit.builder()
                .name(name)
                .abbreviation(abbreviation)
                .active(true)
                .build());
    }
}
