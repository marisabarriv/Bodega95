package com.bodega95.backend.config;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import com.bodega95.backend.common.util.UnitUtils;
import com.bodega95.backend.support.IntegrationTestBase;

/** Al arrancar, la app deja listas las categorías y unidades de Bodega 95. */
class InitialCatalogTest extends IntegrationTestBase {

    @Test
    void creaLasCategoriasDeBodega95() {
        for (String name : new String[] {
                "Café", "Comida", "Bebidas", "Cerveza", "Insumos y desechables", "Almuerzos" }) {
            assertThat(categoryRepository.existsByNameIgnoreCase(name)).as(name).isTrue();
        }
    }

    @Test
    void comidaBebidasYCafeVanPrimero() {
        int comida = order("Comida");
        int bebidas = order("Bebidas");
        int cafe = order("Café");

        assertThat(comida).isLessThan(bebidas);
        assertThat(bebidas).isLessThan(cafe);
        for (String other : new String[] { "Cerveza", "Insumos y desechables", "Almuerzos" }) {
            assertThat(order(other)).as(other).isGreaterThan(cafe);
        }
    }

    private int order(String name) {
        return categoryRepository.findAll().stream()
                .filter(category -> category.getName().equalsIgnoreCase(name))
                .findFirst().orElseThrow().getDisplayOrder();
    }

    @Test
    void creaLasUnidadesDeBodega95() {
        // "Unidad" es "und" (o "#" en una base antigua donde ya existía).
        assertThat(unitRepository.findByNameIgnoreCase("Unidad"))
                .hasValueSatisfying(unit -> assertThat(UnitUtils.isWholeUnit(unit)).isTrue());
        assertThat(unitRepository.findByAbbreviationIgnoreCase("und"))
                .hasValueSatisfying(unit -> assertThat(UnitUtils.isWholeUnit(unit)).isTrue());

        assertThat(unitRepository.findByAbbreviationIgnoreCase("kg"))
                .hasValueSatisfying(unit -> assertThat(UnitUtils.isDecimalUnit(unit)).isTrue());
        assertThat(unitRepository.findByAbbreviationIgnoreCase("L"))
                .hasValueSatisfying(unit -> assertThat(UnitUtils.isDecimalUnit(unit)).isTrue());
        assertThat(unitRepository.findByAbbreviationIgnoreCase("paq"))
                .hasValueSatisfying(unit -> assertThat(UnitUtils.isWholeUnit(unit)).isTrue());
        assertThat(unitRepository.findByAbbreviationIgnoreCase("oz"))
                .hasValueSatisfying(unit -> assertThat(UnitUtils.isDecimalUnit(unit)).isTrue());
    }
}
