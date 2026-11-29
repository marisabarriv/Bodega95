import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

import Modal from "../components/Modal";
import LoadError from "../components/LoadError";
import TourButton from "../components/TourButton";
import { BarcodeScanner } from "../components/BarcodeScanModal";
import InventoryService from "../services/InventoryService";
import { formatQuantity, isWholeUnit } from "../utils/inventoryFormat";
import { getUser } from "../utils/session";

import "../styles/inventory.css";
import "../styles/scanner.css";

/** Motivo con el que quedan los ajustes del conteo en el historial. */
const COUNT_REASON = "Error de conteo – conteo con escáner";

const round2 = (value) => Math.round(Number(value) * 100) / 100;

// El conteo a medias se guarda en este dispositivo: si se cierra la app o
// se va el internet, se sigue donde iba.
const storageKey = () => `bodega95.inventoryCount.${getUser()?.username || "anon"}`;

function readSaved() {
    try {
        const saved = JSON.parse(window.localStorage.getItem(storageKey()) || "null");
        return saved && typeof saved.counts === "object" ? saved : null;
    } catch {
        return null;
    }
}

function writeSaved(value) {
    try {
        if (value) {
            window.localStorage.setItem(storageKey(), JSON.stringify(value));
        } else {
            window.localStorage.removeItem(storageKey());
        }
    } catch {
        // Sin almacenamiento: el conteo sigue en pantalla.
    }
}

const normalizeCode = (code) => String(code || "").trim().toLowerCase();

/** Diferencia entre lo contado y lo que dice el sistema. */
function differenceText(counted, system) {
    const diff = round2(counted - system);
    if (diff === 0) return { className: "count-ok", text: "Cuadra" };
    if (diff > 0) return { className: "count-over", text: `+${diff}` };
    return { className: "count-short", text: `${diff}` };
}

/**
 * Contar el inventario escaneando (Bodega 95): cada código que se escanea
 * suma 1 al producto al que pertenece, con el lector de códigos o con la
 * cámara. Al guardar, solo se ajustan los productos contados cuyo número
 * no coincide con el del sistema; los que no se escanearon se quedan
 * igual (se pueden marcar como «No hay»).
 */
function InventoryCountPage() {

    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);

    const [saved] = useState(readSaved);
    const [counts, setCounts] = useState(() => saved?.counts || {});
    const [order, setOrder] = useState(() => saved?.order || []);
    const [startedAt] = useState(() => saved?.startedAt || new Date().toISOString());

    const [code, setCode] = useState("");
    const [lastScan, setLastScan] = useState(null);
    const [cameraOpen, setCameraOpen] = useState(false);
    const [search, setSearch] = useState("");
    const [showMissing, setShowMissing] = useState(false);

    const [confirmOpen, setConfirmOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveResult, setSaveResult] = useState(null);

    const codeInputRef = useRef(null);


    useEffect(() => {
        let cancelled = false;

        InventoryService.findAll()
            .then((data) => {
                if (!cancelled) {
                    setItems(Array.isArray(data) ? data : []);
                    setError("");
                }
            })
            .catch((loadError) => {
                if (!cancelled) {
                    setError(loadError.message || "No fue posible cargar el inventario.");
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
    }, [reloadKey]);


    // Guardar el avance en el dispositivo.
    useEffect(() => {
        writeSaved(Object.keys(counts).length ? { counts, order, startedAt } : null);
    }, [counts, order, startedAt]);


    const byId = useMemo(
        () => new Map(items.map((item) => [item.productId, item])),
        [items],
    );

    const byCode = useMemo(() => {
        const map = new Map();
        items.forEach((item) => {
            if (item.barcode) map.set(normalizeCode(item.barcode), item);
            if (item.internalCode) map.set(normalizeCode(item.internalCode), item);
        });
        return map;
    }, [items]);


    // =========================================
    // CONTAR
    // =========================================

    const setCount = (productId, value) => {
        setCounts((current) => ({ ...current, [productId]: value }));
        setOrder((current) => [productId, ...current.filter((id) => id !== productId)]);
    };

    const handleCode = (rawCode) => {
        const item = byCode.get(normalizeCode(rawCode));

        if (!item) {
            setLastScan({ error: true, code: String(rawCode).trim() });
            navigator.vibrate?.([60, 60, 60]);
            return;
        }

        const next = round2(Number(counts[item.productId] || 0) + 1);
        setCount(item.productId, next);
        setLastScan({ error: false, name: item.productName, count: next });
    };

    const submitCode = (event) => {
        event.preventDefault();
        if (code.trim()) {
            handleCode(code);
        }
        setCode("");
        codeInputRef.current?.focus();
    };

    const change = (productId, delta) => {
        const value = Math.max(0, round2(Number(counts[productId] || 0) + delta));
        setCount(productId, value);
    };

    const typeCount = (productId, text) => {
        if (text === "") {
            setCount(productId, "");
            return;
        }
        const value = Number(text);
        if (Number.isFinite(value) && value >= 0) {
            setCount(productId, text);
        }
    };

    const removeCount = (productId) => {
        setCounts((current) => {
            const next = { ...current };
            delete next[productId];
            return next;
        });
        setOrder((current) => current.filter((id) => id !== productId));
    };


    // =========================================
    // LISTAS
    // =========================================

    const counted = order
        .filter((id) => counts[id] !== undefined && byId.has(id))
        .map((id) => {
            const item = byId.get(id);
            const value = counts[id] === "" ? 0 : round2(counts[id]);
            return { item, value, system: round2(item.quantity) };
        });

    const missing = items
        .filter((item) => counts[item.productId] === undefined)
        .sort((a, b) =>
            String(a.categoryName || "").localeCompare(String(b.categoryName || ""), "es")
            || String(a.productName).localeCompare(String(b.productName), "es"));

    const searchText = search.trim().toLowerCase();
    const searchResults = searchText
        ? missing
            .filter((item) => `${item.productName} ${item.categoryName || ""}`.toLowerCase().includes(searchText))
            .slice(0, 8)
        : [];

    const changes = counted.filter((row) => row.value !== row.system);
    const invalid = counted.filter((row) => {
        const whole = isWholeUnit(row.item.unitAbbreviation, row.item.unitName);
        return whole && !Number.isInteger(row.value);
    });


    // =========================================
    // GUARDAR
    // =========================================

    const handleSave = async () => {
        if (saving) {
            return;
        }

        setSaving(true);
        const done = [];
        const failed = [];

        // Uno por uno: si uno falla (por ejemplo, otra persona vendió
        // mientras se contaba), los demás se guardan igual.
        for (const row of changes) {
            try {
                await InventoryService.adjust({
                    productId: row.item.productId,
                    countedQuantity: row.value,
                    reason: COUNT_REASON,
                });
                done.push(row);
            } catch (saveError) {
                failed.push({ ...row, message: saveError.message });
            }
        }

        // Los que se guardaron y los que ya cuadraban salen del conteo; los
        // que fallaron se quedan para revisarlos.
        const keep = new Set(failed.map((row) => row.item.productId));
        setCounts((current) =>
            Object.fromEntries(Object.entries(current).filter(([id]) => keep.has(id))));
        setOrder((current) => current.filter((id) => keep.has(id)));

        setSaveResult({ done, failed, unchanged: counted.length - changes.length });
        setConfirmOpen(false);
        setSaving(false);
        setLoading(true);
        setReloadKey((key) => key + 1);
    };

    const discard = () => {
        if (window.confirm("¿Borrar todo lo contado? No se guarda ningún ajuste.")) {
            setCounts({});
            setOrder([]);
            setLastScan(null);
        }
    };


    // =========================================
    // PANTALLA
    // =========================================

    if (error && !items.length && !loading) {
        return (
            <LoadError
                title="Contar inventario"
                message={error}
                onRetry={() => {
                    setError("");
                    setLoading(true);
                    setReloadKey((key) => key + 1);
                }}
            />
        );
    }

    return (
        <div className="inv-page count-page">

            <div className="inv-header">
                <div className="tour-title-row">
                    <h1>Contar inventario</h1>
                    <TourButton />
                </div>
                <p>
                    Escanea cada unidad: cada código suma 1 al producto. Al terminar, se
                    ajustan solo los productos contados que no cuadran.
                </p>
                <Link to="/inventory" className="count-back">← Volver a Inventario</Link>
            </div>

            <p className="count-tip">
                Conviene contar cuando no se esté vendiendo: una venta durante el conteo
                cambia las existencias.
            </p>

            {/* ESCANEAR */}

            <section className="count-scan">
                <form onSubmit={submitCode} className="count-scan-form">
                    <label htmlFor="countCode">Código de barras</label>
                    <div className="count-scan-row">
                        <input
                            id="countCode"
                            ref={codeInputRef}
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            autoFocus
                            value={code}
                            onChange={(event) => setCode(event.target.value)}
                            placeholder="Escanea con el lector o escribe el código"
                            disabled={loading && !items.length}
                        />
                        <button type="submit" className="inv-button-primary">Sumar</button>
                    </div>
                </form>

                <button
                    type="button"
                    className="inv-button-secondary count-camera-button"
                    onClick={() => setCameraOpen((open) => !open)}
                >
                    {cameraOpen ? "Cerrar cámara" : "Escanear con cámara"}
                </button>

                {cameraOpen && (
                    <BarcodeScanner
                        continuous
                        onDetected={handleCode}
                        onCancel={() => setCameraOpen(false)}
                        cancelLabel="Cerrar cámara"
                    />
                )}

                {lastScan && (
                    <p
                        className={`count-last ${lastScan.error ? "count-last-error" : ""}`}
                        role="status"
                        aria-live="polite"
                    >
                        {lastScan.error
                            ? `El código ${lastScan.code} no está registrado en ningún producto.`
                            : `${lastScan.name}: ${lastScan.count}`}
                    </p>
                )}
            </section>

            {/* PRODUCTOS SIN CÓDIGO */}

            <section className="count-section">
                <label htmlFor="countSearch" className="count-label">
                    Agregar un producto sin código (empanadas, tinto...)
                </label>
                <input
                    id="countSearch"
                    type="search"
                    className="inv-search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Buscar producto por nombre"
                />
                {searchResults.length > 0 && (
                    <ul className="count-search-results">
                        {searchResults.map((item) => (
                            <li key={item.productId}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCount(item.productId, 0);
                                        setSearch("");
                                    }}
                                >
                                    {item.productName}
                                    <span>{item.categoryName}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {/* CONTADO */}

            <section className="count-section">
                <h2>
                    Contado ({counted.length} {counted.length === 1 ? "producto" : "productos"})
                </h2>

                {counted.length === 0 ? (
                    <p className="inv-message">Todavía no has contado nada.</p>
                ) : (
                    <ul className="count-list">
                        {counted.map(({ item, value, system }) => {
                            const whole = isWholeUnit(item.unitAbbreviation, item.unitName);
                            const diff = differenceText(value, system);
                            return (
                                <li key={item.productId}>
                                    <div className="count-name">
                                        <strong>{item.productName}</strong>
                                        <span>
                                            Sistema: {formatQuantity(system, item.unitAbbreviation, item.unitName)}
                                        </span>
                                    </div>
                                    <div className="count-controls">
                                        <button
                                            type="button"
                                            aria-label={`Restar uno a ${item.productName}`}
                                            onClick={() => change(item.productId, -1)}
                                        >
                                            −
                                        </button>
                                        <input
                                            type="number"
                                            inputMode={whole ? "numeric" : "decimal"}
                                            min="0"
                                            step={whole ? "1" : "0.01"}
                                            value={counts[item.productId]}
                                            onChange={(event) => typeCount(item.productId, event.target.value)}
                                            aria-label={`Contado de ${item.productName}`}
                                        />
                                        <button
                                            type="button"
                                            aria-label={`Sumar uno a ${item.productName}`}
                                            onClick={() => change(item.productId, 1)}
                                        >
                                            +
                                        </button>
                                    </div>
                                    <span className={`count-diff ${diff.className}`}>{diff.text}</span>
                                    <button
                                        type="button"
                                        className="count-remove"
                                        onClick={() => removeCount(item.productId)}
                                        aria-label={`Quitar ${item.productName} del conteo`}
                                    >
                                        Quitar
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>

            {/* SIN CONTAR */}

            <section className="count-section">
                <button
                    type="button"
                    className="count-missing-toggle"
                    aria-expanded={showMissing}
                    onClick={() => setShowMissing((open) => !open)}
                >
                    {showMissing ? "▾" : "▸"} Sin contar ({missing.length}): se quedan igual
                </button>

                {showMissing && (
                    missing.length === 0 ? (
                        <p className="inv-message">Ya contaste todos los productos.</p>
                    ) : (
                        <ul className="count-missing">
                            {missing.map((item) => (
                                <li key={item.productId}>
                                    <span>
                                        <strong>{item.productName}</strong>
                                        {" · "}
                                        {item.categoryName} · sistema{" "}
                                        {formatQuantity(item.quantity, item.unitAbbreviation, item.unitName)}
                                    </span>
                                    <button
                                        type="button"
                                        className="inv-button-secondary"
                                        onClick={() => setCount(item.productId, 0)}
                                    >
                                        No hay (0)
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )
                )}
            </section>

            {/* GUARDAR */}

            {saveResult && (
                <div
                    className={`result ${saveResult.failed.length ? "error" : "success"} inv-result`}
                    role="status"
                >
                    {saveResult.done.length > 0 &&
                        `Se ajustaron ${saveResult.done.length} ${saveResult.done.length === 1 ? "producto" : "productos"}. `}
                    {saveResult.unchanged > 0 &&
                        `${saveResult.unchanged} ya cuadraban. `}
                    {saveResult.failed.length > 0 && (
                        <>
                            No se pudieron ajustar:{" "}
                            {saveResult.failed.map((row) => `${row.item.productName} (${row.message})`).join("; ")}.
                            Siguen en la lista para revisarlos.
                        </>
                    )}
                    {saveResult.done.length === 0 && saveResult.failed.length === 0 && saveResult.unchanged === 0 &&
                        "No había nada que guardar."}
                </div>
            )}

            {invalid.length > 0 && (
                <div className="result error inv-result" role="alert">
                    Estos productos se cuentan en números enteros:{" "}
                    {invalid.map((row) => row.item.productName).join(", ")}.
                </div>
            )}

            <div className="product-form-actions count-actions">
                <button
                    type="button"
                    className="product-cancel-button"
                    onClick={discard}
                    disabled={counted.length === 0 || saving}
                >
                    Borrar conteo
                </button>
                <button
                    type="button"
                    className="product-submit-button"
                    onClick={() => setConfirmOpen(true)}
                    disabled={counted.length === 0 || invalid.length > 0 || saving}
                >
                    Guardar conteo
                </button>
            </div>

            <Modal
                open={confirmOpen}
                onClose={() => {
                    if (!saving) setConfirmOpen(false);
                }}
                title="¿Guardar el conteo?"
            >
                <div className="pos-confirm">
                    {changes.length === 0 ? (
                        <p>Todo lo contado cuadra con el sistema: no hay nada que ajustar.</p>
                    ) : (
                        <>
                            <p>
                                Se ajustarán {changes.length}{" "}
                                {changes.length === 1 ? "producto" : "productos"} con el motivo
                                «{COUNT_REASON}». Los que no contaste se quedan igual.
                            </p>
                            <ul className="count-confirm-list">
                                {changes.map(({ item, value, system }) => (
                                    <li key={item.productId}>
                                        <strong>{item.productName}</strong>:{" "}
                                        {formatQuantity(system, item.unitAbbreviation, item.unitName)} →{" "}
                                        <b>{formatQuantity(value, item.unitAbbreviation, item.unitName)}</b>
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                    <div className="product-form-actions">
                        <button
                            type="button"
                            className="product-cancel-button"
                            onClick={() => setConfirmOpen(false)}
                            disabled={saving}
                        >
                            Volver
                        </button>
                        <button
                            type="button"
                            className="product-submit-button"
                            onClick={handleSave}
                            disabled={saving}
                        >
                            {saving ? "Guardando..." : changes.length ? "Guardar ajustes" : "Terminar"}
                        </button>
                    </div>
                </div>
            </Modal>
        </div>
    );
}

export default InventoryCountPage;
