/**
 * Bodega 95: medios de pago y tipos de venta.
 * Igual que el backend (sale/entity/PaymentMethod y SaleType).
 */

/** Valor del domicilio que se muestra en pantalla. El servidor fija el real. */
export const DELIVERY_FEE = 1000;

export const PAYMENT_METHODS = [
  { value: "CASH", label: "Efectivo" },
  { value: "TRANSFER", label: "Nequi" },
  { value: "MIXED", label: "Mixto" },
];

export const SALE_TYPES = [
  { value: "TABLE", label: "Mesa" },
  { value: "TAKEAWAY", label: "Para llevar" },
  { value: "DELIVERY", label: "Domicilio" },
];

/** Socios que pagan compras (Bodega 95). */
export const PARTNERS = ["Lorena", "Luz Mery", "Joskin", "Luisfer"];

const PAYMENT_LABELS = {
  CASH: "Efectivo",
  TRANSFER: "Nequi / transferencia",
  MIXED: "Mixto",
};

const SALE_TYPE_LABELS = {
  TABLE: "Mesa",
  TAKEAWAY: "Para llevar",
  DELIVERY: "Domicilio",
};

export const paymentLabel = (value) => PAYMENT_LABELS[value] ?? "Efectivo";

export const saleTypeLabel = (value) => SALE_TYPE_LABELS[value] ?? "Mesa";

/**
 * Parte en efectivo y en transferencia de una venta. Ventas viejas (sin
 * estos campos) se cuentan como efectivo.
 */
export function paymentParts(sale) {
  const total = Number(sale?.total || 0);

  if (sale?.cashAmount == null && sale?.transferAmount == null) {
    return { cash: total, transfer: 0 };
  }

  return {
    cash: Number(sale.cashAmount || 0),
    transfer: Number(sale.transferAmount || 0),
  };
}
