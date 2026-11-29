package com.bodega95.backend.cashclosing.service;

import java.time.LocalDate;
import java.util.List;

import com.bodega95.backend.cashclosing.dto.requests.CashClosingRequest;
import com.bodega95.backend.cashclosing.dto.requests.CashExpenseRequest;
import com.bodega95.backend.cashclosing.dto.response.CashClosingPreviewResponse;
import com.bodega95.backend.cashclosing.dto.response.CashClosingResponse;
import com.bodega95.backend.cashclosing.dto.response.CashExpenseResponse;

/** Cierre de caja diario y gastos pagados con plata de la caja. */
public interface CashClosingService {

    /** Totales del día calculados con las ventas y los gastos de caja. */
    CashClosingPreviewResponse preview(LocalDate date);

    /** Guarda el cierre del día. Solo uno por día; no se edita ni se borra. */
    CashClosingResponse close(CashClosingRequest request);

    /** Historial de cierres de un periodo (solo ADMIN). */
    List<CashClosingResponse> findClosings(LocalDate from, LocalDate to);

    /** Anota un gasto pagado con plata de la caja. */
    CashExpenseResponse addExpense(CashExpenseRequest request);

    /** true si el día (hoy, si no se indica) ya tiene cierre de caja. */
    boolean isClosed(LocalDate date);

    /** Gastos de caja de un día. */
    List<CashExpenseResponse> findExpenses(LocalDate date);
}
