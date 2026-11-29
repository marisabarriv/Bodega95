// =========================================
// FORMATOS DE INVENTARIO
// Cantidades con la abreviatura de la unidad:
// "3 und", "2 paq", "2,5 kg", "1,5 L".
// =========================================

const WHOLE_ABBREVIATIONS = ["und", "#", "paq"];
const WHOLE_NAME_WORDS = ["unidad", "paquete"];

/**
 * Productos por unidad ("und"; "#" en datos antiguos) o por paquete ("paq"):
 * solo enteros. Peso o volumen (kg, g, L, ml): admiten decimales.
 */
export function isWholeUnit(unitAbbreviation, unitName) {

    const abbreviation = `${unitAbbreviation || ""}`.trim().toLowerCase();
    const name = `${unitName || ""}`.toLowerCase();

    return WHOLE_ABBREVIATIONS.includes(abbreviation)
        || WHOLE_NAME_WORDS.some((word) => name.includes(word));
}


/** Abreviatura que se muestra: "#" (datos antiguos) se muestra como "und". */
export function unitLabel(unitAbbreviation, unitName) {

    const abbreviation = `${unitAbbreviation || ""}`.trim();

    if (abbreviation === "#" || (!abbreviation && isWholeUnit("", unitName))) {
        return "und";
    }

    return abbreviation;
}


export function formatNumber(value) {

    return Number(value || 0).toLocaleString("es-CO", {
        maximumFractionDigits: 2,
    });
}


export function formatQuantity(value, unitAbbreviation, unitName) {

    const text = formatNumber(value);

    return `${text} ${unitLabel(unitAbbreviation, unitName)}`.trim();
}


export function formatDateTime(value) {

    if (!value) {
        return "Sin información";
    }

    return new Date(value).toLocaleString("es-CO", {
        dateStyle: "medium",
        timeStyle: "short",
    });
}


export const STATUS_INFO = {
    OUT: {
        label: "Agotado",
        icon: "✕",
        className: "inv-status-out",
        order: 0,
    },
    LOW: {
        label: "Stock bajo",
        icon: "!",
        className: "inv-status-low",
        order: 1,
    },
    OK: {
        label: "Suficiente",
        icon: "✓",
        className: "inv-status-ok",
        order: 2,
    },
};


export const MOVEMENT_TYPE_LABELS = {
    IN: "Entrada",
    OUT: "Salida",
};


export const SOURCE_TYPE_LABELS = {
    PURCHASE: "Compra",
    SALE: "Venta",
    PRODUCTION: "Producción",
    ORDER: "Pedido",
    ADJUSTMENT: "Ajuste",
};
