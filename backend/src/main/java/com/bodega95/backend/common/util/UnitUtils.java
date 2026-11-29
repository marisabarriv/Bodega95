package com.bodega95.backend.common.util;

import java.util.Locale;
import java.util.Set;

import com.bodega95.backend.unit.entity.Unit;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;

/**
 * Reglas de unidades de Bodega 95:
 * - Por unidad ("und", también "#" de datos antiguos) o por paquete ("paq")
 *   → solo cantidades enteras (tintos, empanadas, gaseosas...).
 * - Por peso o volumen (kg, g, L, ml; "m" se acepta por compatibilidad)
 *   → admiten decimales (café, leche, azúcar...).
 */
@NoArgsConstructor(access = AccessLevel.PRIVATE)
public final class UnitUtils {

    private static final Set<String> WHOLE_ABBREVIATIONS =
            Set.of("und", "#", "paq");

    private static final Set<String> WHOLE_NAME_WORDS =
            Set.of("unidad", "paquete");

    private static final Set<String> DECIMAL_ABBREVIATIONS =
            Set.of("kg", "g", "l", "ml", "oz", "m");

    private static final Set<String> DECIMAL_NAME_WORDS =
            Set.of("kilogramo", "gramo", "litro", "mililitro", "onza", "metro");

    /** true si la unidad se cuenta en enteros (und, #, paq). */
    public static boolean isWholeUnit(Unit unit) {

        if (unit == null) {
            return false;
        }

        return WHOLE_ABBREVIATIONS.contains(abbreviation(unit))
                || nameContainsAny(unit, WHOLE_NAME_WORDS);
    }

    /** true si la unidad admite decimales (kg, g, L, ml, oz y m). */
    public static boolean isDecimalUnit(Unit unit) {

        if (unit == null || isWholeUnit(unit)) {
            return false;
        }

        return DECIMAL_ABBREVIATIONS.contains(abbreviation(unit))
                || nameContainsAny(unit, DECIMAL_NAME_WORDS);
    }

    private static String abbreviation(Unit unit) {

        return unit.getAbbreviation() != null
                ? unit.getAbbreviation().trim().toLowerCase(Locale.ROOT)
                : "";
    }

    private static boolean nameContainsAny(Unit unit, Set<String> words) {

        String name = unit.getName() != null
                ? unit.getName().toLowerCase(Locale.ROOT)
                : "";

        return words.stream().anyMatch(name::contains);
    }
}
