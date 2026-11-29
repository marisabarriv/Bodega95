import { useEffect, useRef, useState } from "react";
import useUnsavedChanges from "../hooks/useUnsavedChanges";

import InventoryService from "../services/InventoryService";
import PurchaseService from "../services/PurchaseService";
import {
    formatQuantity,
    isWholeUnit,
} from "../utils/inventoryFormat";
import { newClientRequestId } from "../utils/offlineStore";
import { isConnectionError } from "../services/apiClient";
import { PARTNERS } from "../utils/salePayment";

const money = (value) =>
    `$${Number(value || 0).toLocaleString("es-CO", {
        maximumFractionDigits: 2,
    })}`;

const round2 = (value) => Math.round(Number(value) * 100) / 100;

/**
 * Cantidad y costo por unidad de una línea. Por paquete: cantidad =
 * paquetes × unidades por paquete y costo = precio del paquete ÷ unidades
 * (2 decimales, igual que el servidor).
 */
const lineValues = (line) => {
    if (line.byPackage) {
        const units = Number(line.unitsPerPackage || 0);
        return {
            quantity: Number(line.packages || 0) * units,
            unitCost: units > 0 ? round2(Number(line.packagePrice || 0) / units) : 0,
        };
    }
    return { quantity: Number(line.quantity || 0), unitCost: Number(line.unitCost || 0) };
};

// Subtotal en centavos para evitar errores de decimales.
const lineCents = (line) => {
    const { quantity, unitCost } = lineValues(line);
    return Math.round(quantity * unitCost * 100);
};

let nextKey = 1;

const emptyLine = () => ({
    key: nextKey++,
    productId: "",
    byPackage: false,
    quantity: "",
    unitCost: "",
    packages: "",
    unitsPerPackage: "",
    packagePrice: "",
    expirationDate: "",
});

const PURCHASE_PAYMENTS = [
    ["CASH", "Efectivo"],
    ["TRANSFER", "Nequi / transferencia"],
    ["MIXED", "Mixto"],
];


/**
 * Registrar una compra: proveedor, quién pagó, productos, cantidades y
 * costo (por unidad o por paquete) y vencimiento opcional.
 * Al guardar, el backend suma las cantidades al inventario y actualiza el
 * costo de cada producto con el de esta compra.
 */
function PurchaseForm({ onSuccess, onCancel }) {

    const [products, setProducts] = useState([]);
    const [loadingProducts, setLoadingProducts] = useState(true);
    const [loadError, setLoadError] = useState("");

    const [lines, setLines] = useState(() => [emptyLine()]);
    const [observations, setObservations] = useState("");
    const [supplier, setSupplier] = useState("");
    const [paidBy, setPaidBy] = useState("");
    const [paymentMethod, setPaymentMethod] = useState("");

    const [showErrors, setShowErrors] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState("");

    const savingRef = useRef(false);

    // Mismo identificador en todos los reintentos de este formulario: si se
    // corta la conexión justo al guardar, volver a pulsar no lo duplica.
    const [clientRequestId] = useState(newClientRequestId);

    // Datos sin guardar: alguna línea o las observaciones tienen algo escrito.
    useUnsavedChanges(
        observations.trim() !== "" || supplier.trim() !== "" ||
        lines.some((line) => line.productId || line.quantity || line.unitCost
            || line.packages || line.packagePrice)
    );


    // Productos activos con su unidad y existencia actual.
    useEffect(() => {

        let cancelled = false;

        InventoryService.findAll()
            .then((data) => {
                if (!cancelled) {
                    setProducts(Array.isArray(data) ? data : []);
                }
            })
            .catch((error) => {
                if (!cancelled) {
                    setLoadError(error.message);
                }
            })
            .finally(() => {
                if (!cancelled) {
                    setLoadingProducts(false);
                }
            });

        return () => {
            cancelled = true;
        };

    }, []);


    const findProduct = (productId) =>
        products.find((product) => product.productId === productId);


    // =========================================
    // LÍNEAS
    // =========================================

    const updateLine = (key, field, value) => {
        setSaveError("");
        setLines((current) =>
            current.map((line) =>
                line.key === key ? { ...line, [field]: value } : line
            )
        );
    };

    const addLine = () => setLines((current) => [...current, emptyLine()]);

    const removeLine = (key) =>
        setLines((current) =>
            current.length === 1
                ? [emptyLine()]
                : current.filter((line) => line.key !== key)
        );


    // =========================================
    // VALIDACIÓN (mensajes concretos por línea)
    // =========================================

    const lineError = (line) => {

        const product = findProduct(line.productId);

        if (!product) {
            return "Elige un producto.";
        }

        const whole = isWholeUnit(product.unitAbbreviation, product.unitName);

        if (line.byPackage) {
            if (!(Number(line.packages) > 0) || !Number.isInteger(Number(line.packages))) {
                return "Escribe cuántos paquetes compraste (número entero).";
            }
            if (!(Number(line.unitsPerPackage) > 0) || !Number.isInteger(Number(line.unitsPerPackage))) {
                return "Escribe cuántas unidades trae cada paquete (número entero).";
            }
            if (!(Number(line.packagePrice) > 0)) {
                return "Escribe el precio de cada paquete (mayor que cero).";
            }
            if (!(lineValues(line).unitCost > 0)) {
                return "El costo por unidad da $0: revisa el precio del paquete.";
            }
            return "";
        }

        const quantity = Number(line.quantity);

        if (line.quantity === "" || !(quantity > 0)) {
            return "Escribe una cantidad mayor que cero.";
        }

        if (whole && !Number.isInteger(quantity)) {
            return `${product.productName} se maneja en unidades: la cantidad debe ser un número entero.`;
        }

        if (line.unitCost === "" || !(Number(line.unitCost) > 0)) {
            return "Escribe el costo unitario (mayor que cero).";
        }

        return "";
    };

    const errors = lines.map(lineError);
    const hasErrors = errors.some(Boolean);

    const totalCents = lines.reduce(
        (total, line) => total + (lineError(line) ? 0 : lineCents(line)),
        0
    );


    // =========================================
    // GUARDAR
    // =========================================

    const handleSubmit = async (event) => {

        event.preventDefault();

        setShowErrors(true);

        if (hasErrors || savingRef.current) {
            return;
        }

        savingRef.current = true;
        setSaving(true);
        setSaveError("");

        try {
            const purchase = await PurchaseService.create({
                clientRequestId,
                total: totalCents / 100,
                observations: observations.trim() || null,
                supplier: supplier.trim() || null,
                paidBy: paidBy || null,
                paymentMethod: paymentMethod || null,
                items: lines.map((line) => {
                    const { quantity, unitCost } = lineValues(line);
                    const expirationDate = line.expirationDate || null;
                    return line.byPackage
                        ? {
                            productId: line.productId,
                            quantity,
                            packagePrice: Number(line.packagePrice),
                            unitsPerPackage: Number(line.unitsPerPackage),
                            expirationDate,
                        }
                        : { productId: line.productId, quantity, unitCost, expirationDate };
                }),
            });

            onSuccess(purchase);

        } catch (error) {
            setSaveError(
                isConnectionError(error)
                    ? error.message + " Puedes volver a pulsar Guardar: si ya se había registrado, no se repetirá."
                    : error.message
            );
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    };


    if (loadingProducts) {
        return <p className="inv-message">Cargando productos...</p>;
    }

    if (loadError) {
        return <div className="result error inv-result">{loadError}</div>;
    }


    const chosenIds = lines.map((line) => line.productId).filter(Boolean);

    return (
        // "product-form" reutiliza los estilos legibles del formulario
        // de productos (letra grande, bordes visibles, botones de 50 px).
        <div className="product-form">
            <form className="purchase-form" onSubmit={handleSubmit} noValidate>

                <div className="product-form-grid">
                    <div className="form-group">
                        <label htmlFor="purchaseSupplier">
                            Proveedor<span className="optional"> (opcional)</span>
                        </label>
                        <input
                            id="purchaseSupplier"
                            type="text"
                            maxLength={100}
                            value={supplier}
                            onChange={(event) => setSupplier(event.target.value)}
                            placeholder="Ej.: Distriloiza Bovea"
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="purchasePaidBy">
                            ¿Quién pagó?<span className="optional"> (opcional)</span>
                        </label>
                        <select
                            id="purchasePaidBy"
                            value={paidBy}
                            onChange={(event) => setPaidBy(event.target.value)}
                        >
                            <option value="">Elegir socio</option>
                            {PARTNERS.map((partner) => (
                                <option key={partner} value={partner}>{partner}</option>
                            ))}
                        </select>
                    </div>

                    <div className="form-group">
                        <label htmlFor="purchasePayment">
                            ¿Cómo se pagó?<span className="optional"> (opcional)</span>
                        </label>
                        <select
                            id="purchasePayment"
                            value={paymentMethod}
                            onChange={(event) => setPaymentMethod(event.target.value)}
                        >
                            <option value="">Elegir</option>
                            {PURCHASE_PAYMENTS.map(([value, label]) => (
                                <option key={value} value={value}>{label}</option>
                            ))}
                        </select>
                    </div>
                </div>

                <ol className="purchase-lines">

                    {lines.map((line, index) => {

                        const product = findProduct(line.productId);
                        const whole = product
                            ? isWholeUnit(product.unitAbbreviation, product.unitName)
                            : true;
                        const unitWord = product && !whole
                            ? product.unitAbbreviation || "unidad"
                            : "unidad";
                        const values = lineValues(line);
                        const error = showErrors ? errors[index] : "";

                        return (
                            <li
                                key={line.key}
                                className={`purchase-line ${error ? "purchase-line-error" : ""}`}
                            >

                                <div className="purchase-line-head">
                                    <span className="purchase-line-number">
                                        Producto {index + 1}
                                    </span>

                                    {lines.length > 1 && (
                                        <button
                                            type="button"
                                            className="purchase-remove"
                                            onClick={() => removeLine(line.key)}
                                        >
                                            Quitar
                                        </button>
                                    )}
                                </div>

                                <div className="form-group">
                                    <label htmlFor={`product-${line.key}`}>Producto</label>
                                    <select
                                        id={`product-${line.key}`}
                                        value={line.productId}
                                        onChange={(event) =>
                                            updateLine(line.key, "productId", event.target.value)
                                        }
                                    >
                                        <option value="">Elegir producto</option>
                                        {products
                                            .filter(
                                                (option) =>
                                                    option.productId === line.productId ||
                                                    !chosenIds.includes(option.productId)
                                            )
                                            .map((option) => (
                                                <option key={option.productId} value={option.productId}>
                                                    {option.productName}
                                                    {option.categoryName ? ` (${option.categoryName})` : ""}
                                                </option>
                                            ))}
                                    </select>

                                    {product && (
                                        <small className="field-help">
                                            Hay ahora:{" "}
                                            {formatQuantity(
                                                product.quantity,
                                                product.unitAbbreviation,
                                                product.unitName
                                            )}
                                        </small>
                                    )}
                                </div>

                                <div className="purchase-mode" role="radiogroup" aria-label="Cómo se compró">
                                    {[[false, "Por unidad"], [true, "Por paquete"]].map(([value, label]) => (
                                        <button
                                            key={label}
                                            type="button"
                                            role="radio"
                                            aria-checked={line.byPackage === value}
                                            className={line.byPackage === value ? "active" : ""}
                                            onClick={() => updateLine(line.key, "byPackage", value)}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>

                                {line.byPackage ? (
                                    <div className="product-form-grid">
                                        <div className="form-group">
                                            <label htmlFor={`packages-${line.key}`}>Paquetes</label>
                                            <input
                                                id={`packages-${line.key}`}
                                                type="number"
                                                inputMode="numeric"
                                                min="0"
                                                step="1"
                                                value={line.packages}
                                                onChange={(event) =>
                                                    updateLine(line.key, "packages", event.target.value)
                                                }
                                                placeholder="Ej.: 2"
                                            />
                                        </div>
                                        <div className="form-group">
                                            <label htmlFor={`units-${line.key}`}>Unidades por paquete</label>
                                            <input
                                                id={`units-${line.key}`}
                                                type="number"
                                                inputMode="numeric"
                                                min="0"
                                                step="1"
                                                value={line.unitsPerPackage}
                                                onChange={(event) =>
                                                    updateLine(line.key, "unitsPerPackage", event.target.value)
                                                }
                                                placeholder="Ej.: 50"
                                            />
                                        </div>
                                        <div className="form-group">
                                            <label htmlFor={`pprice-${line.key}`}>Precio del paquete ($)</label>
                                            <input
                                                id={`pprice-${line.key}`}
                                                type="number"
                                                inputMode="decimal"
                                                min="0"
                                                step="0.01"
                                                value={line.packagePrice}
                                                onChange={(event) =>
                                                    updateLine(line.key, "packagePrice", event.target.value)
                                                }
                                                placeholder="Ej.: 6200"
                                            />
                                        </div>
                                        {values.quantity > 0 && values.unitCost > 0 && (
                                            <p className="field-help purchase-package-result">
                                                Entran <b>{values.quantity}</b> unidades a{" "}
                                                <b>{money(values.unitCost)}</b> cada una.
                                            </p>
                                        )}
                                    </div>
                                ) : (
                                <div className="product-form-grid">

                                    <div className="form-group">
                                        <label htmlFor={`qty-${line.key}`}>
                                            Cantidad ({whole ? "unidades" : unitWord})
                                        </label>
                                        <input
                                            id={`qty-${line.key}`}
                                            type="number"
                                            inputMode={whole ? "numeric" : "decimal"}
                                            min="0"
                                            step={whole ? "1" : "0.01"}
                                            value={line.quantity}
                                            onChange={(event) =>
                                                updateLine(line.key, "quantity", event.target.value)
                                            }
                                            placeholder={whole ? "Ej.: 10" : "Ej.: 25,5"}
                                        />
                                    </div>

                                    <div className="form-group">
                                        <label htmlFor={`cost-${line.key}`}>
                                            Costo por {unitWord} ($)
                                        </label>
                                        <input
                                            id={`cost-${line.key}`}
                                            type="number"
                                            inputMode="decimal"
                                            min="0"
                                            step="0.01"
                                            value={line.unitCost}
                                            onChange={(event) =>
                                                updateLine(line.key, "unitCost", event.target.value)
                                            }
                                            placeholder="Ej.: 1800"
                                        />
                                    </div>

                                </div>
                                )}

                                <div className="form-group">
                                    <label htmlFor={`exp-${line.key}`}>
                                        Vence el<span className="optional"> (opcional)</span>
                                    </label>
                                    <input
                                        id={`exp-${line.key}`}
                                        type="date"
                                        value={line.expirationDate}
                                        onChange={(event) =>
                                            updateLine(line.key, "expirationDate", event.target.value)
                                        }
                                    />
                                </div>

                                {error ? (
                                    <p className="purchase-line-message" role="alert">
                                        {error}
                                    </p>
                                ) : (
                                    !errors[index] && (
                                        <p className="purchase-line-subtotal">
                                            Subtotal: <b>{money(lineCents(line) / 100)}</b>
                                        </p>
                                    )
                                )}

                            </li>
                        );
                    })}

                </ol>

                {chosenIds.length < products.length && (
                    <button
                        type="button"
                        className="purchase-add"
                        onClick={addLine}
                    >
                        + Agregar otro producto
                    </button>
                )}

                <div className="form-group">
                    <label htmlFor="purchaseObservations">
                        Observaciones
                        <span className="optional"> (opcional)</span>
                    </label>
                    <input
                        id="purchaseObservations"
                        type="text"
                        maxLength={200}
                        value={observations}
                        onChange={(event) => setObservations(event.target.value)}
                        placeholder="Ej.: factura 1234"
                    />
                </div>

                {/* RESUMEN: qué pasará con el inventario */}

                {!hasErrors && (
                    <div className="purchase-summary">
                        <p>Al registrar la compra, el inventario quedará así:</p>
                        <ul>
                            {lines.map((line) => {
                                const product = findProduct(line.productId);
                                const before = Number(product.quantity || 0);
                                const after = before + lineValues(line).quantity;

                                return (
                                    <li key={line.key}>
                                        <strong>{product.productName}:</strong>{" "}
                                        {formatQuantity(before, product.unitAbbreviation, product.unitName)}
                                        {" → "}
                                        <b>
                                            {formatQuantity(after, product.unitAbbreviation, product.unitName)}
                                        </b>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                )}

                <div className="purchase-total">
                    <span>Total de la compra</span>
                    <strong>{money(totalCents / 100)}</strong>
                </div>

                {saveError && (
                    <div className="result error inv-result" role="alert">
                        {saveError}
                    </div>
                )}

                {showErrors && hasErrors && (
                    <div className="result error inv-result" role="alert">
                        Revisa los datos marcados en rojo antes de registrar la compra.
                    </div>
                )}

                <div className="product-form-actions">
                    <button
                        type="button"
                        className="product-cancel-button"
                        onClick={onCancel}
                        disabled={saving}
                    >
                        Cancelar
                    </button>

                    <button
                        type="submit"
                        className="product-submit-button"
                        disabled={saving}
                    >
                        {saving ? "Registrando..." : "Registrar compra"}
                    </button>
                </div>

            </form>
        </div>
    );
}

export default PurchaseForm;
