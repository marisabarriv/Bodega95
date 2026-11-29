import { useEffect, useState } from "react";
import useUnsavedChanges from "../hooks/useUnsavedChanges";

import ProductService from "../services/ProductService";
import { isWholeUnit, unitLabel } from "../utils/inventoryFormat";
import BarcodeScanModal from "./BarcodeScanModal";

/** Unidad por defecto: "Unidad (und)" (o "#" en datos antiguos). */
function defaultUnitId(units) {
  const byAbbreviation = (abbreviation) =>
    units.find(
      (unit) =>
        `${unit.abbreviation || ""}`.trim().toLowerCase() === abbreviation,
    );

  const unit =
    byAbbreviation("und") ||
    byAbbreviation("#") ||
    units.find((item) => isWholeUnit(item.abbreviation, item.name)) ||
    units[0];

  return unit ? unit.id : "";
}

/**
 * Categorías que se venden siempre por Unidad (igual que el servidor):
 * la unidad la pone la categoría. Las demás (Insumos y desechables)
 * dejan elegir.
 */
const UNIT_ONLY_CATEGORIES = ["comida", "bebidas", "café", "cafe", "cerveza", "almuerzos"];

const isUnitOnlyCategory = (category) =>
  UNIT_ONLY_CATEGORIES.includes(String(category?.name || "").trim().toLowerCase());

function ProductForm({ product = null, onSuccess, onCancel }) {
  const isEditing = Boolean(product);

  const [categories, setCategories] = useState([]);
  const [units, setUnits] = useState([]);

  const [loadingData, setLoadingData] = useState(true);
  const [loading, setLoading] = useState(false);

  const [result, setResult] = useState("");
  const [resultType, setResultType] = useState("");

  // Ventana de la cámara para leer el código de barras.
  const [scanOpen, setScanOpen] = useState(false);

  // En edición, el formulario empieza con los datos del producto.
  // (El formulario se crea de nuevo cada vez que se abre la ventana.)
  const [form, setForm] = useState(() =>
    product
      ? {
          categoryId: product.categoryId || "",
          unitId: product.unitId || "",
          barcode: product.barcode || "",
          name: product.name || "",
          price: product.unitPrice ?? product.purchasePrice ?? "",
          // En edición no se toca el inventario.
          initialStock: "",
          minimumStock: product.minimumStock ?? "",
          active: product.active ?? true,
        }
      : {
          categoryId: "",
          // Se completa con "Unidad (und)" al cargar las unidades.
          unitId: "",
          barcode: "",
          name: "",
          price: "",
          initialStock: "",
          minimumStock: "",
          active: true,
        },
  );
  // Datos sin guardar: el formulario cambió respecto de cómo se abrió.
  // (La unidad por defecto no cuenta como cambio: no la escribió el usuario.)
  const [initialForm, setInitialForm] = useState(() => JSON.stringify(form));
  useUnsavedChanges(JSON.stringify(form) !== initialForm);

  // =========================================
  // CARGAR CATEGORÍAS Y UNIDADES
  // =========================================

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoadingData(true);
        setResult("");
        setResultType("");

        const [categoriesData, unitsData] = await Promise.all([
          ProductService.findCategories(),
          ProductService.findUnits(),
        ]);

        setCategories(categoriesData.filter((category) => category.active));

        const activeUnits = unitsData.filter(
          (unit) => unit.active || unit.id === product?.unitId,
        );

        setUnits(activeUnits);

        // Producto nuevo: "Unidad (und)" por defecto.
        const unitId = defaultUnitId(activeUnits);

        setForm((previous) =>
          previous.unitId ? previous : { ...previous, unitId },
        );
        setInitialForm((previous) => {
          const start = JSON.parse(previous);

          return start.unitId
            ? previous
            : JSON.stringify({ ...start, unitId });
        });
      } catch (error) {
        setResult(
          error.message || "No fue posible cargar las categorías y unidades.",
        );
        setResultType("error");
      } finally {
        setLoadingData(false);
      }
    };

    loadData();
  }, [product?.unitId]);

  // =========================================
  // CAMBIAR CAMPOS
  // =========================================

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;

    setForm((previous) => {
      const next = {
        ...previous,
        [name]: type === "checkbox" ? checked : value,
      };

      // «Se cuenta por» lo pone la categoría: Comida, Bebidas, Café,
      // Cerveza y Almuerzos van por Unidad. Al pasar a Insumos se deja
      // Unidad y se puede cambiar.
      if (name === "categoryId") {
        const category = categories.find((item) => String(item.id) === String(value));
        if (isUnitOnlyCategory(category) || !previous.unitId) {
          next.unitId = defaultUnitId(units) || previous.unitId;
        }
      }

      return next;
    });

    setResult("");
    setResultType("");
  };

  // =========================================
  // UNIDAD ELEGIDA
  // =========================================

  const selectedUnit = units.find((unit) => unit.id === form.unitId) || null;

  const selectedCategory =
    categories.find((category) => String(category.id) === String(form.categoryId)) || null;

  // Unidad fija por la categoría (no se elige).
  const unitLocked = isUnitOnlyCategory(selectedCategory);

  // Por unidad o por paquete: solo enteros. Kilos o litros: decimales.
  const wholeUnit = selectedUnit
    ? isWholeUnit(selectedUnit.abbreviation, selectedUnit.name)
    : true;

  const stockStep = wholeUnit ? "1" : "0.01";

  const unitText = (unit) =>
    `${unit.name} (${unitLabel(unit.abbreviation, unit.name)})`;

  // =========================================
  // ENVIAR FORMULARIO
  // =========================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    setResult("");
    setResultType("");

    // =====================================
    // VALIDACIONES
    // =====================================

    if (!form.name.trim()) {
      setResult("El nombre del producto es obligatorio.");
      setResultType("error");
      return;
    }

    if (!form.categoryId) {
      setResult("Debes seleccionar una categoría.");
      setResultType("error");
      return;
    }

    if (!form.price) {
      setResult("El precio es obligatorio.");
      setResultType("error");
      return;
    }

    if (Number(form.price) <= 0) {
      setResult("El precio debe ser mayor que cero.");
      setResultType("error");
      return;
    }

    if (!selectedUnit) {
      setResult("Elige cómo se cuenta el producto (por ejemplo, Unidad).");
      setResultType("error");
      return;
    }

    // =====================================
    // VALIDAR STOCK SEGÚN LA UNIDAD
    // =====================================

    if (form.minimumStock !== "" && Number(form.minimumStock) < 0) {
      setResult("El stock mínimo no puede ser negativo.");
      setResultType("error");
      return;
    }

    if (
      wholeUnit &&
      form.minimumStock !== "" &&
      !Number.isInteger(Number(form.minimumStock))
    ) {
      setResult(
        "El stock mínimo debe ser un número entero, porque este producto se cuenta por unidades.",
      );
      setResultType("error");
      return;
    }


    if (!isEditing && form.initialStock !== "") {
      const initialStock = Number(form.initialStock);

      if (!Number.isFinite(initialStock) || initialStock < 0) {
        setResult("El stock inicial no puede ser negativo.");
        setResultType("error");
        return;
      }

      if (wholeUnit && !Number.isInteger(initialStock)) {
        setResult(
          "El stock inicial debe ser un número entero, porque este producto se cuenta por unidades.",
        );
        setResultType("error");
        return;
      }
    }
    // =====================================
    // PREPARAR DATOS
    // =====================================

    const price = Number(form.price);

    const request = {
      categoryId: form.categoryId,

      unitId: selectedUnit.id,

      barcode: form.barcode.trim() || null,

      name: form.name.trim(),

      // El costo (purchasePrice) lo pone la última compra: no se envía,
      // así editar el producto no lo borra.

      unitPrice: price,

      // Compatibilidad con ProductRequest
      // actual del backend.
      wholesalePrice: null,

      minimumWholesaleQuantity: 0,

      minimumStock: form.minimumStock === "" ? null : Number(form.minimumStock),

      // Todo se compra listo y se revende: no se fabrica nada.
      purchasable: product?.purchasable ?? true,

      manufacturable: product?.manufacturable ?? false,

      active: form.active,
    };

    if (!isEditing) {
      request.initialStock =
        form.initialStock === "" ? null : Number(form.initialStock);
    }

    // =====================================
    // CREAR / EDITAR
    // =====================================

    try {
      setLoading(true);

      let savedProduct;

      if (isEditing) {
        savedProduct = await ProductService.update(product.id, request);

        setResult("Producto actualizado correctamente.");
      } else {
        savedProduct = await ProductService.create(request);

        setResult(
          `Producto creado correctamente. Código interno: ${savedProduct.internalCode}`,
        );
      }

      setResultType("success");

      if (onSuccess) {
        onSuccess(savedProduct);
      }
    } catch (error) {
      setResult(
        error.message ||
          (isEditing
            ? "No fue posible actualizar el producto."
            : "No fue posible crear el producto."),
      );

      setResultType("error");
    } finally {
      setLoading(false);
    }
  };

  // =========================================
  // CARGANDO
  // =========================================

  if (loadingData) {
    return (
      <div className="product-form-loading">
        <p>Cargando información del producto...</p>
      </div>
    );
  }

  // =========================================
  // FORMULARIO
  // =========================================

  return (
    <div className="product-form">
      <form onSubmit={handleSubmit}>
        {/* =============================
                    INFORMACIÓN GENERAL
                   ============================= */}

        <div className="product-form-section">
          <div className="product-form-section-title">
            <h3>Información general</h3>
          </div>

          <div className="product-form-grid">
            <div className="form-group">
              <label htmlFor="productName">Nombre</label>

              <input
                id="productName"
                name="name"
                type="text"
                value={form.name}
                onChange={handleChange}
                placeholder="Ej.: Empanada, Tinto, Gaseosa personal"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="barcode">
                Código de barras
                <span className="optional"> (opcional)</span>
              </label>

              <div className="barcode-field-row">
                <input
                  id="barcode"
                  name="barcode"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={form.barcode}
                  onChange={handleChange}
                  // El lector físico termina con Enter: no debe guardar
                  // el formulario a medio llenar.
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                    }
                  }}
                  placeholder="Escanea o escribe"
                />

                <button
                  type="button"
                  className="scan-camera-button"
                  onClick={() => setScanOpen(true)}
                  aria-label="Escanear código de barras con la cámara"
                >
                  Escanear
                </button>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="categoryId">Categoría</label>

              <select
                id="categoryId"
                name="categoryId"
                value={form.categoryId}
                onChange={handleChange}
                required
              >
                <option value="">Seleccionar categoría</option>

                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>

              {/^caf[eé]$/i.test(selectedCategory?.name?.trim() ?? "") && (
                <small className="field-help">
                  Un producto por tamaño, con la onza en el nombre y contado por
                  Unidad: «Tinto 3 oz», «Café con leche 7 oz».
                </small>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="unitId">Se cuenta por</label>

              <select
                id="unitId"
                name="unitId"
                value={form.unitId}
                onChange={handleChange}
                disabled={unitLocked}
                required
              >
                {!form.unitId && <option value="">Seleccionar unidad</option>}

                {units.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unitText(unit)}
                  </option>
                ))}
              </select>

              <small className="field-help">
                {unitLocked
                  ? `Los productos de ${selectedCategory.name} se cuentan por Unidad.`
                  : isEditing
                  ? "Si el producto ya tiene existencias o movimientos, la unidad no se puede cambiar."
                  : wholeUnit
                    ? "Lo que se vende (tinto, empanadas, gaseosas) va por Unidad: solo números enteros."
                    : "Por kilo, litro u onza se pueden usar decimales (por ejemplo 2,5)."}
              </small>
            </div>
          </div>
        </div>

        {/* =============================
                    PRECIO
                   ============================= */}

        <div className="product-form-section">
          <div className="product-form-section-title">
            <h3>Precio</h3>
          </div>

          <div className="product-form-grid">
            <div className="form-group">
              <label htmlFor="price">Precio</label>

              <input
                id="price"
                name="price"
                type="number"
                min="0"
                step="0.01"
                value={form.price}
                onChange={handleChange}
                placeholder="0"
                required
              />

              {selectedUnit && (
                <small className="field-help">
                  Precio de venta por {selectedUnit.name.toLowerCase()}.
                </small>
              )}
            </div>
          </div>
        </div>

        {/* =============================
                    INVENTARIO
                   ============================= */}

        <div className="product-form-section">
          <div className="product-form-section-title">
            <h3>Inventario</h3>
          </div>

          <div className="product-form-grid">
            {!isEditing && (
              <div className="form-group">
                <label htmlFor="initialStock">
                  Stock inicial
                  <span className="optional"> (opcional)</span>
                </label>

                <input
                  id="initialStock"
                  name="initialStock"
                  type="number"
                  min="0"
                  step={stockStep}
                  value={form.initialStock}
                  onChange={handleChange}
                  placeholder="0"
                />
              </div>
            )}

            <div className="form-group">
              <label htmlFor="minimumStock">Stock mínimo</label>

              <input
                id="minimumStock"
                name="minimumStock"
                type="number"
                min="0"
                step={stockStep}
                value={form.minimumStock}
                onChange={handleChange}
                placeholder="0"
              />

              <small className="field-help">
                Cuando queden esta cantidad o menos, Inventario avisa «Stock
                bajo».
              </small>
            </div>
          </div>
        </div>

        {/* =============================
                    ESTADO
                   ============================= */}

        {isEditing && (
          <div className="product-form-section">
            <div className="product-form-section-title">
              <h3>Estado</h3>
            </div>

            <div className="product-form-options">
              <label className="checkbox-option">
                <input
                  type="checkbox"
                  name="active"
                  checked={form.active}
                  onChange={handleChange}
                />

                <span>Producto activo</span>
              </label>
            </div>
          </div>
        )}

        {/* =============================
                    RESULTADO
                   ============================= */}

        {result && <div className={`result ${resultType}`}>{result}</div>}

        {/* =============================
                    BOTONES
                   ============================= */}

        <div className="product-form-actions">
          <button
            type="button"
            className="product-cancel-button"
            onClick={onCancel}
            disabled={loading}
          >
            Cancelar
          </button>

          <button
            type="submit"
            className="product-submit-button"
            disabled={loading}
          >
            {loading
              ? isEditing
                ? "Guardando..."
                : "Creando..."
              : isEditing
                ? "Guardar cambios"
                : "Crear producto"}
          </button>
        </div>
      </form>

      {/* Leer el código de barras con la cámara (o lector / a mano) */}
      <BarcodeScanModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        onDetected={(code) => {
          setScanOpen(false);
          setForm((previous) => ({ ...previous, barcode: code }));
          setResult("");
          setResultType("");
        }}
        title="Escanear código de barras"
      />
    </div>
  );
}

export default ProductForm;
