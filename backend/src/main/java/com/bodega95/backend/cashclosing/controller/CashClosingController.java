package com.bodega95.backend.cashclosing.controller;

import java.time.LocalDate;
import java.util.List;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.bodega95.backend.cashclosing.dto.requests.CashClosingRequest;
import com.bodega95.backend.cashclosing.dto.requests.CashExpenseRequest;
import com.bodega95.backend.cashclosing.dto.response.CashClosingPreviewResponse;
import com.bodega95.backend.cashclosing.dto.response.CashClosingResponse;
import com.bodega95.backend.cashclosing.dto.response.CashExpenseResponse;
import com.bodega95.backend.cashclosing.service.CashClosingService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * Cierre de caja y gastos de caja.
 * Vendedor y administrador: vista previa, cierre y gastos del día de hoy.
 * Solo administrador: historial de cierres (GET /api/cash-closings, ver
 * SecurityConfig) y días anteriores.
 */
@RestController
@RequiredArgsConstructor
public class CashClosingController {

    private final CashClosingService cashClosingService;

    @GetMapping("/api/cash-closings/preview")
    public CashClosingPreviewResponse preview(
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return cashClosingService.preview(date);
    }

    @PostMapping("/api/cash-closings")
    @ResponseStatus(HttpStatus.CREATED)
    public CashClosingResponse close(@Valid @RequestBody CashClosingRequest request) {
        return cashClosingService.close(request);
    }

    @GetMapping("/api/cash-closings")
    public List<CashClosingResponse> findClosings(
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return cashClosingService.findClosings(from, to);
    }

    @PostMapping("/api/cash-expenses")
    @ResponseStatus(HttpStatus.CREATED)
    public CashExpenseResponse addExpense(@Valid @RequestBody CashExpenseRequest request) {
        return cashClosingService.addExpense(request);
    }

    @GetMapping("/api/cash-expenses")
    public List<CashExpenseResponse> findExpenses(
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return cashClosingService.findExpenses(date);
    }
}
