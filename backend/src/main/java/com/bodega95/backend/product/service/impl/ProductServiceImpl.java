package com.bodega95.backend.product.service.impl;

import com.bodega95.backend.common.exception.DuplicateResourceException;
import com.bodega95.backend.common.exception.ResourceNotFoundException;
import com.bodega95.backend.product.dto.requests.ProductRequest;
import com.bodega95.backend.product.dto.response.ProductResponse;
import com.bodega95.backend.product.entity.Product;
import com.bodega95.backend.product.mapper.ProductMapper;
import com.bodega95.backend.product.repository.ProductRepository;
import com.bodega95.backend.product.service.ProductService;
import com.bodega95.backend.productcategory.entity.ProductCategory;
import com.bodega95.backend.productcategory.repository.ProductCategoryRepository;
import com.bodega95.backend.unit.entity.Unit;
import com.bodega95.backend.unit.repository.UnitRepository;
import com.bodega95.backend.inventorymovement.service.InventoryMovementService;
import com.bodega95.backend.inventorymovement.repository.InventoryMovementRepository;
import com.bodega95.backend.inventory.repository.InventoryRepository;
import com.bodega95.backend.common.util.UnitUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
public class ProductServiceImpl implements ProductService {

    private final ProductRepository productRepository;
    private final ProductMapper productMapper;
    private final ProductCategoryRepository productCategoryRepository;
    private final UnitRepository unitRepository;
    private final InventoryMovementService inventoryMovementService;
    private final InventoryRepository inventoryRepository;
    private final InventoryMovementRepository inventoryMovementRepository;

    @Override
    @Transactional(readOnly = true)
    public List<ProductResponse> findAll(boolean includeInactive) {

        // Venta, inventario, etc. solo necesitan los activos. La pantalla
        // de Productos pide también los inactivos para poder reactivarlos.
        return (includeInactive
                        ? productRepository.findAll()
                        : productRepository.findByActiveTrue())
                .stream()
                .map(productMapper::toResponse)
                .toList();
    }


    @Override
    @Transactional(readOnly = true)
    public ProductResponse findById(UUID id) {

        Product product =
                productRepository.findById(id)
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Producto no encontrado con id: " + id
                                ));

        return productMapper.toResponse(product);
    }


    @Override
    public ProductResponse create(ProductRequest request) {

        normalizeBarcode(request);
        normalizeName(request);

        validateUniqueFields(request, null);
        validateUniqueName(request.getName(), null);


        // =========================================
        // CATEGORÍA Y UNIDAD (deben existir, estar
        // activas y corresponder entre sí)
        // =========================================

        ProductCategory category =
                findActiveCategory(request.getCategoryId());

        Unit unit =
                findActiveUnit(request.getUnitId());

        validateCategoryMatchesUnit(category, unit);

        validatePrices(request);

        validateQuantities(request, unit);


        // =========================================
        // CREAR PRODUCTO
        // =========================================

        Product product =
                productMapper.toEntity(request);


        // =========================================
        // GENERAR CÓDIGO INTERNO AUTOMÁTICO
        // =========================================

        Long sequence =
                productRepository.getNextInternalCode();

        String internalCode =
                String.format(
                        "PROD-%05d",
                        sequence
                );

        product.setInternalCode(internalCode);


        // =========================================
        // ASIGNAR RELACIONES
        // =========================================

        product.setCategory(category);
        product.setUnit(unit);

        if (product.getActive() == null) {
            product.setActive(true);
        }


        // =========================================
        // GUARDAR
        // =========================================

        Product savedProduct =
                productRepository.save(product);

        if (request.getInitialStock() != null
                && request.getInitialStock().signum() > 0) {

            inventoryMovementService.registerMovement(
                    savedProduct.getId(),
                    "IN", "ADJUSTMENT",
                    null,
                    request.getInitialStock(),
                    "Stock inicial"
            );
        }


        return productMapper.toResponse(savedProduct);
    }


    @Override
    public ProductResponse update(
            UUID id,
            ProductRequest request) {

        normalizeBarcode(request);


        Product product =
                productRepository.findById(id)
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Producto no encontrado con id: " + id
                                ));


        normalizeName(request);

        validateUniqueFields(request, id);
        validateUniqueName(request.getName(), id);


        // =========================================
        // CATEGORÍA Y UNIDAD
        // =========================================
        //
        // Si no se envían, se conservan las actuales.
        // =========================================

        ProductCategory category =
                request.getCategoryId() != null
                        ? findActiveCategory(request.getCategoryId())
                        : product.getCategory();

        Unit unit =
                request.getUnitId() != null
                        ? findActiveUnit(request.getUnitId())
                        : product.getUnit();

        validateCategoryMatchesUnit(category, unit);

        validateNoUnitChangeWithHistory(product, unit);

        validatePrices(request);

        validateQuantities(request, unit);


        // =========================================
        // ACTUALIZAR DATOS
        // =========================================

        productMapper.updateEntity(
                request,
                product
        );

        product.setCategory(category);
        product.setUnit(unit);


        // =========================================
        // IMPORTANTE
        // =========================================
        //
        // internalCode NO se modifica.
        //
        // El producto conserva:
        // - su id
        // - su código interno
        // - su inventario
        //
        // aunque cambiemos nombre, precio,
        // categoría, unidad o código de barras.
        // =========================================


        Product updatedProduct =
                productRepository.save(product);


        return productMapper.toResponse(updatedProduct);
    }


    @Override
    public void delete(UUID id) {

        Product product =
                productRepository.findById(id)
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Producto no encontrado."
                                ));

        if (!Boolean.TRUE.equals(product.getActive())) {

            throw new IllegalArgumentException(
                    "El producto ya se encuentra inactivo."
            );
        }

        product.setActive(false);

        productRepository.save(product);
    }


    // =========================================
    // CATEGORÍA Y UNIDAD
    // =========================================

    private ProductCategory findActiveCategory(UUID categoryId) {

        ProductCategory category =
                productCategoryRepository.findById(categoryId)
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Categoría no encontrada."
                                ));

        if (!Boolean.TRUE.equals(category.getActive())) {

            throw new IllegalArgumentException(
                    "La categoría seleccionada está inactiva."
            );
        }

        return category;
    }


    private Unit findActiveUnit(UUID unitId) {

        Unit unit =
                unitRepository.findById(unitId)
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Unidad no encontrada."
                                ));

        if (!Boolean.TRUE.equals(unit.getActive())) {

            throw new IllegalArgumentException(
                    "La unidad seleccionada está inactiva."
            );
        }

        return unit;
    }


    /**
     * Regla de unidades por categoría.
     *
     * En Bodega 95 el usuario elige la unidad de cada producto (por
     * defecto "Unidad (und)"), así que las categorías nuevas (Café,
     * Comida, Bebidas, Cerveza, Insumos y desechables, Almuerzos) no
     * obligan una unidad. Solo se conserva, por compatibilidad con
     * datos antiguos, que una categoría "Manta" vaya en unidades enteras
     * y una "Tela" en una unidad con decimales.
     */
    static void validateCategoryMatchesUnit(
            ProductCategory category,
            Unit unit) {

        String categoryName = category.getName() != null
                ? category.getName().toLowerCase().trim()
                : "";

        if (categoryName.contains("manta")
                && !UnitUtils.isWholeUnit(unit)) {

            throw new IllegalArgumentException(
                    "Las mantas se registran por unidad (und)."
            );
        }

        if (categoryName.contains("tela")
                && !UnitUtils.isDecimalUnit(unit)) {

            throw new IllegalArgumentException(
                    "Las telas se registran en una unidad con decimales (por ejemplo, metros)."
            );
        }
    }


    /**
     * Cambiar la unidad de un producto que ya tiene existencias o
     * movimientos cambiaría el significado de todas sus cantidades
     * (15 unidades pasarían a ser 15 kilos). Por eso se bloquea.
     */
    private void validateNoUnitChangeWithHistory(
            Product product,
            Unit newUnit) {

        if (Objects.equals(product.getUnit().getId(), newUnit.getId())) {
            return;
        }

        if (hasStockOrHistory(product.getId())) {

            throw new IllegalArgumentException(
                    "No se puede cambiar la unidad de un producto que ya tiene "
                            + "existencias o movimientos de inventario. "
                            + "Crea un producto nuevo y desactiva este."
            );
        }
    }


    private boolean hasStockOrHistory(UUID productId) {

        boolean hasStock = inventoryRepository.findById(productId)
                .map(inventory -> inventory.getQuantity() != null
                        && inventory.getQuantity().signum() != 0)
                .orElse(false);

        return hasStock
                || inventoryMovementRepository.existsByProductId(productId);
    }


    // =========================================
    // PRECIOS Y CANTIDADES
    // =========================================

    /**
     * RN-05: el precio de compra y el precio unitario son el mismo
     * concepto. Si no llega precio de compra se usa el unitario; si
     * llega uno distinto se rechaza.
     */
    static void validatePrices(ProductRequest request) {

        if (request.getUnitPrice() == null) {
            return;
        }

        if (request.getPurchasePrice() == null) {

            request.setPurchasePrice(request.getUnitPrice());

            return;
        }

        if (request.getPurchasePrice().compareTo(request.getUnitPrice()) != 0) {

            throw new IllegalArgumentException(
                    "El precio de compra y el precio unitario deben ser iguales."
            );
        }
    }


    /** Los productos por unidad o por paquete solo admiten cantidades enteras. */
    static void validateQuantities(ProductRequest request, Unit unit) {

        if (!UnitUtils.isWholeUnit(unit)) {
            return;
        }

        if (!isWhole(request.getMinimumStock())) {

            throw new IllegalArgumentException(
                    "El stock mínimo de un producto por unidad debe ser un número entero."
            );
        }

        if (!isWhole(request.getInitialStock())) {

            throw new IllegalArgumentException(
                    "El stock inicial de un producto por unidad debe ser un número entero."
            );
        }
    }


    private static boolean isWhole(BigDecimal value) {

        return value == null
                || value.signum() == 0
                || value.stripTrailingZeros().scale() <= 0;
    }


    // =========================================
    // VALIDACIONES
    // =========================================

    private void validateUniqueFields(
            ProductRequest request,
            UUID currentProductId) {

        if (request.getBarcode() == null
                || request.getBarcode().isBlank()) {

            return;
        }


        // CREAR
        if (currentProductId == null) {

            if (productRepository
                    .existsByBarcodeIgnoreCase(
                            request.getBarcode()
                    )) {

                throw new DuplicateResourceException(
                        "Ya existe un producto con ese código de barras."
                );
            }

            return;
        }


        // EDITAR
        if (productRepository
                .existsByBarcodeIgnoreCaseAndIdNot(
                        request.getBarcode(),
                        currentProductId
                )) {

            throw new DuplicateResourceException(
                    "Ya existe otro producto con ese código de barras."
            );
        }
    }


    // =========================================
    // NOMBRE ÚNICO
    // =========================================

    /** Quita espacios sobrantes: "  Manta   Wayuu " → "Manta Wayuu". */
    private void normalizeName(ProductRequest request) {

        if (request.getName() != null) {
            request.setName(request.getName().trim().replaceAll("\\s+", " "));
        }
    }

    /**
     * Decisión del negocio: no puede haber dos productos con el mismo nombre
     * (sin distinguir mayúsculas), ni siquiera si uno está desactivado:
     * en ese caso se reactiva el existente en lugar de crear otro.
     */
    private void validateUniqueName(String name, UUID currentProductId) {

        if (name == null || name.isBlank()) {
            return;
        }

        var existing = currentProductId == null
                ? productRepository.findFirstByNameIgnoreCase(name)
                : productRepository.findFirstByNameIgnoreCaseAndIdNot(name, currentProductId);

        if (existing.isEmpty()) {
            return;
        }

        Product other = existing.get();

        throw new DuplicateResourceException(
                Boolean.TRUE.equals(other.getActive())
                        ? "Ya existe un producto llamado \"" + other.getName() + "\" ("
                                + other.getInternalCode() + "). Usa un nombre diferente."
                        : "Ya existe un producto desactivado llamado \"" + other.getName() + "\" ("
                                + other.getInternalCode() + "). Reactívalo en lugar de crear otro."
        );
    }


    // =========================================
    // NORMALIZAR CÓDIGO DE BARRAS
    // =========================================

    private void normalizeBarcode(ProductRequest request) {

        if (request.getBarcode() != null
                && request.getBarcode().isBlank()) {

            request.setBarcode(null);
        }
    }
}