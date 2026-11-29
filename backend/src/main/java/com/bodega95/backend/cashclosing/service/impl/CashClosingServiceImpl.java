package com.bodega95.backend.cashclosing.service.impl;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bodega95.backend.cashclosing.dto.requests.CashClosingRequest;
import com.bodega95.backend.cashclosing.dto.requests.CashExpenseRequest;
import com.bodega95.backend.cashclosing.dto.response.CashClosingPreviewResponse;
import com.bodega95.backend.cashclosing.dto.response.CashClosingResponse;
import com.bodega95.backend.cashclosing.dto.response.CashExpenseResponse;
import com.bodega95.backend.cashclosing.entity.CashClosing;
import com.bodega95.backend.cashclosing.entity.CashExpense;
import com.bodega95.backend.cashclosing.repository.CashClosingRepository;
import com.bodega95.backend.cashclosing.repository.CashExpenseRepository;
import com.bodega95.backend.cashclosing.service.CashClosingService;
import com.bodega95.backend.common.exception.BusinessException;
import com.bodega95.backend.common.exception.DuplicateResourceException;
import com.bodega95.backend.common.query.DateRange;
import com.bodega95.backend.sale.repository.SaleRepository;
import com.bodega95.backend.sale.repository.SaleTotals;
import com.bodega95.backend.security.util.SecurityUtils;
import com.bodega95.backend.user.entity.User;
import com.bodega95.backend.user.repository.UserRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
@Transactional
public class CashClosingServiceImpl implements CashClosingService {

    private static final DateTimeFormatter DAY =
            DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final CashClosingRepository closingRepository;
    private final CashExpenseRepository expenseRepository;
    private final SaleRepository saleRepository;
    private final UserRepository userRepository;

    // =========================================================
    // VISTA PREVIA
    // =========================================================

    @Override
    @Transactional(readOnly = true)
    public CashClosingPreviewResponse preview(LocalDate date) {

        LocalDate day = resolveDay(date);
        SaleTotals sales = salesOf(day);
        BigDecimal expenses = expensesOf(day);
        Optional<CashClosing> previous = previousClosing(day);

        return new CashClosingPreviewResponse(
                day,
                previous.map(c -> c.getCashLeft()).orElse(null),
                previous.map(c -> c.getBusinessDate()).orElse(null),
                sales.salesCount(),
                money(sales.total()),
                money(sales.cash()),
                money(sales.transfer()),
                sales.deliveryCount(),
                money(sales.deliveryFees()),
                expenses,
                money(sales.cash()).subtract(expenses),
                findExpenses(day),
                closingRepository.findByBusinessDate(day)
                        .map(CashClosingServiceImpl::toResponse)
                        .orElse(null));
    }

    // =========================================================
    // CERRAR CAJA
    // =========================================================

    @Override
    public CashClosingResponse close(CashClosingRequest request) {

        // Reenvío del mismo cierre (se cortó la conexión al guardarlo).
        if (request.getClientRequestId() != null) {
            Optional<CashClosing> existing =
                    closingRepository.findByClientRequestId(request.getClientRequestId());
            if (existing.isPresent()) {
                return toResponse(existing.get());
            }
        }

        LocalDate day = resolveDay(request.getBusinessDate());

        if (closingRepository.existsByBusinessDate(day)) {
            throw new DuplicateResourceException(
                    "La caja del " + DAY.format(day) + " ya se cerró. "
                            + "Un cierre guardado no se puede repetir ni cambiar.");
        }

        // Todo se recalcula aquí; del cliente solo se toma lo contado.
        SaleTotals sales = salesOf(day);
        BigDecimal cashSales = money(sales.cash());
        BigDecimal transferSales = money(sales.transfer());
        BigDecimal expenses = expensesOf(day);
        BigDecimal countedCash = money(request.getCountedCash());

        // La base es lo que se dejó en la caja en el cierre anterior. Solo
        // el primer día (sin cierre anterior) se toma la que se escribió.
        BigDecimal openingBase = previousClosing(day)
                .map(c -> c.getCashLeft())
                .orElseGet(() -> {
                    if (request.getOpeningBase() == null) {
                        throw new BusinessException(
                                "Es el primer cierre: escribe la base con la que abrió la caja.");
                    }
                    return money(request.getOpeningBase());
                });

        BigDecimal cashLeft = request.getCashLeft() == null
                ? countedCash
                : money(request.getCashLeft());

        if (cashLeft.compareTo(countedCash) > 0) {
            throw new BusinessException(
                    "No se puede dejar en la caja más de lo que se contó.");
        }

        BigDecimal expectedCash = openingBase.add(cashSales).subtract(expenses);

        BigDecimal countedTransfer = request.getCountedTransfer() == null
                ? null
                : money(request.getCountedTransfer());

        CashClosing closing = CashClosing.builder()
                .businessDate(day)
                .salesCount((int) sales.salesCount())
                .totalSales(money(sales.total()))
                .openingBase(openingBase)
                .cashSales(cashSales)
                .transferSales(transferSales)
                .deliveryCount((int) sales.deliveryCount())
                .deliveryFees(money(sales.deliveryFees()))
                .cashExpenses(expenses)
                .expectedCash(expectedCash)
                .countedCash(countedCash)
                .cashDifference(countedCash.subtract(expectedCash))
                .countedTransfer(countedTransfer)
                .transferDifference(countedTransfer == null
                        ? null
                        : countedTransfer.subtract(transferSales))
                .cashLeft(cashLeft)
                .withdrawn(countedCash.subtract(cashLeft))
                .observations(trimToNull(request.getObservations()))
                .clientRequestId(request.getClientRequestId())
                .createdBy(currentUser())
                .build();

        return toResponse(closingRepository.saveAndFlush(closing));
    }

    // =========================================================
    // HISTORIAL DE CIERRES
    // =========================================================

    @Override
    @Transactional(readOnly = true)
    public List<CashClosingResponse> findClosings(LocalDate from, LocalDate to) {

        DateRange range = DateRange.resolve(from, to);

        return closingRepository
                .findByBusinessDateBetweenOrderByBusinessDateDesc(
                        range.start().toLocalDate(),
                        range.endExclusive().toLocalDate().minusDays(1))
                .stream()
                .map(CashClosingServiceImpl::toResponse)
                .toList();
    }

    // =========================================================
    // GASTOS DE CAJA
    // =========================================================

    @Override
    public CashExpenseResponse addExpense(CashExpenseRequest request) {

        if (request.getClientRequestId() != null) {
            Optional<CashExpense> existing =
                    expenseRepository.findByClientRequestId(request.getClientRequestId());
            if (existing.isPresent()) {
                return toResponse(existing.get());
            }
        }

        LocalDate day = resolveDay(request.getBusinessDate());

        if (closingRepository.existsByBusinessDate(day)) {
            throw new BusinessException(
                    "La caja del " + DAY.format(day) + " ya se cerró; "
                            + "no se pueden anotar más gastos ese día.");
        }

        CashExpense expense = CashExpense.builder()
                .businessDate(day)
                .description(request.getDescription().trim())
                .amount(money(request.getAmount()))
                .clientRequestId(request.getClientRequestId())
                .createdBy(currentUser())
                .build();

        return toResponse(expenseRepository.saveAndFlush(expense));
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isClosed(LocalDate date) {
        return closingRepository.existsByBusinessDate(resolveDay(date));
    }

    @Override
    @Transactional(readOnly = true)
    public List<CashExpenseResponse> findExpenses(LocalDate date) {

        return expenseRepository
                .findByBusinessDateOrderByCreatedAtAsc(resolveDay(date))
                .stream()
                .map(CashClosingServiceImpl::toResponse)
                .toList();
    }

    // =========================================================
    // AYUDANTES
    // =========================================================

    /**
     * Día de trabajo: hoy si no se indica. No se permiten días futuros, y
     * el vendedor solo puede trabajar con el día de hoy (los días
     * anteriores los revisa o cierra un administrador).
     */
    private static LocalDate resolveDay(LocalDate requested) {

        LocalDate today = LocalDate.now();
        LocalDate day = requested != null ? requested : today;

        if (day.isAfter(today)) {
            throw new BusinessException("No se puede usar una fecha futura.");
        }

        if (!day.equals(today) && !SecurityUtils.isAdmin()) {
            throw new BusinessException(
                    "Solo un administrador puede trabajar con la caja de días anteriores.");
        }

        return day;
    }

    private Optional<CashClosing> previousClosing(LocalDate day) {
        return closingRepository.findFirstByBusinessDateBeforeOrderByBusinessDateDesc(day);
    }

    private SaleTotals salesOf(LocalDate day) {
        return saleRepository.sumBetween(
                day.atStartOfDay(), day.plusDays(1).atStartOfDay());
    }

    private BigDecimal expensesOf(LocalDate day) {
        return money(expenseRepository.sumByBusinessDate(day));
    }

    private User currentUser() {
        return SecurityUtils.currentUsername()
                .flatMap(userRepository::findByUsername)
                .orElse(null);
    }

    private static BigDecimal money(BigDecimal value) {
        return (value == null ? BigDecimal.ZERO : value)
                .setScale(2, RoundingMode.HALF_UP);
    }

    private static String trimToNull(String text) {
        return text == null || text.isBlank() ? null : text.trim();
    }

    private static String usernameOf(User user) {
        return user == null ? null : user.getUsername();
    }

    private static CashClosingResponse toResponse(CashClosing c) {
        return new CashClosingResponse(
                c.getId(),
                c.getBusinessDate(),
                c.getSalesCount(),
                c.getTotalSales(),
                c.getOpeningBase(),
                c.getCashSales(),
                c.getTransferSales(),
                c.getDeliveryCount(),
                c.getDeliveryFees(),
                c.getCashExpenses(),
                c.getExpectedCash(),
                c.getCountedCash(),
                c.getCashDifference(),
                c.getCountedTransfer(),
                c.getTransferDifference(),
                c.getCashLeft(),
                c.getWithdrawn(),
                c.getObservations(),
                usernameOf(c.getCreatedBy()),
                c.getCreatedAt());
    }

    private static CashExpenseResponse toResponse(CashExpense e) {
        return new CashExpenseResponse(
                e.getId(),
                e.getBusinessDate(),
                e.getDescription(),
                e.getAmount(),
                usernameOf(e.getCreatedBy()),
                e.getCreatedAt());
    }
}
