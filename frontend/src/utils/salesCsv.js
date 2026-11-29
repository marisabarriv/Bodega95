import { paymentLabel, paymentParts, saleTypeLabel } from "./salePayment";

/**
 * Descargar en Excel (Bodega 95): CSV en UTF-8 con BOM y separador «;»,
 * que Excel en español abre bien sin librerías. Una fila por producto
 * vendido; los datos de la venta (total, pago, domicilio...) se repiten en
 * cada fila de esa venta.
 */

const HEADERS = [
  "Fecha",
  "Hora",
  "N.° de venta",
  "Producto",
  "Categoría",
  "Cantidad",
  "Precio unitario",
  "Subtotal",
  "Total de la venta",
  "Medio de pago",
  "Efectivo",
  "Nequi",
  "Tipo de venta",
  "Bodega",
  "Domicilio",
  "Vendedor",
];

const pad = (n) => String(n).padStart(2, "0");

// Números con coma decimal y sin separador de miles (Excel en español).
const number = (value) =>
  String(Math.round(Number(value || 0) * 100) / 100).replace(".", ",");

function cell(value) {
  const text = value == null ? "" : String(value);
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Número corto y legible de la venta (los 8 primeros caracteres del id). */
export const saleNumber = (sale) => String(sale.id || "").slice(0, 8).toUpperCase();

/**
 * sales: ventas del periodo cargado. dateOf: función que da la hora real
 * de la venta (la de sin conexión si existe).
 */
export function salesToCsv(sales, dateOf) {
  const rows = [HEADERS];

  [...sales]
    .sort((a, b) => new Date(dateOf(a)) - new Date(dateOf(b)))
    .forEach((sale) => {
      const date = new Date(dateOf(sale));
      const { cash, transfer } = paymentParts(sale);
      const common = {
        day: `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`,
        time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
        number: saleNumber(sale),
      };

      (sale.items || []).forEach((item) => {
        rows.push([
          common.day,
          common.time,
          common.number,
          item.productName,
          item.categoryName ?? "",
          number(item.quantity),
          number(item.finalUnitPrice),
          number(item.subtotal),
          number(sale.total),
          paymentLabel(sale.paymentMethod),
          number(cash),
          number(transfer),
          saleTypeLabel(sale.saleType),
          sale.deliveryLocation ?? "",
          number(sale.deliveryFee),
          sale.sellerUsername ?? "",
        ]);
      });
    });

  return "﻿" + rows.map((row) => row.map(cell).join(";")).join("\r\n");
}

export function downloadCsv(content, fileName) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
