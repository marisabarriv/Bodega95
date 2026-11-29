import { useEffect, useRef, useState } from "react";

import Modal from "../components/Modal";
import LoadError from "../components/LoadError";
import TourButton from "../components/TourButton";
import CashService from "../services/CashService";
import useAutoRefresh from "../hooks/useAutoRefresh";
import { newClientRequestId } from "../utils/offlineStore";
import { formatDateTime } from "../utils/inventoryFormat";
import { lastDays, periodProblem, toInputDate } from "../utils/period";
import { isAdmin } from "../utils/session";

import "../styles/inventory.css";
import "../styles/cash.css";

const money = (value) =>
    `$${Number(value || 0).toLocaleString("es-CO", {
        maximumFractionDigits: 2,
    })}`;

/** AAAA-MM-DD → "02/12/2026". */
const formatDay = (value) => (value ? value.split("-").reverse().join("/") : "");

const round2 = (value) => Math.round(Number(value) * 100) / 100;

/** "2026-12-02" → "2026-12-01" (día anterior, sin pasar por UTC). */
function previousDay(value) {
    const [y, m, d] = value.split("-").map(Number);
    const date = new Date(y, m - 1, d - 1);
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Diferencia: verde si cuadra, amarillo si sobra, rojo si falta. */
function differenceInfo(value) {
    const diff = round2(value);
    if (diff === 0) return { className: "cash-ok", text: "Cuadra" };
    if (diff > 0) return { className: "cash-over", text: `Sobran ${money(diff)}` };
    return { className: "cash-short", text: `Faltan ${money(-diff)}` };
}

function Difference({ value }) {
    const info = differenceInfo(value);
    return <strong className={`cash-diff ${info.className}`}>{info.text}</strong>;
}

/**
 * Caja (Bodega 95): ventas del día por medio de pago, gastos pagados con
 * la plata de la caja y cierre diario. El servidor recalcula todo; un
 * cierre guardado no se cambia ni se borra. Solo ADMIN ve el historial y
 * los días anteriores.
 */
function CashClosingPage() {

    const admin = isAdmin();
    const todayText = toInputDate(new Date());

    const [day, setDay] = useState(todayText);
    const [preview, setPreview] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const { refreshKey, takeSilent } = useAutoRefresh();

    // Gasto de caja
    const [expense, setExpense] = useState({ description: "", amount: "" });
    const [expenseError, setExpenseError] = useState("");
    const [savingExpense, setSavingExpense] = useState(false);
    const expenseRequestId = useRef(newClientRequestId());

    // Cierre
    const [form, setForm] = useState(() => ({
        openingBase: "",
        countedCash: "",
        cashLeft: "",
        countedTransfer: "",
        observations: "",
    }));
    const [formError, setFormError] = useState("");
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [closing, setClosing] = useState(false);
    const closingRequestId = useRef(newClientRequestId());

    // Historial (ADMIN)
    const [period, setPeriod] = useState(() => lastDays(30));
    const [history, setHistory] = useState([]);
    const [historyError, setHistoryError] = useState("");
    const historyProblem = periodProblem(period);


    useEffect(() => {
        let cancelled = false;
        const silent = takeSilent();

        // Por ahora el cierre (con los totales del día) es solo para ADMIN;
        // el vendedor solo ve y anota los gastos de caja de hoy.
        const load = admin
            ? CashService.preview(day === todayText ? undefined : day)
            : Promise.all([CashService.findExpenses(), CashService.isClosed()])
                .then(([expenses, status]) => ({
                    businessDate: todayText,
                    expenses: Array.isArray(expenses) ? expenses : [],
                    closing: null,
                    // El vendedor no ve el cierre, solo si ya se hizo.
                    closedToday: Boolean(status?.closed),
                }));

        load
            .then((data) => {
                if (!cancelled) {
                    setPreview(data);
                    setError("");
                }
            })
            .catch((loadError) => {
                if (!cancelled && !silent) {
                    setError(loadError.message || "No fue posible cargar la caja del día.");
                }
            })
            .finally(() => {
                if (!cancelled) {
                    setLoading(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [admin, day, todayText, reloadKey, refreshKey, takeSilent]);


    useEffect(() => {
        if (!admin || historyProblem) {
            return undefined;
        }

        let cancelled = false;

        CashService.findClosings(period)
            .then((data) => {
                if (!cancelled) {
                    setHistory(Array.isArray(data) ? data : []);
                    setHistoryError("");
                }
            })
            .catch((loadError) => {
                if (!cancelled) {
                    setHistoryError(loadError.message || "No fue posible cargar los cierres.");
                }
            });

        return () => {
            cancelled = true;
        };
    }, [admin, period, historyProblem, reloadKey]);


    const reload = () => setReloadKey((key) => key + 1);

    const chooseDay = (value) => {
        if (!value || value > todayText) {
            return;
        }
        setDay(value);
        setLoading(true);
        setFormError("");
        setExpenseError("");
    };


    // =========================================
    // GASTO DE CAJA
    // =========================================

    const handleAddExpense = async (event) => {
        event.preventDefault();

        const description = expense.description.trim();
        const amount = round2(expense.amount);

        if (!description) {
            setExpenseError("Escribe en qué se gastó.");
            return;
        }
        if (!(amount > 0)) {
            setExpenseError("Escribe un valor mayor que cero.");
            return;
        }

        setSavingExpense(true);
        setExpenseError("");

        try {
            await CashService.addExpense({
                businessDate: day,
                description,
                amount,
                clientRequestId: expenseRequestId.current,
            });
            expenseRequestId.current = newClientRequestId();
            setExpense({ description: "", amount: "" });
            reload();
        } catch (saveError) {
            setExpenseError(saveError.message || "No fue posible anotar el gasto.");
        } finally {
            setSavingExpense(false);
        }
    };


    // =========================================
    // CIERRE
    // =========================================

    // La base es lo que se dejó en la caja en el cierre anterior. Solo el
    // primer día (sin cierres anteriores) se escribe a mano.
    const firstClosing = preview != null && preview.openingBase == null;
    const base = firstClosing
        ? round2(form.openingBase || 0)
        : round2(preview?.openingBase || 0);
    const counted = round2(form.countedCash || 0);
    // Lo que se deja para mañana: vacío = todo lo contado.
    const cashLeft = form.cashLeft === "" ? counted : round2(form.cashLeft);
    const withdrawn = round2(counted - cashLeft);
    const hasTransferCount = form.countedTransfer !== "";
    const countedTransfer = round2(form.countedTransfer || 0);

    const expectedCash = preview
        ? round2(base + Number(preview.cashSales) - Number(preview.cashExpenses))
        : 0;
    const cashDifference = round2(counted - expectedCash);
    const transferDifference = preview
        ? round2(countedTransfer - Number(preview.transferSales))
        : 0;

    const handleOpenConfirm = (event) => {
        event.preventDefault();

        if (firstClosing && (form.openingBase === "" || base < 0)) {
            setFormError("Escribe la base con la que abrió la caja (puede ser 0).");
            return;
        }
        if (form.countedCash === "" || counted < 0) {
            setFormError("Cuenta el efectivo de la caja y escribe el valor.");
            return;
        }
        if (cashLeft < 0 || cashLeft > counted) {
            setFormError("Lo que se deja en la caja debe estar entre $0 y lo que contaste.");
            return;
        }
        if (hasTransferCount && countedTransfer < 0) {
            setFormError("Lo recibido por Nequi no puede ser negativo.");
            return;
        }

        setFormError("");
        setConfirmOpen(true);
    };

    const handleClose = async () => {
        if (closing) {
            return;
        }

        setClosing(true);
        setFormError("");

        try {
            await CashService.close({
                businessDate: day,
                openingBase: firstClosing ? base : undefined,
                countedCash: counted,
                cashLeft,
                countedTransfer: hasTransferCount ? countedTransfer : undefined,
                observations: form.observations.trim() || undefined,
                clientRequestId: closingRequestId.current,
            });

            closingRequestId.current = newClientRequestId();
            setForm((current) => ({
                ...current,
                openingBase: "",
                countedCash: "",
                cashLeft: "",
                countedTransfer: "",
                observations: "",
            }));
            setConfirmOpen(false);
            reload();
        } catch (saveError) {
            setConfirmOpen(false);
            setFormError(saveError.message || "No fue posible guardar el cierre.");
            // Si ya existía un cierre (otro dispositivo), se muestra.
            reload();
        } finally {
            setClosing(false);
        }
    };


    // =========================================
    // RENDER
    // =========================================

    if (error && !preview && !loading) {
        return (
            <LoadError
                title="Caja"
                message={error}
                onRetry={() => {
                    setError("");
                    setLoading(true);
                    reload();
                }}
            />
        );
    }

    const saved = preview?.closing;
    const isToday = day === todayText;

    return (
        <div className="inv-page cash-page">

            <div className="inv-header">
                <div className="tour-title-row">
                    <h1>Caja</h1>
                    <TourButton />
                </div>
                <p>
                    {admin
                        ? "Ventas del día por medio de pago, gastos pagados con la plata de la caja y cierre del día."
                        : "Anota aquí lo que se pague con la plata de la caja (hielo, transporte...)."}
                </p>
            </div>

            {admin && (
                <div className="history-filters cash-day" role="group" aria-label="Día">
                    <label>
                        <span>Día</span>
                        <input
                            type="date"
                            value={day}
                            max={todayText}
                            onChange={(event) => chooseDay(event.target.value)}
                        />
                    </label>
                    {!isToday && (
                        <button type="button" className="inv-button-secondary" onClick={() => chooseDay(todayText)}>
                            Volver a hoy
                        </button>
                    )}
                </div>
            )}

            {error && <div className="result error inv-result">{error}</div>}

            {loading && !preview ? (
                <p className="inv-message">Cargando la caja...</p>
            ) : preview && (<>

                {/* VENTAS DEL DÍA (solo ADMIN) */}
                {admin && (<>

                <h2 className="cash-title">
                    {isToday ? "Hoy" : formatDay(preview.businessDate)}
                </h2>

                <div className="cash-cards">
                    <div className="cash-card cash-card-main">
                        <span>Total vendido</span>
                        <strong>{money(preview.totalSales)}</strong>
                        <small>
                            {preview.salesCount} {preview.salesCount === 1 ? "venta" : "ventas"}
                        </small>
                    </div>
                    <div className="cash-card">
                        <span>Efectivo</span>
                        <strong>{money(preview.cashSales)}</strong>
                    </div>
                    <div className="cash-card">
                        <span>Nequi / transferencia</span>
                        <strong>{money(preview.transferSales)}</strong>
                    </div>
                    <div className="cash-card">
                        <span>Domicilios</span>
                        <strong>{preview.deliveryCount}</strong>
                        <small>{money(preview.deliveryFees)} cobrados</small>
                    </div>
                    <div className="cash-card">
                        <span>Gastos de caja</span>
                        <strong>{money(preview.cashExpenses)}</strong>
                    </div>
                </div>

                </>)}

                {/* GASTOS DE CAJA */}

                <section className="cash-section">
                    <h2>Gastos pagados con la plata de la caja</h2>

                    {preview.expenses.length === 0 ? (
                        <p className="inv-message">No hay gastos anotados.</p>
                    ) : (
                        <ul className="cash-expenses">
                            {preview.expenses.map((item) => (
                                <li key={item.id}>
                                    <div>
                                        <strong>{item.description}</strong>
                                        <span>
                                            {formatDateTime(item.createdAt)}
                                            {item.createdByUsername && ` · ${item.createdByUsername}`}
                                        </span>
                                    </div>
                                    <b>{money(item.amount)}</b>
                                </li>
                            ))}
                        </ul>
                    )}

                    {!saved && !preview.closedToday && (
                        <form className="cash-expense-form" onSubmit={handleAddExpense}>
                            <label>
                                <span>¿En qué se gastó?</span>
                                <input
                                    type="text"
                                    maxLength={150}
                                    value={expense.description}
                                    onChange={(event) => setExpense({ ...expense, description: event.target.value })}
                                    placeholder="Ej.: Hielo"
                                />
                            </label>
                            <label>
                                <span>Valor ($)</span>
                                <input
                                    type="number"
                                    inputMode="numeric"
                                    min="0"
                                    step="100"
                                    value={expense.amount}
                                    onChange={(event) => setExpense({ ...expense, amount: event.target.value })}
                                    placeholder="Ej.: 3000"
                                />
                            </label>
                            <button type="submit" className="inv-button-secondary" disabled={savingExpense}>
                                {savingExpense ? "Anotando..." : "Anotar gasto"}
                            </button>
                            {expenseError && (
                                <div className="result error inv-result" role="alert">{expenseError}</div>
                            )}
                        </form>
                    )}
                </section>

                {/* CIERRE (por ahora solo ADMIN) */}

                {!admin ? (
                    <p className="inv-message">
                        {preview.closedToday
                            ? "La caja de hoy ya se cerró: no se pueden anotar más gastos hoy."
                            : "El cierre de caja lo hace un socio."}
                    </p>
                ) : (
                <section className="cash-section">
                    <h2>Cierre de caja</h2>

                    {saved ? (
                        <div className="cash-closed">
                            <p className="cash-closed-title">
                                ✓ Caja cerrada
                                {saved.createdByUsername && ` por ${saved.createdByUsername}`}
                                {saved.createdAt && ` el ${formatDateTime(saved.createdAt)}`}
                            </p>
                            <dl className="cash-lines">
                                <div><dt>Base inicial</dt><dd>{money(saved.openingBase)}</dd></div>
                                <div><dt>+ Ventas en efectivo</dt><dd>{money(saved.cashSales)}</dd></div>
                                <div><dt>− Gastos de caja</dt><dd>{money(saved.cashExpenses)}</dd></div>
                                <div className="cash-line-total"><dt>Efectivo esperado</dt><dd>{money(saved.expectedCash)}</dd></div>
                                <div><dt>Efectivo contado</dt><dd>{money(saved.countedCash)}</dd></div>
                                <div><dt>Diferencia en efectivo</dt><dd><Difference value={saved.cashDifference} /></dd></div>
                                <div><dt>Se dejó en la caja (base de mañana)</dt><dd>{money(saved.cashLeft)}</dd></div>
                                {Number(saved.withdrawn) > 0 && (
                                    <div><dt>Se retiró</dt><dd>{money(saved.withdrawn)}</dd></div>
                                )}
                                <div><dt>Nequi según el sistema</dt><dd>{money(saved.transferSales)}</dd></div>
                                {saved.countedTransfer != null && (<>
                                    <div><dt>Nequi recibido</dt><dd>{money(saved.countedTransfer)}</dd></div>
                                    <div><dt>Diferencia en Nequi</dt><dd><Difference value={saved.transferDifference} /></dd></div>
                                </>)}
                            </dl>
                            {saved.observations && (
                                <p className="cash-notes">Observaciones: {saved.observations}</p>
                            )}
                            {round2(preview.totalSales) !== round2(saved.totalSales) && (
                                <p className="result error inv-result">
                                    Después del cierre se registraron más ventas este día: ahora suman{" "}
                                    {money(preview.totalSales)} y al cerrar eran {money(saved.totalSales)}.
                                </p>
                            )}
                        </div>
                    ) : (
                        <form className="cash-close-form" onSubmit={handleOpenConfirm}>
                            <div className="cash-close-fields">
                                {firstClosing && (
                                <label>
                                    <span>Base con la que abrió la caja ($) · solo el primer cierre</span>
                                    <input
                                        type="number"
                                        inputMode="numeric"
                                        min="0"
                                        step="1000"
                                        value={form.openingBase}
                                        onChange={(event) => setForm({ ...form, openingBase: event.target.value })}
                                        placeholder="Ej.: 200000"
                                    />
                                </label>
                                )}
                                <label>
                                    <span>Efectivo contado en la caja ($)</span>
                                    <input
                                        type="number"
                                        inputMode="numeric"
                                        min="0"
                                        step="100"
                                        value={form.countedCash}
                                        onChange={(event) => setForm({ ...form, countedCash: event.target.value })}
                                        placeholder="Cuenta billetes y monedas"
                                    />
                                </label>
                                <label>
                                    <span>Se deja en la caja para mañana ($)</span>
                                    <input
                                        type="number"
                                        inputMode="numeric"
                                        min="0"
                                        step="1000"
                                        value={form.cashLeft}
                                        onChange={(event) => setForm({ ...form, cashLeft: event.target.value })}
                                        placeholder={form.countedCash !== "" ? `Todo: ${money(counted)}` : "Vacío = todo lo contado"}
                                    />
                                </label>
                                <label>
                                    <span>Recibido por Nequi (opcional, $)</span>
                                    <input
                                        type="number"
                                        inputMode="numeric"
                                        min="0"
                                        step="100"
                                        value={form.countedTransfer}
                                        onChange={(event) => setForm({ ...form, countedTransfer: event.target.value })}
                                        placeholder="Lo que muestra la app de Nequi"
                                    />
                                </label>
                                <label className="cash-wide">
                                    <span>Observaciones (opcional)</span>
                                    <input
                                        type="text"
                                        maxLength={255}
                                        value={form.observations}
                                        onChange={(event) => setForm({ ...form, observations: event.target.value })}
                                    />
                                </label>
                            </div>

                            {preview.openingBaseFrom &&
                                preview.openingBaseFrom < previousDay(preview.businessDate) && (
                                <p className="result error inv-result">
                                    El último cierre fue el {formatDay(preview.openingBaseFrom)}: hay días sin
                                    cierre. Revisen que la base esté bien.
                                </p>
                            )}

                            <dl className="cash-lines">
                                <div>
                                    <dt>
                                        Base
                                        {preview.openingBaseFrom && (
                                            <small className="cash-base-from">
                                                {" "}(se dejó al cerrar el {formatDay(preview.openingBaseFrom)})
                                            </small>
                                        )}
                                    </dt>
                                    <dd>{money(base)}</dd>
                                </div>
                                <div><dt>+ Ventas en efectivo</dt><dd>{money(preview.cashSales)}</dd></div>
                                <div><dt>− Gastos de caja</dt><dd>{money(preview.cashExpenses)}</dd></div>
                                <div className="cash-line-total"><dt>Efectivo esperado</dt><dd>{money(expectedCash)}</dd></div>
                                {form.countedCash !== "" && (<>
                                    <div><dt>Diferencia en efectivo</dt><dd><Difference value={cashDifference} /></dd></div>
                                    <div><dt>Se deja para mañana</dt><dd>{money(cashLeft)}</dd></div>
                                    {withdrawn > 0 && (
                                        <div><dt>Se retira</dt><dd>{money(withdrawn)}</dd></div>
                                    )}
                                </>)}
                                <div><dt>Nequi según el sistema</dt><dd>{money(preview.transferSales)}</dd></div>
                                {hasTransferCount && (
                                    <div><dt>Diferencia en Nequi</dt><dd><Difference value={transferDifference} /></dd></div>
                                )}
                            </dl>

                            {formError && (
                                <div className="result error inv-result" role="alert">{formError}</div>
                            )}

                            <button type="submit" className="product-submit-button cash-close-button">
                                Cerrar caja
                            </button>
                        </form>
                    )}
                </section>
                )}
            </>)}

            {/* HISTORIAL (ADMIN) */}

            {admin && (
                <section className="cash-section">
                    <h2>Historial de cierres</h2>

                    <div className="history-filters" role="group" aria-label="Periodo">
                        <label>
                            <span>Desde</span>
                            <input
                                type="date"
                                value={period.from}
                                max={period.to || todayText}
                                onChange={(event) => setPeriod({ ...period, from: event.target.value })}
                            />
                        </label>
                        <label>
                            <span>Hasta</span>
                            <input
                                type="date"
                                value={period.to}
                                min={period.from || undefined}
                                max={todayText}
                                onChange={(event) => setPeriod({ ...period, to: event.target.value })}
                            />
                        </label>
                    </div>

                    {historyProblem && <div className="result error inv-result">{historyProblem}</div>}
                    {historyError && <div className="result error inv-result">{historyError}</div>}

                    {!historyProblem && (history.length === 0 ? (
                        <p className="inv-message">No hay cierres en este periodo.</p>
                    ) : (
                        <ul className="cash-history">
                            {history.map((item) => (
                                <li key={item.id}>
                                    <button
                                        type="button"
                                        className="cash-history-row"
                                        onClick={() => chooseDay(item.businessDate)}
                                        title="Ver este día"
                                    >
                                        <span className="cash-history-day">{formatDay(item.businessDate)}</span>
                                        <span>
                                            Vendido <b>{money(item.totalSales)}</b>
                                            {" · "}Efectivo esperado {money(item.expectedCash)}, contado {money(item.countedCash)}
                                        </span>
                                        <Difference value={item.cashDifference} />
                                        <small>{item.createdByUsername ? `Cerró: ${item.createdByUsername}` : ""}</small>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ))}
                </section>
            )}

            {/* CONFIRMAR CIERRE */}

            <Modal
                open={confirmOpen}
                onClose={() => {
                    if (!closing) {
                        setConfirmOpen(false);
                    }
                }}
                title="¿Cerrar la caja?"
            >
                <div className="pos-confirm">
                    <p className="cash-confirm-text">
                        Se guarda el cierre del {formatDay(day)}. Después no se puede cambiar
                        ni hacer otro cierre ese día.
                    </p>
                    <dl className="cash-lines">
                        <div className="cash-line-total"><dt>Efectivo esperado</dt><dd>{money(expectedCash)}</dd></div>
                        <div><dt>Efectivo contado</dt><dd>{money(counted)}</dd></div>
                        <div><dt>Diferencia</dt><dd><Difference value={cashDifference} /></dd></div>
                        <div><dt>Se deja para mañana</dt><dd>{money(cashLeft)}</dd></div>
                        {withdrawn > 0 && <div><dt>Se retira</dt><dd>{money(withdrawn)}</dd></div>}
                    </dl>
                    <div className="product-form-actions">
                        <button
                            type="button"
                            className="product-cancel-button"
                            onClick={() => setConfirmOpen(false)}
                            disabled={closing}
                        >
                            Volver
                        </button>
                        <button
                            type="button"
                            className="product-submit-button"
                            onClick={handleClose}
                            disabled={closing}
                        >
                            {closing ? "Guardando..." : "Guardar cierre"}
                        </button>
                    </div>
                </div>
            </Modal>
        </div>
    );
}

export default CashClosingPage;
