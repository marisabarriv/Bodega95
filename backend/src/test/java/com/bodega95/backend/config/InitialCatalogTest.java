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
    }
}
