package com.bodega95.backend.purchase.service.impl;

import com.bodega95.backend.common.exception.BusinessException;
import com.bodega95.backend.common.exception.ResourceNotFoundException;
import com.bodega95.backend.inventorymovement.service.InventoryMovementService;
import com.bodega95.backend.product.entity.Product;
import com.bodega95.backend.product.repository.ProductRepository;
import com.bodega95.backend.purchase.dto.requests.PurchaseItemRequest;
import com.bodega95.backend.purchase.dto.requests.PurchaseRequest;
import com.bodega95.backend.purchase.dto.response.PurchaseResponse;
import com.bodega95.backend.purchase.entity.Purchase;
import com.bodega95.backend.purchase.entity.PurchaseItem;
import com.bodega95.backend.purchase.mapper.PurchaseMapper;
import com.bodega95.backend.purchase.repository.PurchaseRepository;
import com.bodega95.backend.purchase.service.PurchaseService;
import com.bodega95.backend.security.util.SecurityUtils;
import com.bodega95.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
public class PurchaseServiceImpl implements PurchaseService {

    private final PurchaseRepository purchaseRepository;
    private final PurchaseMapper purchaseMapper;
    private final ProductRepository productRepository;
    private final InventoryMovementService inventoryMovementService;
    private final UserRepository userRepository;

    @Override
    @Transactional(readOnly = true)
    public List<PurchaseResponse> findAll() {

        return purchaseRepository.findAllByOrderByCreatedAtDesc()
                .stream()
                .map(purchaseMapper::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public PurchaseResponse findById(UUID id) {

        Purchase purchase =
                purchaseRepository.findById(id)
                        .orElseThrow(() ->
                                new ResourceNotFoundException(
                                        "Compra no encontrada con id: "
                                                + id));

        return purchaseMapper.toResponse(purchase);
    }

    @Override
    public PurchaseResponse create(PurchaseRequest request) {

        // Reintento de una compra que ya llegó (se cortó la conexión al
        // guardarla): se devuelve la existente y NO se suma otra vez al inventario.
        if (request.getClientRequestId() != null) {
            var existing = purchaseRepository.findByClientRequestId(request.getClientRequestId());
            if (existing.isPresent()) {
                return purchaseMapper.toResponse(existing.get());
            }
        }

        BigDecimal calculatedTotal = BigDecimal.ZERO;

        Purchase purchase =
                purchaseMapper.toEntity(request);

        purchase.getItems().clear();

        for (PurchaseItemRequest itemRequest : request.getItems()) {

            Product product =
                    productRepository.findById(
                                    itemRequest.getProductId())
                            .orElseThrow(() ->
                                    new ResourceNotFoundException(
                                            "Producto no encontrado con id: "
                                                    + itemRequest.getProductId()));

            validateProduct(product);

            BigDecimal unitCost = resolveUnitCost(itemRequest, product);

            BigDecimal subtotal =
                    itemRequest.getQuantity()
                            .multiply(unitCost)
                            .setScale(2, RoundingMode.HALF_UP);

            calculatedTotal =
                    calculatedTotal.add(subtotal);

            PurchaseItem purchaseItem =
                    PurchaseItem.builder()
                            .purchase(purchase)
                            .product(product)
                            .quantity(itemRequest.getQuantity())
                            .unitCost(unitCost)
                            .packagePrice(itemRequest.getPackagePrice() == null
                                    ? null
                                    : itemRequest.getPackagePrice()
                                            .setScale(2, RoundingMode.HALF_UP))
                            .unitsPerPackage(itemRequest.getUnitsPerPackage())
                            .expirationDate(itemRequest.getExpirationDate())
                            .build();

            purchase.getItems().add(purchaseItem);
        }

        calculatedTotal =
                calculatedTotal.setScale(
                        2,
                        RoundingMode.HALF_UP
                );

        BigDecimal requestTotal =
                request.getTotal()
                        .setScale(2, RoundingMode.HALF_UP);

        if (calculatedTotal.compareTo(requestTotal) != 0) {

            throw new BusinessException(
                    "El total de la compra no coincide con "
                            + "la suma de sus productos. "
                            + "Total calculado: "
                            + calculatedTotal
                            + ", total recibido: "
                            + requestTotal
            );
        }

        purchase.setTotal(calculatedTotal);
        purchase.setSupplier(trimToNull(request.getSupplier()));
        purchase.setPaidBy(trimToNull(request.getPaidBy()));

        purchase.setCreatedBy(
                SecurityUtils.currentUsername()
                        .flatMap(userRepository::findByUsername)
                        .orElse(null)
        );

        Purchase savedPurchase =
                purchaseRepository.save(purchase);

        // El costo de cada producto queda con el de su última compra, así
        // el margen (precio de venta - costo) está siempre al día.
        for (PurchaseItem item : savedPurchase.getItems()) {
            item.getProduct().setPurchasePrice(item.getUnitCost());
        }

        for (PurchaseItem item : savedPurchase.getItems()) {

            inventoryMovementService.registerMovement(
                    item.getProduct().getId(),
                    "IN",
                    "PURCHASE",
                    savedPurchase.getId(),
                    item.getQuantity(),
                    request.getObservations() != null
                            && !request.getObservations().isBlank()
                            ? "Compra. " + request.getObservations().trim()
                            : "Compra"
            );
        }

        return purchaseMapper.toResponse(savedPurchase);
    }

    @Override
    public PurchaseResponse update(
            UUID id,
            PurchaseRequest request) {

        purchaseRepository.findById(id)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Compra no encontrada con id: "
                                        + id));

        throw new BusinessException(
                "Las compras no pueden modificarse después de registrarse."
        );
    }

    @Override
    public void delete(UUID id) {

        purchaseRepository.findById(id)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Compra no encontrada con id: "
                                        + id));

        throw new BusinessException(
                "Las compras no pueden eliminarse después de registrarse."
        );
    }

    /**
     * Costo por unidad del ítem. Si se compró por paquete (precio del
     * paquete y unidades por paquete) lo calcula el servidor:
     * precio del paquete / unidades, con 2 decimales.
     */
    private static BigDecimal resolveUnitCost(
            PurchaseItemRequest itemRequest,
            Product product) {

        boolean hasPackagePrice = itemRequest.getPackagePrice() != null;
        boolean hasUnits = itemRequest.getUnitsPerPackage() != null;

        if (hasPackagePrice != hasUnits) {
            throw new BusinessException(
                    "Para comprar por paquete escribe el precio del paquete "
                            + "y cuántas unidades trae: " + product.getName());
        }

        if (hasPackagePrice) {
            return itemRequest.getPackagePrice()
                    .divide(BigDecimal.valueOf(itemRequest.getUnitsPerPackage()),
                            2, RoundingMode.HALF_UP);
        }

        if (itemRequest.getUnitCost() == null) {
            throw new BusinessException(
                    "Escribe el costo por unidad o el precio del paquete: "
                            + product.getName());
        }

        return itemRequest.getUnitCost().setScale(2, RoundingMode.HALF_UP);
    }

    private static String trimToNull(String text) {
        return text == null || text.isBlank() ? null : text.trim();
    }

    private void validateProduct(Product product) {

        if (!Boolean.TRUE.equals(product.getActive())) {

            throw new BusinessException(
                    "El producto no está activo: "
                            + product.getName()
            );
        }

        if (!Boolean.TRUE.equals(product.getPurchasable())) {

            throw new BusinessException(
                    "El producto no está habilitado para compras: "
                            + product.getName()
            );
        }
    }
}