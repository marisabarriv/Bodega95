# Documento de Visión

| Campo                    | Valor                |
| ------------------------ | -------------------- |
| **Proyecto**             | Bodega 95      |
| **Documento**            | Visión del Proyecto  |
| **Código**               | DOC-00               |
| **Versión**              | v1.0.0-rc.1         |
| **Estado**               | Versión candidata    |
| **Responsable**          | Equipo de Desarrollo |
| **Última actualización** | 23/11/2026           |

---

## Control de versiones

| Versión | Fecha      | Descripción                              | Responsable          |
| ------- | ---------- | ---------------------------------------- | -------------------- |
| v0.1.0  | 29/07/2026 | Creación inicial del documento.          | Equipo de Desarrollo |
| v0.4.0  | 05/09/2026 | Actualización de la visión del proyecto. | Equipo de Desarrollo |
| v1.0.0-rc.1 | 23/11/2026 | Alineación con la implementación real tras la auditoría técnica. | Equipo de Desarrollo |

---

# 1. Introducción

Bodega 95 es un sistema de gestión desarrollado para apoyar las operaciones administrativas y operativas del negocio mediante la digitalización de sus procesos.

El sistema busca centralizar la información relacionada con productos, inventario, ventas, producción, usuarios y demás procesos que formen parte de la operación del negocio.

Desde su diseño, el proyecto prioriza la facilidad de uso, la claridad de la información y la posibilidad de utilizar el sistema desde diferentes dispositivos.

La aplicación será una **aplicación web responsive**, por lo que la misma interfaz deberá adaptarse a:

* Computadores de escritorio.
* Computadores portátiles.
* Tablets.
* Teléfonos celulares.

No se contempla una aplicación móvil nativa independiente como parte de la arquitectura actual.

---

# 2. Problema

El negocio requiere una herramienta que permita centralizar y controlar la información de sus operaciones.

Entre las principales necesidades se encuentran:

* Mantener control sobre las existencias reales.
* Registrar entradas y salidas de inventario.
* Controlar el consumo de tela durante la producción.
* Registrar las ventas realizadas.
* Mantener un historial organizado de las operaciones.
* Reducir errores derivados de registros manuales.
* Facilitar el acceso a la información desde diferentes dispositivos.

---

# 3. Solución propuesta

Bodega 95 centralizará la información del negocio mediante una aplicación web conectada a un backend y una base de datos PostgreSQL.

El sistema permitirá administrar productos y sus categorías, controlar inventarios mediante movimientos, registrar ventas, gestionar producción y proporcionar las funcionalidades administrativas necesarias para la operación.

La arquitectura contempla:

Computador ──┐
             │
Laptop ──────┤
             │
Tablet ──────┤──► Aplicación Web Responsive
             │          │
Celular ─────┘          ▼
                     REST API
                         │
                         ▼
                    Spring Boot
                         │
                         ▼
                     PostgreSQL

Desde la versión `v1.0.0-rc.1` se pueden registrar ventas sin conexión, que se envían solas al servidor cuando vuelve la conexión. El resto de operaciones requiere conexión.

---

# 4. Objetivos

## 4.1 Objetivo general

Desarrollar un sistema de gestión que permita administrar de manera organizada y confiable las operaciones de Bodega 95.

## 4.2 Objetivos específicos

* Mantener información actualizada de los productos.
* Controlar el inventario real.
* Registrar movimientos de inventario.
* Facilitar el registro de ventas.
* Permitir precios especiales personalizados dentro de una venta.
* Controlar el proceso de producción.
* Reducir errores en el registro de información.
* Facilitar la consulta de información.
* Proporcionar una interfaz usable desde computador y dispositivos móviles.
* Mantener una arquitectura que permita futuras ampliaciones.

---

# 5. Alcance

El sistema implementa (versión `v1.0.0-rc.1`) funcionalidades relacionadas con:

* Autenticación de usuarios.
* Gestión de usuarios y roles.
* Gestión de productos.
* Gestión de categorías de productos.
* Gestión de unidades.
* Gestión de inventario.
* Movimientos de inventario.
* Compras.
* Ventas.
* Producción.
* Mantas personalizadas (pedidos por encargo).
* Pagos y saldos de las personalizadas.
* Copias de seguridad con prueba de restauración.

El frontend y el backend están integrados en todos los módulos.

Las funcionalidades de funcionamiento sin conexión para otras operaciones además de las ventas, facturación electrónica, integraciones externas y otras ampliaciones podrán incorporarse posteriormente.

---

# 6. Usuarios del sistema

Inicialmente se contemplan dos perfiles principales.

## Administrador

Tendrá permisos administrativos sobre las funcionalidades autorizadas del sistema.

Entre sus responsabilidades se encuentran:

* Administrar usuarios.
* Administrar productos y datos maestros.
* Gestionar inventario.
* Revisar los ajustes de inventario que hacen los vendedores.
* Consultar información administrativa.
* Gestionar las funcionalidades correspondientes a su rol.

## Vendedor

Tendrá acceso principalmente a las operaciones comerciales y de venta.

Entre sus responsabilidades se encuentran:

* Registrar ventas.
* Consultar productos disponibles.
* Aplicar precios especiales dentro de una venta cuando corresponda.
* Consultar información necesaria para realizar sus operaciones.
* Registrar producción y mantas personalizadas.
* Ajustar el inventario por conteo físico en el local.

Los permisos son controlados por el backend; la matriz completa está en `02-reglas-negocio.md` (RN-24A).

---

# 7. Principios del proyecto

Durante el desarrollo se adoptan los siguientes principios:

* La tecnología debe adaptarse al negocio.
* La interfaz debe ser sencilla e intuitiva.
* La información debe ser consistente y confiable.
* Las operaciones que afecten inventario deben quedar registradas.
* Los cambios deben realizarse de manera controlada.
* Se evitarán refactorizaciones innecesarias cuando la arquitectura existente funcione correctamente.
* El sistema debe poder evolucionar sin alterar innecesariamente sus componentes existentes.
* La documentación debe mantenerse alineada con la implementación real.
* La aplicación debe ser usable desde computadores y dispositivos móviles.

---

# 8. Visión a futuro

Una vez consolidada la versión inicial del sistema, podrán evaluarse funcionalidades como:

* Sincronización con la nube.
* Funcionamiento sin conexión para compras, producción y personalizadas.
* Acceso desde múltiples equipos mediante infraestructura centralizada.
* Reportes avanzados.
* Estadísticas de ventas.
* Dashboard administrativo.
* Facturación electrónica.
* Integraciones con servicios externos.
* Nuevas funcionalidades según las necesidades del negocio.

Estas funcionalidades no deben considerarse implementadas hasta que hayan sido desarrolladas y verificadas.

---

# 9. Criterios de éxito

El proyecto se considerará exitoso cuando:

* El inventario represente correctamente las existencias reales.
* Las operaciones que afecten inventario generen los movimientos correspondientes.
* Las ventas puedan registrarse correctamente.
* Los precios especiales puedan aplicarse únicamente a la venta correspondiente.
* La producción actualice correctamente las existencias involucradas.
* Los usuarios puedan utilizar el sistema con facilidad.
* La aplicación pueda utilizarse correctamente desde computadores y dispositivos móviles.
* La información permanezca consistente entre frontend, backend y base de datos.

---

# 10. Observaciones

Este documento constituye la visión general del proyecto Bodega 95 y sirve como referencia para los demás documentos técnicos y funcionales.

La documentación deberá actualizarse cuando exista un cambio relevante en la arquitectura, reglas de negocio o funcionalidades implementadas.