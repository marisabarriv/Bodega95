package com.bodega95.backend.config;
import com.bodega95.backend.unit.entity.Unit;
import com.bodega95.backend.unit.repository.UnitRepository;
import com.bodega95.backend.movementtype.entity.MovementType;
import com.bodega95.backend.movementtype.repository.MovementTypeRepository;
import com.bodega95.backend.productcategory.entity.ProductCategory;
import com.bodega95.backend.productcategory.repository.ProductCategoryRepository;
import com.bodega95.backend.sourcetype.entity.SourceType;
import com.bodega95.backend.sourcetype.repository.SourceTypeRepository;
import com.bodega95.backend.user.entity.Role;
import com.bodega95.backend.user.entity.User;
import com.bodega95.backend.user.repository.UserRepository;

import lombok.RequiredArgsConstructor;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

// Corre antes que cualquier otro inicializador (los datos base van primero).
@Order(0)
@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private final MovementTypeRepository movementTypeRepository;
    private final SourceTypeRepository sourceTypeRepository;
    private final ProductCategoryRepository productCategoryRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final UnitRepository unitRepository;

    @Value("${initial-admin.username}")
    private String initialAdminUsername;

    @Value("${initial-admin.phone}")
    private String initialAdminPhone;

    @Value("${initial-admin.password}")
    private String initialAdminPassword;

    @Override
    public void run(String... args) {

        createMovementType(
                "IN",
                "Entrada de inventario."
        );

        createMovementType(
                "OUT",
                "Salida de inventario."
        );

        createMovementType(
                "ADJUSTMENT",
                "Ajuste de inventario."
        );

        createSourceType(
                "PURCHASE",
                "Movimiento generado por una compra."
        );

        createSourceType(
                "SALE",
                "Movimiento generado por una venta."
        );

        createSourceType(
                "PRODUCTION",
                "Movimiento generado por producción."
        );

        createSourceType(
                "ORDER",
                "Movimiento generado por un pedido."
        );

        createSourceType(
                "ADJUSTMENT",
                "Movimiento generado por un ajuste de inventario."
        );

        createProductCategories();
        createUnits();
        createInitialAdmin();
    }

    // =========================================
    // CATEGORÍAS DE PRODUCTOS
    // =========================================

    /**
     * Categorías de Bodega 95, en el orden en que salen en Vender:
     * Comida, Bebidas y Café primero; las demás después. Solo se crean si
     * no existen (por nombre), así que no tocan las que el administrador
     * ya editó. No se crean "Tela" ni "Manta".
     */
    private void createProductCategories() {

        createProductCategory(
                "Comida",
                "Empanadas, deditos de queso, buñuelos, pastelitos y combos.",
                1
        );

        createProductCategory(
                "Bebidas",
                "Gaseosas, jugos y agua.",
                2
        );

        createProductCategory(
                "Café",
                "Tinto y café con leche. Un producto por tamaño: «Tinto 3 oz».",
                3
        );

        createProductCategory(
                "Cerveza",
                "Cerveza nacional e importada.",
                4
        );

        createProductCategory(
                "Insumos y desechables",
                "Vasos, bolsas, salseras e insumos (café, leche, azúcar).",
                5
        );

        createProductCategory(
                "Almuerzos",
                "Corrientazo y pasteles sobre pedido.",
                6
        );
    }

    private void createProductCategory(
            String name,
            String description,
            int displayOrder) {

        if (
                productCategoryRepository
                        .existsByNameIgnoreCase(name)
        ) {
            return;
        }

        productCategoryRepository.save(
                ProductCategory.builder()
                        .name(name)
                        .description(description)
                        .displayOrder(displayOrder)
                        .active(true)
                        .build()
        );
    }

    // =========================================
    // ADMINISTRADOR INICIAL
    // =========================================

    private void createInitialAdmin() {

        if (userRepository.countByRole(Role.ADMIN) > 0) {
            return;
        }

        validateInitialAdminData();

        validateInitialAdminUniqueFields();

        User admin = User.builder()
                .username(initialAdminUsername)
                .phone(initialAdminPhone)
                .password(
                        passwordEncoder.encode(initialAdminPassword)
                )
                .role(Role.ADMIN)
                .active(true)
                .build();

        userRepository.save(admin);
    }

    private void validateInitialAdminData() {

        if (
                initialAdminUsername == null
                        || initialAdminUsername.isBlank()
        ) {
            throw new IllegalStateException(
                    "INITIAL_ADMIN_USERNAME no está configurado."
            );
        }

        if (
                initialAdminPhone == null
                        || initialAdminPhone.isBlank()
        ) {
            throw new IllegalStateException(
                    "INITIAL_ADMIN_PHONE no está configurado."
            );
        }

        if (
                initialAdminPassword == null
                        || initialAdminPassword.isBlank()
        ) {
            throw new IllegalStateException(
                    "INITIAL_ADMIN_PASSWORD no está configurado."
            );
        }
    }

    private void validateInitialAdminUniqueFields() {

        if (
                userRepository
                        .findByUsername(initialAdminUsername)
                        .isPresent()
        ) {
            throw new IllegalStateException(
                    "El username del administrador inicial "
                            + "ya está registrado: "
                            + initialAdminUsername
            );
        }

        if (
                userRepository
                        .findByPhone(initialAdminPhone)
                        .isPresent()
        ) {
            throw new IllegalStateException(
                    "El teléfono del administrador inicial "
                            + "ya está registrado."
            );
        }
    }

    // =========================================
    // TIPOS DE MOVIMIENTO
    // =========================================

    private void createMovementType(
            String name,
            String description) {

        if (
                movementTypeRepository
                        .findByName(name)
                        .isEmpty()
        ) {
            movementTypeRepository.save(
                    MovementType.builder()
                            .name(name)
                            .description(description)
                            .active(true)
                            .build()
            );
        }
    }

    // =========================================
    // TIPOS DE ORIGEN
    // =========================================

    private void createSourceType(
            String name,
            String description) {

        if (
                sourceTypeRepository
                        .findByName(name)
                        .isEmpty()
        ) {
            sourceTypeRepository.save(
                    SourceType.builder()
                            .name(name)
                            .description(description)
                            .active(true)
                            .build()
            );
        }
    }

    /**
     * Unidades de Bodega 95. "und" y "paq" se cuentan en enteros;
     * "kg", "L" y "oz" (onzas, para el café) admiten decimales
     * (ver UnitUtils).
     */
    private void createUnits() {

        createUnit(
                "Unidad",
                "und"
        );

        createUnit(
                "Kilogramo",
                "kg"
        );

        createUnit(
                "Litro",
                "L"
        );

        createUnit(
                "Paquete",
                "paq"
        );

        createUnit(
                "Onza",
                "oz"
        );
    }

    private void createUnit(
            String name,
            String abbreviation) {

        // El nombre también es único: una base antigua puede tener ya
        // "Unidad" con la abreviatura "#" (se sigue contando en enteros).
        if (
                unitRepository
                        .existsByAbbreviationIgnoreCase(abbreviation)
                        || unitRepository.existsByNameIgnoreCase(name)
        ) {
            return;
        }

        unitRepository.save(
                Unit.builder()
                        .name(name)
                        .abbreviation(abbreviation)
                        .active(true)
                        .build()
        );
    }
}
