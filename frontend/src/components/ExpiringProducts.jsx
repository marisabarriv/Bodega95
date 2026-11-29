import { useEffect, useState } from "react";

import InventoryService from "../services/InventoryService";
import { formatQuantity } from "../utils/inventoryFormat";
import { toInputDate } from "../utils/period";

/** AAAA-MM-DD → "02/12/2026". */
const formatDay = (value) => (value ? value.split("-").reverse().join("/") : "");

function whenText(expirationDate, today) {
    if (expirationDate < today) return "Ya venció";
    if (expirationDate === today) return "Vence hoy";
    return `Vence el ${formatDay(expirationDate)}`;
}

/**
 * Inventario (Bodega 95): productos con existencias cuyo lote vence en los
 * próximos 3 días o venció hace poco. Ayuda para la visita sanitaria.
 * Si no hay ninguno, no se muestra nada.
 */
function ExpiringProducts({ refreshKey = 0 }) {
    const [lots, setLots] = useState([]);

    useEffect(() => {
        let cancelled = false;

        InventoryService.findExpiring(3)
            .then((data) => {
                if (!cancelled) {
                    setLots(Array.isArray(data) ? data : []);
                }
            })
            // Es un aviso de ayuda: si falla, la página sigue igual.
            .catch(() => {});

        return () => {
            cancelled = true;
        };
    }, [refreshKey]);

    if (lots.length === 0) {
        return null;
    }

    const today = toInputDate(new Date());

    return (
        <section className="expiring" aria-label="Productos por vencer">
            <h2>Vencen pronto</h2>
            <ul>
                {lots.map((lot, index) => (
                    <li
                        key={`${lot.productId}-${lot.expirationDate}-${index}`}
                        className={lot.expirationDate < today ? "expiring-past" : ""}
                    >
                        <strong>{lot.productName}</strong>
                        <span>
                            {whenText(lot.expirationDate, today)} · quedan unas{" "}
                            {formatQuantity(lot.lotRemaining, lot.unitAbbreviation)} de ese lote
                            {Number(lot.currentStock) > Number(lot.lotRemaining) &&
                                ` (de ${formatQuantity(lot.currentStock, lot.unitAbbreviation)} en total)`}
                        </span>
                    </li>
                ))}
            </ul>
            <p>
                Es un cálculo: el sistema supone que se vende primero lo más viejo.
                Vende primero esas unidades o regístralas como pérdida («Vencido»)
                con un ajuste de inventario.
            </p>
        </section>
    );
}

export default ExpiringProducts;
