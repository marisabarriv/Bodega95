import { apiRequest as request } from "./apiClient";

/**
 * Caja (Bodega 95): vista previa del cierre, cierre diario y gastos de caja.
 * El vendedor trabaja con el día de hoy; el historial de cierres y los días
 * anteriores son solo para ADMIN (regla del backend).
 */
const CashService = {

    /** Totales del día (date AAAA-MM-DD; sin fecha, hoy). */
    preview(date) {
        const query = date ? `?date=${date}` : "";
        return request(`/api/cash-closings/preview${query}`, {
            fallbackMessage: "No fue posible cargar la caja del día.",
        });
    },

    /** Guardar el cierre: { businessDate, openingBase, countedCash, countedTransfer, observations, clientRequestId }. */
    close(closing) {
        return request("/api/cash-closings", {
            method: "POST",
            body: closing,
            fallbackMessage: "No fue posible guardar el cierre de caja.",
        });
    },

    /** Historial de cierres (solo ADMIN) de un periodo { from, to }. */
    findClosings({ from, to } = {}) {
        const params = new URLSearchParams();
        if (from) params.set("from", from);
        if (to) params.set("to", to);
        const query = params.toString() ? `?${params}` : "";

        return request(`/api/cash-closings${query}`, {
            fallbackMessage: "No fue posible cargar los cierres de caja.",
        });
    },

    /** Gastos de caja de un día (sin fecha, hoy). Vendedor y ADMIN. */
    findExpenses(date) {
        const query = date ? `?date=${date}` : "";
        return request(`/api/cash-expenses${query}`, {
            fallbackMessage: "No fue posible cargar los gastos de caja.",
        });
    },

    /** { closed } — si la caja de hoy ya se cerró (sin montos). Vendedor y ADMIN. */
    isClosed(date) {
        const query = date ? `?date=${date}` : "";
        return request(`/api/cash-expenses/closed${query}`, {
            fallbackMessage: "No fue posible consultar la caja del día.",
        });
    },

    /** Anotar un gasto de caja: { businessDate, description, amount, clientRequestId }. */
    addExpense(expense) {
        return request("/api/cash-expenses", {
            method: "POST",
            body: expense,
            fallbackMessage: "No fue posible anotar el gasto.",
        });
    },
};

export default CashService;
