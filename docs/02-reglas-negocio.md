# Documento de Reglas de Negocio

| Campo                    | Valor                |
| ------------------------ | -------------------- |
| **Proyecto**             | Bodega 95      |
| **Documento**            | Reglas de Negocio    |
| **Código**               | DOC-02               |
| **Versión**              | v1.0.0-rc.1         |
| **Estado**               | Versión candidata    |
| **Responsable**          | Equipo de Desarrollo |
| **Última actualización** | 23/11/2026           |

---

## Control de versiones

| Versión | Fecha      | Descripción                              | Responsable          |
| ------- | ---------- | ---------------------------------------- | -------------------- |
| v0.1.0  | 29/07/2026 | Creación inicial del documento.          | Equipo de Desarrollo |
| v0.4.0  | 05/09/2026 | Actualización de las reglas funcionales. | Equipo de Desarrollo |
| v1.0.0-rc.1 | 23/11/2026 | Alineación con la implementación real tras la auditoría técnica. | Equipo de Desarrollo |

---

# 1. Introducción

Este documento define las reglas de negocio que determinan el comportamiento del sistema Bodega 95.

Las reglas deberán cumplirse independientemente de la interfaz utilizada por el usuario.

---

# 2. Productos

## RN-01. Categorías

Los productos pertenecen a una categoría.

## RN-01A. Nombre único

No puede haber dos productos con el mismo nombre (decisión del 24/11/2026). La comparación no distingue mayúsculas ni espacios sobrantes ("Manta Wayuu" = "manta  wayuu"). Si ya existe un producto **desactivado** con ese nombre, se reactiva en lugar de crear otro.

Las categorías utilizadas actualmente contemplan principalmente:

* Manta.
* Tela.

---

## RN-02. Unidad de producto

La unidad utilizada depende del tipo de producto.

| Producto  | Unidad              |
| --------- | ------------------- |
| **Manta** | Unidad entera (`#`) |
| **Tela**  | Metro               |

El backend rechaza una manta registrada en metros o una tela registrada en `#`, aunque la petición no venga del formulario.

Si un producto ya tiene existencias o movimientos de inventario, **no se puede cambiar su unidad** (ni pasarlo de Manta a Tela o al revés), porque cambiaría el significado de todas sus cantidades históricas. En ese caso se crea un producto nuevo y se desactiva el anterior.

---

## RN-03. Cantidad de mantas

Las mantas se manejan mediante cantidades enteras.

No se deberán registrar fracciones de manta en operaciones que requieran unidades completas.

---

## RN-04. Cantidad de tela

Las telas se manejan mediante metros.

La cantidad podrá contener valores decimales.

---

# 3. Precios

## RN-05. Precio base

Cada producto tendrá un precio base asociado.

En Bodega 95 el **precio de compra es el costo** del producto y puede ser distinto del precio de venta. Lo actualiza cada compra con su costo por unidad (RN de compras por paquete). Al crear un producto queda vacío hasta la primera compra, y editar el producto no lo cambia.

---

## RN-06. Precio especial en una venta

El precio de un producto podrá modificarse manualmente para una venta específica.

El precio especial:

* Solo afectará esa venta.
* Podrá aplicarse incluso a una unidad.
* No dependerá exclusivamente de la cantidad.
* No modificará permanentemente el precio base del producto.

---

## RN-07. Descuento

Cuando se establezca un precio especial inferior al precio original, el sistema podrá calcular el descuento correspondiente tomando como referencia el precio base.

---

# 4. Inventario

## RN-08. Stock actual

El stock actual representa la cantidad realmente disponible de un producto.

El stock actual pertenece al registro de inventario.

---

## RN-09. Stock mínimo

El stock mínimo representa un umbral de referencia para identificar necesidades de reposición.

El stock mínimo no representa la cantidad actualmente disponible.

---

## RN-10. Inventario no negativo

El sistema no permitirá que una operación produzca un stock inferior a cero.

---

## RN-11. Movimientos

Toda operación que modifique el stock deberá generar el movimiento de inventario correspondiente.

---

## RN-12. Ajustes por conteo físico

**Administradores y vendedores** pueden ajustar el inventario por conteo físico: se escribe la cantidad real que hay en el local y el sistema registra la diferencia como entrada o salida. **El motivo es obligatorio** (por ejemplo, "conteo del lunes" o "manta dañada").

El objetivo es que el administrador conozca el estado real del local sin tener que estar presente contando. Por eso cada ajuste queda registrado como movimiento de inventario con **quién lo hizo, cuándo, la diferencia y el motivo**, visible en el historial de Inventario.

Los movimientos manuales "en bruto" (`/api/inventory-movements`) siguen siendo solo del administrador.

---

# 5. Compras

## RN-13. Entrada por compra

Una compra registrada correctamente deberá aumentar el inventario del producto correspondiente.

---

# 6. Ventas

## RN-14. Salida por venta

Una venta registrada correctamente deberá disminuir el inventario de los productos vendidos.

---

## RN-15. Cantidad vendida

La cantidad vendida deberá respetar la unidad asociada al producto.

Las telas podrán venderse en cantidades decimales.

Las mantas deberán venderse en unidades enteras.

---

## RN-16. Precio histórico

El precio aplicado durante una venta deberá conservarse en el detalle de la venta.

Los cambios posteriores al precio base del producto no deberán modificar el valor histórico de una venta ya registrada.

---

# 7. Producción

## RN-17. Consumo de tela

La producción consume tela del inventario.

---

## RN-18. Generación de mantas

La producción genera mantas y aumenta su inventario.

---

## RN-19. Cantidad de producción

La cantidad producida de mantas deberá ser un número entero.

---

## RN-20. Cantidad de tela

La cantidad de tela consumida podrá utilizar valores decimales.

---

## RN-21. Operación transaccional

La disminución de tela y el aumento de mantas correspondientes a una producción deberán ejecutarse como una única operación transaccional.

Si la operación falla, no deberá quedar solamente una de las dos modificaciones aplicada.

---

# 8. Usuarios

## RN-22. Roles

El sistema contempla inicialmente:

* Administrador.
* Vendedor.

---

## RN-23. Administrador

El administrador podrá ejecutar las operaciones correspondientes a sus permisos, incluyendo las operaciones administrativas sobre inventario.

---

## RN-24. Vendedor

El vendedor podrá ejecutar las operaciones comerciales que tenga autorizadas.

Puede ajustar el inventario por conteo físico (RN-12). No tiene permisos para administrar datos maestros, registrar movimientos manuales de inventario, consultar montos de ventas y compras ni administrar usuarios.

---

## RN-23A. Protección del inicio de sesión

* Las contraseñas se guardan cifradas (BCrypt) y nunca aparecen en las respuestas.
* Ante usuario o contraseña incorrectos el mensaje es siempre el mismo, para no revelar qué usuarios existen.
* Tras 5 intentos fallidos desde la misma conexión, ese usuario o teléfono queda bloqueado 15 minutos en esa conexión. Si un administrador le restablece la contraseña, puede entrar de inmediato.
* El registro público admite un número limitado de cuentas nuevas por hora; un administrador puede crear usuarios sin límite.
* Desactivar a un usuario corta su acceso de inmediato, aunque tenga una sesión abierta.
* El registro público crea vendedores **pendientes de aprobación**; no pueden entrar hasta que un administrador los active.

---

## RN-24A. Matriz de permisos (implementada)

Los permisos se aplican en el backend (`SecurityConfig`). El frontend solo oculta las opciones que el rol no puede usar.

| Operación                                             | Administrador | Vendedor |
| ----------------------------------------------------- | :-----------: | :------: |
| Registrar ventas                                      |      Sí       |    Sí    |
| Consultar el historial y los montos de ventas         |      Sí       |    No    |
| Registrar y consultar compras                         |      Sí       |    No    |
| Consultar productos, categorías y unidades            |      Sí       |    Sí    |
| Crear, editar o desactivar productos                  |      Sí       |    No    |
| Crear, editar o desactivar categorías y unidades      |      Sí       |    No    |
| Consultar inventario y su historial                   |      Sí       |    Sí    |
| Ajustar inventario por conteo físico                  |      Sí       |    Sí    |
| Movimientos manuales de inventario                    |      Sí       |    No    |
| Producción (no muestra montos de dinero)              |      Sí       |    Sí    |
| Mantas personalizadas y sus pagos                     |      Sí       |    Sí    |
| Administrar usuarios                                  |      Sí       |    No    |
| Perfil propio (foto y contraseña)                     |      Sí       |    Sí    |

Producción y Personalizadas están abiertas a ambos roles por decisión del negocio. Si eso cambia, basta con agregar la regla correspondiente en `SecurityConfig`.

Estas reglas están cubiertas por la prueba automática `RolePermissionsTest`.

---

# 9. Auditoría

## RN-25. Trazabilidad de inventario

Los movimientos de inventario deberán conservar la información necesaria para identificar:

* Producto.
* Tipo de movimiento.
* Origen de la operación.
* Cantidad.
* Observaciones cuando correspondan.
* Fecha de la operación.

---

## RN-25A. Consulta del historial

El historial de movimientos se puede filtrar por producto, tipo (entrada o salida), origen (venta, compra, producción, personalizada o ajuste), usuario y rango de fechas.

---

## RN-26. Movimientos no eliminables

Los movimientos de inventario representan trazabilidad histórica y no deberán eliminarse como mecanismo para corregir una operación.

Las correcciones deberán realizarse mediante los mecanismos de ajuste correspondientes.

---

# 10. Pedidos y pagos

## RN-26A. Estados de una manta personalizada

Solo hay dos estados, calculados a partir de los pagos: **pendiente** (tiene saldo) y **pagada** (saldo en cero). No existe el estado "cancelada" (decisión del 24/11/2026). Una personalizada registrada no se modifica ni se elimina, y una pagada no acepta más pagos.

## RN-26B. Sin operaciones duplicadas

Ninguna operación (venta, compra, producción, personalizada o pago) se registra dos veces por un reintento, aunque la misma solicitud llegue varias veces a la vez (por ejemplo, desde dos pestañas).

---

# 11. Sincronización

## RN-27. Estado actual

Hay una sola base de datos central; todos los usuarios trabajan sobre ella.

**Ventas sin conexión (implementado):** si un dispositivo pierde la conexión con el servidor, puede seguir registrando **ventas**. Se guardan en el dispositivo y se envían solas al volver la conexión, aplicando estas reglas:

* Cada venta lleva un identificador único: si llega dos veces, se registra una sola vez.
* Al recibirla, el servidor vuelve a validar existencias y precios **actuales**. Si otra persona vendió esas existencias mientras tanto, la venta se **rechaza** (nunca se deja el inventario negativo, RN-10) y queda en el dispositivo marcada para que una persona decida: reintentarla después de un ajuste o descartarla.
* Se conserva la hora real de la venta (`offline_created_at`), que es la que cuenta en el resumen del día.
* Solo se envían las ventas del usuario con sesión, para que queden a su nombre.

Compras, producción, ajustes de inventario y personalizadas requieren conexión.

---

## RN-28. Evolución futura

Otras operaciones sin conexión podrán agregarse con el mismo mecanismo (identificador único + validación al recibir) si el negocio lo necesita.

---

# 12. Principios generales

## RN-29. Consistencia

Toda operación deberá mantener consistencia entre los datos registrados y el estado real del negocio.

---

## RN-30. Integridad

No deberán permitirse operaciones que produzcan información inválida o inconsistencias entre entidades relacionadas.

---

## RN-31. Backend como responsable de las reglas

Las reglas de negocio deberán validarse en el backend.

Las validaciones del frontend sirven como apoyo a la experiencia de usuario, pero no sustituyen las validaciones del servidor.

---

# 13. Observaciones

Las reglas descritas en este documento constituyen la referencia funcional para el desarrollo del backend, frontend y base de datos.

Cuando una regla cambie, deberá actualizarse la documentación correspondiente antes o junto con la implementación.
