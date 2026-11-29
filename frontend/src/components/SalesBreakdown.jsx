import { paymentParts } from "../utils/salePayment";

const money = (value) =>
  `$${Number(value || 0).toLocaleString("es-CO", {
    maximumFractionDigits: 2,
  })}`;

/** Franjas de una hora del horario de Bodega 95: 7 a. m. a 8 p. m. */
const FIRST_HOUR = 7;
const LAST_HOUR = 20;

const hourLabel = (hour) => {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}${hour < 12 ? "a" : "p"}`;
};

/**
 * Desglose de un grupo de ventas por medio de pago y domicilios, y
 * cuadro de ventas por hora (para ver la hora pico). Debe cuadrar con
 * el cierre de caja: mismas ventas, mismas sumas.
 */
function SalesBreakdown({ sales, title, dateOf }) {
  let cash = 0;
  let transfer = 0;
  let deliveries = 0;
  let deliveryFees = 0;

  const byHour = Array.from({ length: LAST_HOUR - FIRST_HOUR }, () => ({
    count: 0,
    total: 0,
  }));
  let outside = 0;

  sales.forEach((sale) => {
    const parts = paymentParts(sale);
    cash += parts.cash;
    transfer += parts.transfer;

    if (sale.saleType === "DELIVERY") {
      deliveries += 1;
      deliveryFees += Number(sale.deliveryFee || 0);
    }

    const hour = new Date(dateOf(sale)).getHours();
    if (hour >= FIRST_HOUR && hour < LAST_HOUR) {
      byHour[hour - FIRST_HOUR].count += 1;
      byHour[hour - FIRST_HOUR].total += Number(sale.total || 0);
    } else {
      outside += 1;
    }
  });

  const maxTotal = Math.max(...byHour.map((slot) => slot.total), 0);
  const peak = byHour.findIndex((slot) => slot.total === maxTotal && maxTotal > 0);

  return (
    <section className="sales-breakdown" aria-label={title}>
      <h2>{title}</h2>

      <dl className="sales-breakdown-grid">
        <div>
          <dt>Efectivo</dt>
          <dd>{money(cash)}</dd>
        </div>
        <div>
          <dt>Nequi / transferencia</dt>
          <dd>{money(transfer)}</dd>
        </div>
        <div>
          <dt>Domicilios</dt>
          <dd>
            {deliveries}
            <span> · {money(deliveryFees)} cobrados</span>
          </dd>
        </div>
      </dl>

      {sales.length > 0 && (
        <div className="sales-hours">
          <p className="sales-hours-title">
            Ventas por hora
            {peak >= 0 && (
              <span>
                {" "}
                · hora pico: {hourLabel(FIRST_HOUR + peak)} a{" "}
                {hourLabel(FIRST_HOUR + peak + 1)}
              </span>
            )}
          </p>
          <ol className="sales-hours-bars">
            {byHour.map((slot, index) => {
              const hour = FIRST_HOUR + index;
              const height = maxTotal > 0 ? Math.max((slot.total / maxTotal) * 100, slot.count ? 4 : 0) : 0;
              return (
                <li
                  key={hour}
                  title={`${hourLabel(hour)}–${hourLabel(hour + 1)}: ${slot.count} ${
                    slot.count === 1 ? "venta" : "ventas"
                  }, ${money(slot.total)}`}
                >
                  <span className="sales-hours-bar" style={{ height: `${height}%` }} />
                  <span className="sales-hours-label">{hourLabel(hour)}</span>
                </li>
              );
            })}
          </ol>
          {outside > 0 && (
            <p className="sales-hours-note">
              {outside} {outside === 1 ? "venta" : "ventas"} fuera del horario de 7 a. m. a 8 p. m.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export default SalesBreakdown;
