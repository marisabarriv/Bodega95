import { paymentLabel, paymentParts, saleTypeLabel } from "./salePayment";
import { zipStore } from "./zipStore";

/**
 * Descargar en Excel (Bodega 95): arma un archivo .xlsx en el navegador,
 * con los datos que se están viendo en ese momento y las gráficas de
 * barras ya hechas:
 *   1. Más vendidos  — unidades por producto (gráfica horizontal).
 *   2. Por hora      — ventas de 7 a. m. a 8 p. m.
 *   3. Por día       — total de cada día del periodo.
 *   4. Por pago      — efectivo y Nequi, y los domicilios.
 *   5. Ventas        — una fila por producto vendido, con filtros.
 * Es una foto del momento: para datos nuevos se descarga otra vez.
 */

const BRAND_RED = "A22F28";
const BRAND_BROWN = "462D1F";
const MAX_PRODUCTS_IN_CHART = 15;
const FIRST_HOUR = 7;
const LAST_HOUR = 20;

// Estilos (posición en cellXfs de styles.xml)
const S_TEXT = 0;
const S_HEADER = 1;
const S_MONEY = 2;
const S_INT = 3;
const S_DECIMAL = 4;
const S_TITLE = 5;

const pad = (n) => String(n).padStart(2, "0");
const dayText = (date) => `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
const dayKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const hourLabel = (hour) => {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12} ${hour < 12 ? "a. m." : "p. m."}`;
};

const escapeXml = (text) =>
  String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // Caracteres de control no permitidos en XML.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

function columnName(index) {
  let name = "";
  let n = index + 1;
  while (n > 0) {
    const rest = (n - 1) % 26;
    name = String.fromCharCode(65 + rest) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

const round2 = (value) => Math.round(Number(value || 0) * 100) / 100;

// =========================================
// DATOS
// =========================================

/** Resúmenes de las ventas para las hojas y las gráficas. */
export function summarizeSales(sales, dateOf) {
  const products = new Map();
  const hours = Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, i) => ({
    // Cada franja va de esa hora a la siguiente (7 a. m. = de 7 a 8).
    label: hourLabel(FIRST_HOUR + i),
    count: 0,
    total: 0,
  }));
  const days = new Map();
  let cash = 0;
  let transfer = 0;
  let deliveries = 0;
  let deliveryFees = 0;
  let outsideHours = 0;

  sales.forEach((sale) => {
    const date = new Date(dateOf(sale));
    const total = Number(sale.total || 0);
    const parts = paymentParts(sale);
    cash += parts.cash;
    transfer += parts.transfer;

    if (sale.saleType === "DELIVERY") {
      deliveries += 1;
      deliveryFees += Number(sale.deliveryFee || 0);
    }

    const hour = date.getHours();
    if (hour >= FIRST_HOUR && hour < LAST_HOUR) {
      hours[hour - FIRST_HOUR].count += 1;
      hours[hour - FIRST_HOUR].total += total;
    } else {
      outsideHours += 1;
    }

    const key = dayKey(date);
    const day = days.get(key) ?? { label: dayText(date), count: 0, total: 0 };
    day.count += 1;
    day.total += total;
    days.set(key, day);

    (sale.items || []).forEach((item) => {
      const name = item.productName || "Producto";
      const row = products.get(name) ?? { name, category: item.categoryName ?? "", quantity: 0, total: 0 };
      row.quantity += Number(item.quantity || 0);
      row.total += Number(item.subtotal || 0);
      products.set(name, row);
    });
  });

  return {
    products: [...products.values()].sort(
      (a, b) => b.quantity - a.quantity || b.total - a.total || a.name.localeCompare(b.name, "es"),
    ),
    hours,
    days: [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, day]) => day),
    payments: { cash: round2(cash), transfer: round2(transfer) },
    deliveries: { count: deliveries, fees: round2(deliveryFees) },
    outsideHours,
  };
}

// =========================================
// HOJAS
// =========================================

/**
 * cells: filas de { v, s } (valor y estilo). Los números se guardan como
 * número (para que Excel pueda sumar y graficar) y el texto en línea.
 */
function sheetXml(rows, { widths = [], freezeHeader = false, autoFilter = false, drawing = false } = {}) {
  const lastCol = Math.max(1, ...rows.map((row) => row.length));
  const lastRef = `${columnName(lastCol - 1)}${Math.max(rows.length, 1)}`;

  const data = rows
    .map((row, r) => {
      const cells = row
        .map((cell, c) => {
          if (cell == null || cell.v == null || cell.v === "") {
            return "";
          }
          const ref = `${columnName(c)}${r + 1}`;
          const style = cell.s ? ` s="${cell.s}"` : "";
          return typeof cell.v === "number"
            ? `<c r="${ref}"${style}><v>${cell.v}</v></c>`
            : `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${escapeXml(cell.v)}</t></is></c>`;
        })
        .join("");
      return `<row r="${r + 1}">${cells}</row>`;
    })
    .join("");

  const views = freezeHeader
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';

  const cols = widths.length
    ? `<cols>${widths
        .map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`)
        .join("")}</cols>`
    : "";

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<dimension ref="A1:${lastRef}"/>` +
    views +
    cols +
    `<sheetData>${data}</sheetData>` +
    (autoFilter ? `<autoFilter ref="A1:${lastRef}"/>` : "") +
    (drawing ? '<drawing r:id="rId1"/>' : "") +
    "</worksheet>"
  );
}

const text = (v, s = S_TEXT) => ({ v, s });
const money = (v) => ({ v: round2(v), s: S_MONEY });
const int = (v) => ({ v: Number(v || 0), s: S_INT });
const quantity = (v) => ({ v: round2(v), s: Number.isInteger(Number(v)) ? S_INT : S_DECIMAL });
const header = (...labels) => labels.map((label) => text(label, S_HEADER));

// =========================================
// GRÁFICAS
// =========================================

/**
 * Gráfica de barras con los datos de una hoja. horizontal = barras
 * acostadas (para nombres de producto). Incluye los valores en caché para
 * que se vea apenas se abre, sin recalcular.
 */
function chartXml({ title, sheet, labels, values, valueHeader, horizontal, moneyFormat }) {
  const count = labels.length;
  const last = count + 1;
  const ref = (col) => `'${sheet}'!$${col}$2:$${col}$${last}`;
  const format = moneyFormat ? '"$"#,##0' : "#,##0";

  const strPts = labels.map((label, i) => `<c:pt idx="${i}"><c:v>${escapeXml(label)}</c:v></c:pt>`).join("");
  const numPts = values.map((value, i) => `<c:pt idx="${i}"><c:v>${value}</c:v></c:pt>`).join("");

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" ' +
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<c:roundedCorners val="0"/>' +
    "<c:chart>" +
    `<c:title><c:tx><c:rich><a:bodyPr/><a:p><a:pPr><a:defRPr sz="1400" b="1"><a:solidFill><a:srgbClr val="${BRAND_BROWN}"/></a:solidFill></a:defRPr></a:pPr><a:r><a:rPr lang="es-CO" sz="1400" b="1"><a:solidFill><a:srgbClr val="${BRAND_BROWN}"/></a:solidFill></a:rPr><a:t>${escapeXml(title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>` +
    '<c:autoTitleDeleted val="0"/>' +
    "<c:plotArea><c:layout/>" +
    `<c:barChart><c:barDir val="${horizontal ? "bar" : "col"}"/><c:grouping val="clustered"/><c:varyColors val="0"/>` +
    '<c:ser><c:idx val="0"/><c:order val="0"/>' +
    `<c:tx><c:strRef><c:f>'${sheet}'!$B$1</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${escapeXml(valueHeader)}</c:v></c:pt></c:strCache></c:strRef></c:tx>` +
    `<c:spPr><a:solidFill><a:srgbClr val="${BRAND_RED}"/></a:solidFill></c:spPr>` +
    '<c:invertIfNegative val="0"/>' +
    `<c:dLbls><c:numFmt formatCode="${escapeXml(format)}" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>` +
    `<c:cat><c:strRef><c:f>${ref("A")}</c:f><c:strCache><c:ptCount val="${count}"/>${strPts}</c:strCache></c:strRef></c:cat>` +
    `<c:val><c:numRef><c:f>${ref("B")}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${count}"/>${numPts}</c:numCache></c:numRef></c:val>` +
    "</c:ser>" +
    '<c:gapWidth val="50"/>' +
    '<c:axId val="10"/><c:axId val="20"/>' +
    "</c:barChart>" +
    // Eje de categorías. En las barras acostadas, el más vendido queda arriba.
    `<c:catAx><c:axId val="10"/><c:scaling><c:orientation val="${horizontal ? "maxMin" : "minMax"}"/></c:scaling><c:delete val="0"/><c:axPos val="${horizontal ? "l" : "b"}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="20"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>` +
    `<c:valAx><c:axId val="20"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${horizontal ? "b" : "l"}"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E8D8B8"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="${escapeXml(format)}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="10"/><c:crosses val="${horizontal ? "max" : "autoZero"}"/><c:crossBetween val="between"/></c:valAx>` +
    "</c:plotArea>" +
    '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/>' +
    "</c:chart>" +
    "</c:chartSpace>"
  );
}

/** Ubicación de la gráfica en la hoja: de la columna E hacia la derecha. */
function drawingXml({ rows }) {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" ' +
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
    "<xdr:twoCellAnchor>" +
    '<xdr:from><xdr:col>4</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>' +
    `<xdr:to><xdr:col>15</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${rows}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>` +
    '<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Gráfica"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>' +
    '<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>' +
    '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">' +
    '<c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/>' +
    "</a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>"
  );
}

const STYLES_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0"/><numFmt numFmtId="165" formatCode="#,##0.##"/></numFmts>' +
  '<fonts count="3">' +
  '<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>' +
  `<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>` +
  `<font><b/><sz val="14"/><color rgb="FF${BRAND_BROWN}"/><name val="Calibri"/><family val="2"/></font>` +
  "</fonts>" +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  `<fill><patternFill patternType="solid"><fgColor rgb="FF${BRAND_RED}"/><bgColor indexed="64"/></patternFill></fill></fills>` +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="6">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  "</cellXfs>" +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
  "</styleSheet>";

// =========================================
// LIBRO
// =========================================

/**
 * sales: ventas que se están viendo. dateOf: hora real de cada venta.
 * periodText: texto del periodo para los títulos (p. ej. "01/12/2026").
 * Devuelve los bytes del archivo .xlsx.
 */
export function salesToXlsx(sales, dateOf, periodText) {
  const summary = summarizeSales(sales, dateOf);
  const sheets = [];

  // 1. Más vendidos
  const top = summary.products.slice(0, MAX_PRODUCTS_IN_CHART);
  sheets.push({
    name: "Más vendidos",
    rows: [
      header("Producto", "Unidades vendidas", "Total vendido", "Categoría"),
      ...summary.products.map((p) => [text(p.name), quantity(p.quantity), money(p.total), text(p.category)]),
    ],
    widths: [30, 18, 16, 22],
    chart: {
      title: `Lo que más se vende · ${periodText}`,
      labels: top.map((p) => p.name),
      values: top.map((p) => round2(p.quantity)),
      valueHeader: "Unidades vendidas",
      horizontal: true,
      // Las barras van solo hasta el puesto 15; la tabla tiene todos.
      rows: Math.max(18, top.length * 2 + 4),
    },
  });

  // 2. Por hora
  sheets.push({
    name: "Por hora",
    rows: [
      header("Desde las", "Total vendido", "Ventas"),
      ...summary.hours.map((h) => [text(h.label), money(h.total), int(h.count)]),
      ...(summary.outsideHours > 0
        ? [[], [text(`${summary.outsideHours} ventas fuera del horario de 7 a. m. a 8 p. m. (no están en la gráfica).`)]]
        : []),
    ],
    widths: [22, 16, 10],
    chart: {
      title: `Ventas por hora · ${periodText}`,
      labels: summary.hours.map((h) => h.label),
      values: summary.hours.map((h) => round2(h.total)),
      valueHeader: "Total vendido",
      moneyFormat: true,
      rows: 22,
    },
  });

  // 3. Por día
  sheets.push({
    name: "Por día",
    rows: [
      header("Día", "Total vendido", "Ventas"),
      ...summary.days.map((d) => [text(d.label), money(d.total), int(d.count)]),
    ],
    widths: [14, 16, 10],
    chart: {
      title: `Ventas por día · ${periodText}`,
      labels: summary.days.map((d) => d.label),
      values: summary.days.map((d) => round2(d.total)),
      valueHeader: "Total vendido",
      moneyFormat: true,
      rows: 22,
    },
  });

  // 4. Por medio de pago
  sheets.push({
    name: "Por pago",
    rows: [
      header("Medio de pago", "Valor"),
      [text("Efectivo"), money(summary.payments.cash)],
      [text("Nequi / Transferencia"), money(summary.payments.transfer)],
      [],
      [text("Domicilios", S_TITLE)],
      [text("Cantidad"), int(summary.deliveries.count)],
      [text("Cobrado por domicilios"), money(summary.deliveries.fees)],
    ],
    widths: [24, 16],
    chart: {
      title: `Efectivo y Nequi · ${periodText}`,
      labels: ["Efectivo", "Nequi / Transferencia"],
      values: [summary.payments.cash, summary.payments.transfer],
      valueHeader: "Valor",
      moneyFormat: true,
      rows: 18,
    },
  });

  // 5. Detalle: una fila por producto vendido
  const detail = [
    header(
      "Fecha", "Hora", "N.° de venta", "Producto", "Categoría", "Cantidad", "Precio unitario",
      "Subtotal", "Total de la venta", "Medio de pago", "Efectivo", "Nequi", "Tipo de venta",
      "Bodega", "Domicilio", "Vendedor",
    ),
  ];
  [...sales]
    .sort((a, b) => new Date(dateOf(a)) - new Date(dateOf(b)))
    .forEach((sale) => {
      const date = new Date(dateOf(sale));
      const { cash, transfer } = paymentParts(sale);
      (sale.items || []).forEach((item) => {
        detail.push([
          text(dayText(date)),
          text(`${pad(date.getHours())}:${pad(date.getMinutes())}`),
          text(String(sale.id || "").slice(0, 8).toUpperCase()),
          text(item.productName),
          text(item.categoryName ?? ""),
          quantity(item.quantity),
          money(item.finalUnitPrice),
          money(item.subtotal),
          money(sale.total),
          text(paymentLabel(sale.paymentMethod)),
          money(cash),
          money(transfer),
          text(saleTypeLabel(sale.saleType)),
          text(sale.deliveryLocation ?? ""),
          money(sale.deliveryFee),
          text(sale.sellerUsername ?? ""),
        ]);
      });
    });
  sheets.push({
    name: "Ventas",
    rows: detail,
    widths: [11, 7, 12, 28, 18, 10, 14, 12, 15, 20, 12, 12, 13, 9, 11, 14],
    freezeHeader: true,
    autoFilter: true,
  });

  // ----- Partes del archivo
  const files = [];
  const charted = sheets.filter((sheet) => sheet.chart);

  files.push({
    name: "[Content_Types].xml",
    data:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      sheets
        .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
        .join("") +
      charted
        .map((_, i) =>
          `<Override PartName="/xl/drawings/drawing${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>` +
          `<Override PartName="/xl/charts/chart${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`)
        .join("") +
      "</Types>",
  });

  files.push({
    name: "_rels/.rels",
    data:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      "</Relationships>",
  });

  files.push({
    name: "xl/workbook.xml",
    data:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      "<sheets>" +
      sheets.map((sheet, i) => `<sheet name="${escapeXml(sheet.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") +
      "</sheets>" +
      (sheets.find((s) => s.autoFilter)
        ? `<definedNames>${sheets
            .map((sheet, i) =>
              sheet.autoFilter
                ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${escapeXml(sheet.name)}'!$A$1:$${columnName(sheet.rows[0].length - 1)}$${sheet.rows.length}</definedName>`
                : "")
            .join("")}</definedNames>`
        : "") +
      "</workbook>",
  });

  files.push({
    name: "xl/_rels/workbook.xml.rels",
    data:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheets
        .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
        .join("") +
      `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      "</Relationships>",
  });

  files.push({ name: "xl/styles.xml", data: STYLES_XML });

  let chartNumber = 0;
  sheets.forEach((sheet, i) => {
    const hasChart = Boolean(sheet.chart);
    files.push({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: sheetXml(sheet.rows, {
        widths: sheet.widths,
        freezeHeader: sheet.freezeHeader,
        autoFilter: sheet.autoFilter,
        drawing: hasChart,
      }),
    });

    if (hasChart) {
      chartNumber += 1;
      files.push({
        name: `xl/worksheets/_rels/sheet${i + 1}.xml.rels`,
        data:
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${chartNumber}.xml"/>` +
          "</Relationships>",
      });
      files.push({ name: `xl/drawings/drawing${chartNumber}.xml`, data: drawingXml(sheet.chart) });
      files.push({
        name: `xl/drawings/_rels/drawing${chartNumber}.xml.rels`,
        data:
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart${chartNumber}.xml"/>` +
          "</Relationships>",
      });
      files.push({
        name: `xl/charts/chart${chartNumber}.xml`,
        data: chartXml({ ...sheet.chart, sheet: sheet.name }),
      });
    }
  });

  return zipStore(files);
}

export function downloadXlsx(bytes, fileName) {
  const blob = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
