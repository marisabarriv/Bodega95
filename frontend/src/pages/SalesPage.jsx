import { useEffect, useMemo, useState } from "react";
import useAutoRefresh from "../hooks/useAutoRefresh";
import useShowMore from "../hooks/useShowMore";
import ShowMoreButton from "../components/ShowMoreButton";

import Modal from "../components/Modal";
import LoadError from "../components/LoadError";
import SaleService from "../services/SaleService";
import OrderService from "../services/OrderService";
import {
    formatDateTime,
    formatNumber,
    formatQuantity,
} from "../utils/inventoryFormat";
import { DEFAULT_DAYS, MAX_DAYS, inPeriod, lastDays, periodProblem, toInputDate } from "../utils/period";

import "../styles/inventory.css";
import "../styles/sales.css";
import "../styles/custom-orders.css";
import TourButton from "../components/TourButton";
import SalesBreakdown from "../components/SalesBreakdown";
import { paymentLabel, paymentParts, saleTypeLabel } from "../utils/salePayment";
import { downloadXlsx, salesToXlsx } from "../utils/salesXlsx";

const HOUR_MS = 60 * 60 * 1000;

const money = (value) =>
    `$${Number(value || 0).toLocaleString("es-CO", {
        maximumFractionDigits: 2,
    })}`;

const isToday = (value) => {
    if (!value) {
        return false;
    }

    const date = new Date(value);
    const now = new Date();

    return date.toDateString() === now.toDateString();
};

/**
 * Historial de ventas (solo ADMIN): ventas del punto de venta (y pedidos,
 * si los hay), de la más reciente a la más antigua. Hace de reporte:
 * desglose por medio de pago, ventas por hora y descarga en Excel.
 * Se consulta por periodo (por defecto los últimos 30 días, máximo
 * 3 meses): con años de ventas, cargar todo era lento y pesado.
 * Las ventas no se pueden editar ni eliminar (regla del backend).
 */

/** Atajos de periodo: [días, etiqueta]. */
const QUICK_PERIODS = [
    [1, "Hoy"],
    [7, "7 días"],
    [DEFAULT_DAYS, "30 días"],
    [90, "3 meses"],
];
/**
 * Hora real de la venta: si se hizo sin conexión, la del dispositivo;
 * si no, la del servidor.
 */
const saleDate = (sale) => sale.offlineCreatedAt || sale.createdAt;

/** AAAA-MM-DD → "24/11/2026". */
const formatDay = (value) => (value ? value.split("-").reverse().join("/") : "");


function SalesPage() {

    const [sales, setSales] = useState([]);
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const { refreshKey, takeSilent } = useAutoRefresh();

    const [selectedSale, setSelectedSale] = useState(null);
    const [selectedOrder, setSelectedOrder] = useState(null);
    const [onlyToday, setOnlyToday] = useState(false);
    // «Última hora»: carga el día de hoy y muestra solo los últimos 60 minutos.
    const [lastHour, setLastHour] = useState(false);
    // Desde cuándo cuenta la «última hora»; se actualiza al elegirla y en
    // cada recarga de datos (la página se refresca sola).
    const [lastHourSince, setLastHourSince] = useState(0);
    const [period, setPeriod] = useState(() => lastDays(DEFAULT_DAYS));
    const problem = periodProblem(period);
    const todayText = toInputDate(new Date());
    const includesToday = inPeriod(new Date().toISOString(), period);


    useEffect(() => {

        if (problem) {
            return undefined;
        }

        let cancelled = false;
        // Recarga automática: si falla, se conservan los datos actuales.
        const silent = takeSilent();

        Promise.all([SaleService.findAll(period), OrderService.findAll()])
            .then(([salesData, ordersData]) => {
                if (!cancelled) {
                    setSales(Array.isArray(salesData) ? salesData : []);
                    setLastHourSince(new Date().getTime() - HOUR_MS);
                    setOrders(Array.isArray(ordersData) ? ordersData : []);
                }
            })
            .catch((loadError) => {
                if (!cancelled && !silent) {
                    setError(loadError.message || "No fue posible cargar las ventas.");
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

    }, [reloadKey, refreshKey, takeSilent, period, problem]);


    // Personalizadas del periodo: creadas o con algún pago en él.
    const periodOrders = useMemo(
        () => orders.filter((order) =>
            inPeriod(order.createdAt, period) ||
            (order.payments || []).some((payment) => inPeriod(payment.createdAt, period))),
        [orders, period]
    );

    // Ventas y personalizadas en una sola lista.
    const entries = useMemo(
        () =>
            [
                ...sales.map((sale) => ({ kind: "sale", date: saleDate(sale), data: sale })),
                ...periodOrders.map((order) => ({ kind: "order", date: order.createdAt, data: order })),
            ].sort((a, b) => new Date(b.date) - new Date(a.date)),
        [sales, periodOrders]
    );

    // Dinero recibido en el periodo: ventas y pagos de personalizadas.
    const periodTotal = useMemo(
        () =>
            sales.reduce((sum, sale) => sum + Number(sale.total || 0), 0) +
            orders.flatMap((order) => order.payments || [])
                .filter((payment) => inPeriod(payment.createdAt, period))
                .reduce((sum, payment) => sum + Number(payment.amount || 0), 0),
        [sales, orders, period]
    );


    // =========================================
    // RESUMEN DE HOY
    // Se cuenta el dinero recibido hoy: ventas de hoy y pagos
    // (abonos o saldos) de personalizadas hechos hoy.
    // =========================================

    const today = useMemo(() => {

        const todaySales = sales.filter((sale) => isToday(saleDate(sale)));

        const todayPayments = orders.flatMap((order) =>
            (order.payments || []).filter((payment) => isToday(payment.createdAt))
        );

        return {
            sales: todaySales.length,
            payments: todayPayments.length,
            total:
                todaySales.reduce((sum, sale) => sum + Number(sale.total || 0), 0) +
                todayPayments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0),
        };

    }, [sales, orders]);


    const todayEntries = entries.filter((entry) =>
        entry.kind === "sale"
            ? isToday(saleDate(entry.data))
            : isToday(entry.data.createdAt) ||
              (entry.data.payments || []).some((payment) => isToday(payment.createdAt))
    );

    const lastHourEntries = entries.filter((entry) =>
        entry.kind === "sale" && new Date(saleDate(entry.data)).getTime() >= lastHourSince
    );

    const visible = lastHour
        ? lastHourEntries
        : onlyToday && includesToday ? todayEntries : entries;
    const page = useShowMore(visible, `${period.from}|${period.to}|${onlyToday}|${lastHour}`);

    // Ventas de lo que se está mostrando (para el desglose y el Excel).
    const visibleSales = visible.filter((entry) => entry.kind === "sale").map((entry) => entry.data);
    const breakdownTitle = lastHour
        ? "Desglose de la última hora"
        : onlyToday && includesToday ? "Desglose de hoy" : "Desglose del periodo";

    // Excel con los datos que se están viendo y sus gráficas de barras.
    const handleDownload = () => {
        const periodText = lastHour
            ? `última hora del ${formatDay(period.to)}`
            : onlyToday && includesToday
                ? formatDay(period.to)
                : period.from === period.to
                    ? formatDay(period.from)
                    : `${formatDay(period.from)} al ${formatDay(period.to)}`;
        const suffix = lastHour
            ? `${period.to}_ultima_hora`
            : onlyToday && includesToday ? period.to : `${period.from}_a_${period.to}`;
        downloadXlsx(
            salesToXlsx(visibleSales, saleDate, periodText),
            `ventas_bodega95_${suffix}.xlsx`,
        );
    };

    const choosePeriod = (next, { onlyLastHour = false } = {}) => {
        const samePeriod = next.from === period.from && next.to === period.to;
        setPeriod(next);
        setLastHour(onlyLastHour);
        if (onlyLastHour) {
            setLastHourSince(new Date().getTime() - HOUR_MS);
        }
        if (!samePeriod) {
            setLoading(true);
        }
        setError("");
        if (!inPeriod(new Date().toISOString(), next)) {
            setOnlyToday(false);
        }
    };

    const setPeriodDate = (name) => (event) => {
        const next = { ...period, [name]: event.target.value };
        if (periodProblem(next)) {
            // Se muestra el aviso sin consultar al servidor.
            setPeriod(next);
            return;
        }
        choosePeriod(next);
    };

    const periodBar = (
        <div className="history-filters sales-period" role="group" aria-label="Periodo">
            <div className="inv-filters">
                {QUICK_PERIODS.map(([days, label]) => {
                    const quick = lastDays(days);
                    const active = !lastHour && quick.from === period.from && quick.to === period.to;
                    const button = (
                        <button
                            key={label}
                            type="button"
                            className={active ? "active" : ""}
                            aria-pressed={active}
                            onClick={() => choosePeriod(quick)}
                        >
                            {label}
                        </button>
                    );
                    // «Última hora» va justo antes de «Hoy».
                    return days === 1 ? [
                        <button
                            key="last-hour"
                            type="button"
                            className={lastHour ? "active" : ""}
                            aria-pressed={lastHour}
                            onClick={() => choosePeriod(lastDays(1), { onlyLastHour: true })}
                        >
                            Última hora
                        </button>,
                        button,
                    ] : button;
                })}
            </div>
            <label>
                <span>Desde</span>
                <input type="date" value={period.from} max={period.to || todayText} onChange={setPeriodDate("from")} />
            </label>
            <label>
                <span>Hasta</span>
                <input type="date" value={period.to} min={period.from || undefined} max={todayText} onChange={setPeriodDate("to")} />
            </label>
        </div>
    );

    const periodNote = problem ? (
        <div className="result error inv-result">{problem}</div>
    ) : (
        <p className="history-note">
            {`Ventas del ${formatDay(period.from)} al ${formatDay(period.to)}. Máximo ${MAX_DAYS} días (unos 3 meses) por consulta.`}
        </p>
    );


    // Sin datos cargados no se muestran ceros: solo el aviso.
    if (error && !loading) {
        return (
            <LoadError
                title="Ventas"
                message={error}
                onRetry={() => {
                    setError("");
                    setLoading(true);
                    setReloadKey((key) => key + 1);
                }}
            />
        );
    }

    if (loading && !problem) {
        return (
            <div className="inv-page">
                <h1>Ventas</h1>
                {periodBar}
                <p className="inv-message">Cargando ventas...</p>
            </div>
        );
    }


    return (

        <div className="inv-page">

            <div className="inv-header">
                <div className="tour-title-row">
                    <h1>Ventas</h1>
                    <TourButton />
                </div>
                <p>
                    Ventas de la más reciente a la más antigua, con el desglose por
                    medio de pago y domicilios.
                </p>
            </div>

            {error && <div className="result error inv-result">{error}</div>}

            {/* PERIODO */}

            {periodBar}
            {periodNote}

            {!problem && (<>

            {/* RESUMEN DEL DÍA */}

            <div className="inv-summary sales-summary">

                {lastHour && (
                <div className="inv-card inv-card-ok active">
                    <span className="inv-card-number">
                        {money(visibleSales.reduce((sum, sale) => sum + Number(sale.total || 0), 0))}
                    </span>
                    <span className="inv-card-label">Última hora</span>
                    <span className="inv-card-help">
                        {visibleSales.length} {visibleSales.length === 1 ? "venta" : "ventas"} en los últimos 60 minutos
                    </span>
                </div>
                )}

                {includesToday && !lastHour && (
                <button
                    type="button"
                    className={`inv-card inv-card-ok ${onlyToday ? "active" : ""}`}
                    onClick={() => setOnlyToday(true)}
                >
                    <span className="inv-card-number">{money(today.total)}</span>
                    <span className="inv-card-label">Vendido hoy</span>
                    <span className="inv-card-help">
                        {today.sales} {today.sales === 1 ? "venta" : "ventas"}
                        {today.payments > 0 &&
                            ` y ${today.payments} ${today.payments === 1 ? "pago" : "pagos"} de personalizadas`}{" "}
                        hoy
                    </span>
                </button>
                )}

                {!lastHour && (
                <button
                    type="button"
                    className={`inv-card ${!onlyToday ? "active" : ""}`}
                    onClick={() => setOnlyToday(false)}
                >
                    <span className="inv-card-number">{money(periodTotal)}</span>
                    <span className="inv-card-label">En el periodo</span>
                    <span className="inv-card-help">
                        {sales.length} {sales.length === 1 ? "venta" : "ventas"}
                        {periodOrders.length > 0 && ` y ${periodOrders.length} pedidos`}
                    </span>
                </button>
                )}

            </div>

            {/* DESGLOSE POR MEDIO DE PAGO Y VENTAS POR HORA */}

            <SalesBreakdown sales={visibleSales} title={breakdownTitle} dateOf={saleDate} />

            {/* Filtros visibles (las tarjetas de arriba también filtran) */}

            <div className="inv-toolbar">
                {!lastHour && (
                <div className="inv-filters" role="group" aria-label="Mostrar">
                    {[
                        [false, `Todas (${entries.length})`],
                        ...(includesToday ? [[true, `Hoy (${todayEntries.length})`]] : []),
                    ].map(([value, label]) => (
                        <button
                            key={label}
                            type="button"
                            className={onlyToday === value ? "active" : ""}
                            aria-pressed={onlyToday === value}
                            onClick={() => setOnlyToday(value)}
                        >
                            {label}
                        </button>
                    ))}
                </div>
                )}

                <button
                    type="button"
                    className="inv-button-secondary sales-download"
                    onClick={handleDownload}
                    disabled={visibleSales.length === 0}
                >
                    Descargar en Excel
                </button>
            </div>

            {/* LISTA */}

            {visible.length === 0 ? (

                <p className="inv-message">
                    {lastHour
                        ? "No hay ventas en la última hora."
                        : onlyToday && includesToday
                            ? "Hoy todavía no hay ventas."
                            : "No hay ventas en este periodo."}
                </p>

            ) : (

                <ul className="inv-list">

                    {page.items.map((entry) => {

                        if (entry.kind === "order") {

                            const order = entry.data;
                            const isPaid = order.status === "PAID";

                            return (
                                <li
                                    className={`inv-row sales-row custom-row ${isPaid ? "" : "inv-status-low"}`}
                                    key={`order-${order.id}`}
                                >

                                    <div className="inv-row-product">
                                        <strong>{formatDateTime(order.createdAt)}</strong>
                                        <span>
                                            {order.createdByUsername
                                                ? `Registró: ${order.createdByUsername}`
                                                : "Usuario no registrado"}
                                        </span>
                                    </div>

                                    <div className="inv-row-qty">
                                        <span className="sales-custom-tag">Personalizada</span>
                                        <span className="sales-row-names">{order.name}</span>
                                        {order.clientName && (
                                            <span className="inv-row-sub">Cliente: {order.clientName}</span>
                                        )}
                                    </div>

                                    <div className="inv-row-status">
                                        <span className="inv-row-label">Valor</span>
                                        <strong className="sales-row-total">{money(order.total)}</strong>
                                        <span className={`inv-status ${isPaid ? "inv-status-ok" : "inv-status-low"}`}>
                                            <span className="inv-status-icon" aria-hidden="true">
                                                {isPaid ? "✓" : "!"}
                                            </span>
                                            {isPaid ? "Pagada" : `Debe ${money(order.balance)}`}
                                        </span>
                                    </div>

                                    <div className="inv-row-actions">
                                        <button
                                            type="button"
                                            className="inv-button-secondary"
                                            onClick={() => setSelectedOrder(order)}
                                        >
                                            Ver detalle
                                        </button>
                                    </div>

                                </li>
                            );
                        }

                        const sale = entry.data;
                        const items = sale.items || [];
                        const names = items.map((item) => item.productName);
                        const hasSpecial = items.some(
                            (item) => Number(item.discountPercentage || 0) > 0
                        );

                        return (
                            <li className="inv-row sales-row" key={`sale-${sale.id}`}>

                                <div className="inv-row-product">
                                    <strong>{formatDateTime(saleDate(sale))}</strong>
                                    {sale.offlineCreatedAt && (
                                        <span className="sales-offline-tag">Hecha sin conexión</span>
                                    )}
                                    <span>
                                        {sale.sellerUsername
                                            ? `Vendió: ${sale.sellerUsername}`
                                            : "Vendedor no registrado"}
                                    </span>
                                </div>

                                <div className="inv-row-qty">
                                    <span className="inv-row-label">
                                        {items.length}{" "}
                                        {items.length === 1 ? "producto" : "productos"}
                                    </span>
                                    <span className="sales-row-names">
                                        {names.slice(0, 3).join(", ")}
                                        {names.length > 3 && ` y ${names.length - 3} más`}
                                    </span>
                                    {hasSpecial && (
                                        <span className="sales-special-tag">
                                            Con precio especial
                                        </span>
                                    )}
                                    <span className="sales-pay-tag">
                                        {paymentLabel(sale.paymentMethod)} · {saleTypeLabel(sale.saleType)}
                                        {sale.saleType === "DELIVERY" && sale.deliveryLocation &&
                                            ` (bodega ${sale.deliveryLocation})`}
                                    </span>
                                </div>

                                <div className="inv-row-status">
                                    <span className="inv-row-label">Total</span>
                                    <strong className="sales-row-total">
                                        {money(sale.total)}
                                    </strong>
                                </div>

                                <div className="inv-row-actions">
                                    <button
                                        type="button"
                                        className="inv-button-secondary"
                                        onClick={() => setSelectedSale(sale)}
                                    >
                                        Ver detalle
                                    </button>
                                </div>

                            </li>
                        );
                    })}

                </ul>

            )}

            <ShowMoreButton remaining={page.remaining} onClick={page.showMore} />

            </>)}

            {/* DETALLE DE VENTA */}

            <Modal
                open={Boolean(selectedSale)}
                onClose={() => setSelectedSale(null)}
                title="Detalle de la venta"
            >
                {selectedSale && (

                    <div className="sales-detail">

                        <p className="sales-detail-meta">
                            {formatDateTime(saleDate(selectedSale))}
                            {selectedSale.offlineCreatedAt && (
                                <> · hecha sin conexión, recibida {formatDateTime(selectedSale.createdAt)}</>
                            )}
                            {" · "}
                            {selectedSale.sellerUsername
                                ? `Vendió: ${selectedSale.sellerUsername}`
                                : "Vendedor no registrado"}
                        </p>

                        <p className="sales-detail-meta">
                            <strong>{paymentLabel(selectedSale.paymentMethod)}</strong>
                            {selectedSale.paymentMethod === "MIXED" && (
                                <> ({money(paymentParts(selectedSale).cash)} en efectivo y{" "}
                                {money(paymentParts(selectedSale).transfer)} por Nequi)</>
                            )}
                            {" · "}
                            {saleTypeLabel(selectedSale.saleType)}
                            {selectedSale.saleType === "DELIVERY" &&
                                ` a la bodega ${selectedSale.deliveryLocation || "—"}`}
                        </p>

                        {selectedSale.observations && (
                            <p className="sales-detail-meta">
                                Observaciones: {selectedSale.observations}
                            </p>
                        )}

                        <ul className="sales-detail-items">

                            {(selectedSale.items || []).map((item, index) => {

                                const special =
                                    Number(item.discountPercentage || 0) > 0;

                                return (
                                    <li key={item.id || index}>

                                        <div>
                                            <strong>{item.productName}</strong>

                                            <span>
                                                {formatQuantity(
                                                    item.quantity,
                                                    item.unitAbbreviation,
                                                    item.unitName
                                                )}{" "}
                                                × {money(item.finalUnitPrice)}
                                            </span>

                                            {special && (
                                                <span className="sales-special-line">
                                                    Precio especial: normal{" "}
                                                    {money(item.unitPrice)}, descuento{" "}
                                                    {formatNumber(item.discountPercentage)} %
                                                </span>
                                            )}
                                        </div>

                                        <b>{money(item.subtotal)}</b>

                                    </li>
                                );
                            })}

                        </ul>

                        {Number(selectedSale.deliveryFee || 0) > 0 && (
                            <div className="sales-detail-delivery">
                                <span>Domicilio</span>
                                <b>{money(selectedSale.deliveryFee)}</b>
                            </div>
                        )}

                        <div className="sales-detail-total">
                            <span>Total</span>
                            <strong>{money(selectedSale.total)}</strong>
                        </div>

                    </div>

                )}
            </Modal>

            {/* DETALLE DE PERSONALIZADA */}

            <Modal
                open={Boolean(selectedOrder)}
                onClose={() => setSelectedOrder(null)}
                title="Detalle de la personalizada"
            >
                {selectedOrder && (

                    <div className="sales-detail">

                        <p className="sales-detail-meta">
                            <strong>{selectedOrder.name}</strong>
                            {" · "}
                            {selectedOrder.clientName
                                ? `Cliente: ${selectedOrder.clientName}`
                                : "Sin nombre de cliente"}
                        </p>

                        <p className="sales-detail-meta">
                            {formatDateTime(selectedOrder.createdAt)}
                            {selectedOrder.createdByUsername &&
                                ` · Registró: ${selectedOrder.createdByUsername}`}
                        </p>

                        <p className="sales-detail-meta">
                            Tela usada: {formatNumber(selectedOrder.fabricQuantity)} metros de{" "}
                            {selectedOrder.fabricProductName}
                        </p>

                        <h3 className="custom-payments-title">Pagos</h3>

                        <ul className="sales-detail-items">
                            {(selectedOrder.payments || []).map((payment, index) => (
                                <li key={payment.id}>
                                    <div>
                                        <strong>
                                            {index === 0 ? "Abono inicial" : `Pago ${index + 1}`}
                                        </strong>
                                        <span>
                                            {formatDateTime(payment.createdAt)}
                                            {payment.createdByUsername && ` · ${payment.createdByUsername}`}
                                        </span>
                                    </div>
                                    <b>{money(payment.amount)}</b>
                                </li>
                            ))}
                        </ul>

                        <div className="sales-detail-total">
                            <span>Valor de la manta</span>
                            <strong>{money(selectedOrder.total)}</strong>
                        </div>

                        <div
                            className={`sales-detail-total ${
                                selectedOrder.status === "PAID" ? "custom-total-paid" : "custom-total-pending"
                            }`}
                        >
                            <span>
                                {selectedOrder.status === "PAID" ? "Pagada completa" : "Saldo pendiente"}
                            </span>
                            <strong>
                                {selectedOrder.status === "PAID" ? "✓" : money(selectedOrder.balance)}
                            </strong>
                        </div>

                    </div>

                )}
            </Modal>

        </div>
    );
}

export default SalesPage;
