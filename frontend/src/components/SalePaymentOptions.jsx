import {
  DELIVERY_FEE,
  PAYMENT_METHODS,
  SALE_TYPES,
} from "../utils/salePayment";

const money = (value) =>
  `$${Number(value || 0).toLocaleString("es-CO", {
    maximumFractionDigits: 2,
  })}`;

/**
 * Bodega 95: antes de confirmar la venta, cómo se paga y dónde se
 * entrega. Botones grandes para usarlos rápido en el celular.
 *
 * value: { paymentMethod, saleType, deliveryLocation, mixedCash, paidWith }
 * total: total a cobrar (con domicilio incluido).
 */
function SalePaymentOptions({ value, onChange, total, disabled, errors = {} }) {
  const set = (changes) => onChange({ ...value, ...changes });

  const mixedCash = Number(value.mixedCash || 0);
  const paidWith = Number(value.paidWith || 0);
  const change = paidWith - total;

  return (
    <div className="pay-options">
      <fieldset className="pay-group" disabled={disabled}>
        <legend>¿Cómo paga?</legend>
        <div className="pay-buttons" role="radiogroup" aria-label="Medio de pago">
          {PAYMENT_METHODS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={value.paymentMethod === option.value}
              className={
                value.paymentMethod === option.value
                  ? "pay-button active"
                  : "pay-button"
              }
              onClick={() => set({ paymentMethod: option.value })}
            >
              {option.label}
            </button>
          ))}
        </div>

        {value.paymentMethod === "CASH" && (
          <div className="pay-field">
            <label htmlFor="paidWith">Paga con (opcional)</label>
            <input
              id="paidWith"
              type="number"
              inputMode="numeric"
              min="0"
              step="100"
              value={value.paidWith}
              onChange={(event) => set({ paidWith: event.target.value })}
              placeholder="Ej.: 10000"
            />
            {paidWith > 0 && (
              <span className={change < 0 ? "pay-hint error" : "pay-hint"}>
                {change < 0
                  ? `Faltan ${money(-change)}`
                  : `Cambio: ${money(change)}`}
              </span>
            )}
          </div>
        )}

        {value.paymentMethod === "MIXED" && (
          <div className="pay-field">
            <label htmlFor="mixedCash">¿Cuánto paga en efectivo?</label>
            <input
              id="mixedCash"
              type="number"
              inputMode="numeric"
              min="0"
              step="100"
              value={value.mixedCash}
              onChange={(event) => set({ mixedCash: event.target.value })}
              placeholder="Ej.: 2000"
              aria-invalid={Boolean(errors.mixedCash)}
            />
            {errors.mixedCash ? (
              <span className="pay-hint error">{errors.mixedCash}</span>
            ) : (
              mixedCash > 0 &&
              mixedCash < total && (
                <span className="pay-hint">
                  Nequi: {money(total - mixedCash)}
                </span>
              )
            )}
          </div>
        )}
      </fieldset>

      <fieldset className="pay-group" disabled={disabled}>
        <legend>¿Dónde se entrega?</legend>
        <div className="pay-buttons" role="radiogroup" aria-label="Tipo de venta">
          {SALE_TYPES.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={value.saleType === option.value}
              className={
                value.saleType === option.value
                  ? "pay-button active"
                  : "pay-button"
              }
              onClick={() => set({ saleType: option.value })}
            >
              {option.label}
            </button>
          ))}
        </div>

        {value.saleType === "DELIVERY" && (
          <div className="pay-field">
            <label htmlFor="deliveryLocation">Bodega n.°</label>
            <input
              id="deliveryLocation"
              type="text"
              maxLength={50}
              value={value.deliveryLocation}
              onChange={(event) => set({ deliveryLocation: event.target.value })}
              placeholder="Ej.: 37"
              aria-invalid={Boolean(errors.deliveryLocation)}
              autoFocus
            />
            {errors.deliveryLocation ? (
              <span className="pay-hint error">{errors.deliveryLocation}</span>
            ) : (
              <span className="pay-hint">
                Se suman {money(DELIVERY_FEE)} de domicilio.
              </span>
            )}
          </div>
        )}
      </fieldset>
    </div>
  );
}

export default SalePaymentOptions;
