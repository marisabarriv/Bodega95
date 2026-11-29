package com.bodega95.backend.common.util;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import com.bodega95.backend.unit.entity.Unit;

/** Qué unidades se cuentan en enteros y cuáles admiten decimales. */
class UnitUtilsTest {

    private static Unit unit(String name, String abbreviation) {
        return Unit.builder().name(name).abbreviation(abbreviation).build();
    }

    @Test
    void unidadYPaqueteSonEnteros() {
        assertThat(UnitUtils.isWholeUnit(unit("Unidad", "und"))).isTrue();
        assertThat(UnitUtils.isWholeUnit(unit("Unidad", "#"))).isTrue();
        assertThat(UnitUtils.isWholeUnit(unit("Paquete", "paq"))).isTrue();
        assertThat(UnitUtils.isDecimalUnit(unit("Unidad", "und"))).isFalse();
        assertThat(UnitUtils.isDecimalUnit(unit("Paquete", "paq"))).isFalse();
    }

    @Test
    void pesoYVolumenAdmitenDecimales() {
        assertThat(UnitUtils.isDecimalUnit(unit("Kilogramo", "kg"))).isTrue();
        assertThat(UnitUtils.isDecimalUnit(unit("Gramo", "g"))).isTrue();
        assertThat(UnitUtils.isDecimalUnit(unit("Litro", "L"))).isTrue();
        assertThat(UnitUtils.isDecimalUnit(unit("Mililitro", "ml"))).isTrue();
        assertThat(UnitUtils.isDecimalUnit(unit("Metro", "m"))).isTrue();
        assertThat(UnitUtils.isWholeUnit(unit("Kilogramo", "kg"))).isFalse();
        assertThat(UnitUtils.isWholeUnit(unit("Litro", "L"))).isFalse();
    }

    @Test
    void sinUnidadNoEsNingunaDeLasDos() {
        assertThat(UnitUtils.isWholeUnit(null)).isFalse();
        assertThat(UnitUtils.isDecimalUnit(null)).isFalse();
    }
}
