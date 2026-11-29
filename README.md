# Bodega 95

> Sistema de ventas, inventario, compras y caja de **Bodega 95**, un punto de venta de comidas y bebidas en Barranquilla (tinto, café con leche, combos de desayuno, empanadas, deditos de queso, buñuelos, pastelitos, gaseosas, jugos, agua y cerveza).

<p align="center">
  <a href="docs/14-manual-de-usuario.md"><b>📘 Manual de usuario</b></a>
  &nbsp;·&nbsp;
  <a href="CHANGELOG.md">Novedades</a>
  &nbsp;·&nbsp;
  <a href="#-inicio-rápido-local">Instalar en local</a>
</p>

> **Versión:** `v1.0.0-rc.1` · **Estado:** ✅ listo para el día de prueba (1 de diciembre de 2026) · 🔧 se usa en local; el kit de producción está listo.

---

## 📖 Descripción

Bodega 95 reemplaza los registros a mano del local por una app web sencilla que funciona en el computador y en el celular, incluso sin internet para vender.

- **No se cocina ni se produce nada:** todo se compra listo y se revende **por unidad**.
- **Pagos:** efectivo, Nequi o mixto (parte en efectivo y parte por Nequi).
- **Domicilios:** un empleado lleva los pedidos en bicicleta a las bodegas; se cobran **$1.000** por domicilio.
- **Horario:** lunes a jueves de 7 a. m. a 7 p. m.; viernes y sábado de 7 a. m. a 8 p. m.
- **Usuarios:** los 4 socios son administradores y el empleado es vendedor.

---

## ✅ Qué hace

| Módulo | Qué hace |
| --- | --- |
| **Vender** | Carrito con búsqueda, categorías y lector de códigos. Precio especial (útil para combos). Antes de confirmar: **Efectivo / Nequi / Mixto** y **Mesa / Para llevar / Domicilio** (con el número de la bodega). |
| **Ventas sin conexión** | Si se va el internet, se sigue vendiendo: las ventas se guardan en el celular y se envían solas, una sola vez, con su medio de pago y tipo. |
| **Ventas** (socios) | Reporte por periodo: Última hora, Hoy, 7 días, 30 días, 3 meses o fechas. Desglose por efectivo, Nequi y domicilios, ventas por hora (hora pico) y **Descargar en Excel**: un `.xlsx` con las gráficas de barras ya hechas (lo más vendido, por hora, por día y por medio de pago). |
| **Caja** | Gastos pagados con la plata de la caja y **cierre diario**: la base sale sola del cierre anterior, se cuenta el efectivo, se compara con lo esperado (verde, amarillo o rojo) y se anota cuánto se deja para mañana. También compara lo recibido por Nequi. Por ahora solo los socios cierran; el empleado solo anota gastos. |
| **Inventario** | Existencias, alertas de stock bajo, ajustes por conteo con motivo fijo (Dañado, Vencido, Consumo de socios o empleado, Error de conteo, Otro) e historial de movimientos. Aviso **Vencen pronto** con los lotes que vencen en 3 días. **Contar con escáner:** cada código escaneado suma 1 y al final se ajustan solo los productos contados que no cuadran. |
| **Compras** (socios) | Proveedor, socio que pagó, medio de pago, compra **por paquete** (calcula el costo por unidad) y fecha de vencimiento por lote. Actualiza el costo del producto. |
| **Productos** (socios) | Categorías Comida, Bebidas, Café, Cerveza, Insumos y desechables y Almuerzos (en ese orden; Insumos no sale en Vender porque no se vende); unidades und, kg, L, paq y oz; el café, un producto por tamaño («Tinto 3 oz»); código de barras; activar y desactivar. |
| **Usuarios** (socios) | Registro del vendedor con aprobación, roles, restablecer contraseña, perfil con foto. |
| **App instalable** | Se instala en el celular como una app, con el nombre y los colores de Bodega 95. |
| **Copias de seguridad** | Copias automáticas y prueba de restauración (`docs/09-copias-de-seguridad.md`). |

### Reglas que cumple siempre el servidor

- Los precios, totales, el valor del domicilio y el cierre de caja se calculan en el servidor: lo que envía el celular no puede cambiarlos.
- El inventario nunca queda negativo y dos ventas simultáneas no venden la misma unidad.
- Ventas, compras y cierres de caja no se editan ni se borran (trazabilidad).
- Ninguna operación se registra dos veces por un reintento tras un corte de conexión.
- Un solo cierre de caja por día.
- Permisos por rol en el servidor (ver **Roles**). Bloqueo temporal tras 5 intentos fallidos de inicio de sesión.

---

## 👥 Roles

| | Socio (administrador) | Empleado (vendedor) |
| --- | :---: | :---: |
| Vender (también sin conexión) | ✔ | ✔ |
| Ver inventario, ajustar por conteo con motivo, ver lo que vence | ✔ | ✔ |
| Consultar productos y precios | ✔ | ✔ |
| Anotar gastos de caja de hoy | ✔ | ✔ |
| Cierre de caja, días anteriores e historial de cierres | ✔ | |
| Reporte de ventas y Excel | ✔ | |
| Compras | ✔ | |
| Crear y editar productos, categorías y unidades | ✔ | |
| Usuarios | ✔ | |

Los permisos se aplican en el backend (`SecurityConfig`); el menú solo esconde lo que no corresponde.

---

## ⚡ Inicio rápido (local)

Requisitos: Java 21, Node.js 20+ y PostgreSQL 16+.

```bash
createdb -U postgres bodega95_db
```

1. Copia `backend/src/main/resources/application-dev.example.yml` como `application-dev.yml` y pon la contraseña de PostgreSQL.
2. Copia `backend/.env.example` como `backend/.env` y complétalo (clave JWT y el primer administrador).
3. Copia `frontend/.env.example` como `frontend/.env`.

```bash
cd backend && ./mvnw spring-boot:run
```

```bash
cd frontend && npm ci && npm run dev
```

En Windows el backend se arranca con `mvnw.cmd spring-boot:run`. Al arrancar por primera vez se crean las categorías, las unidades y el primer administrador. Guía completa: `docs/06-despliegue.md`, sección 14.

**Configuración del negocio** (en `application.yml` o variables de entorno):

| Valor | Variable | Por defecto |
| --- | --- | --- |
| Valor del domicilio | `DELIVERY_FEE` | `1000` |

---

## 🛠️ Tecnologías

- **Frontend:** React, Vite, React Router, CSS. App instalable (PWA) con ventas sin conexión.
- **Backend:** Java 21, Spring Boot, Spring Security con JWT, Spring Data JPA, Hibernate, MapStruct, Lombok, Bean Validation.
- **Base de datos:** PostgreSQL con migraciones Flyway.
- **Despliegue:** Docker Compose y Caddy (HTTPS automático) en `deploy/`.

---

## 📁 Estructura del proyecto

```text
Bodega95/
├── backend/                         Spring Boot (Java 21)
│   ├── src/main/java/com/bodega95/backend/
│   │   ├── common/  config/  security/  user/
│   │   ├── product/  productcategory/  unit/
│   │   ├── inventory/  inventorymovement/  movementtype/  sourcetype/
│   │   ├── sale/                    Ventas: pago, tipo de venta y domicilio
│   │   ├── cashclosing/             Caja: gastos y cierre diario
│   │   ├── purchase/                Compras, paquetes y vencimientos
│   │   └── production/  order/      Sin uso por ahora (order: fase 2, almuerzos)
│   ├── src/main/resources/
│   │   ├── db/migration/            Migraciones Flyway (V1 … V27)
│   │   └── application*.yml
│   └── src/test/                    Pruebas automáticas
├── frontend/                        React + Vite
│   ├── public/                      Íconos, manifiesto de la app, página sin conexión
│   └── src/  (pages, components, services, styles, utils, tutorials)
├── deploy/                          Kit de producción (Docker Compose, Caddy, scripts)
│   └── reportes/                    Usuario de solo lectura para tableros
├── scripts/                         Copias de seguridad y prueba de carga
├── database/exports/                Esquema de referencia
├── docs/                            Documentación (ver abajo)
└── CHANGELOG.md
```

---

## 📄 Documentación

- **Manual de usuario** para socios y empleado: [`docs/14-manual-de-usuario.md`](docs/14-manual-de-usuario.md).
- **Tableros de ventas** (Excel con gráficas y tablero conectado con Looker Studio): [`docs/16-tableros.md`](docs/16-tableros.md).
- Historial de cambios: [`CHANGELOG.md`](CHANGELOG.md).
- Instalación y producción: `docs/06-despliegue.md` y `docs/13-produccion.md`.
- Copias de seguridad: `docs/09-copias-de-seguridad.md`.
- Rendimiento, monitoreo e incidentes: `docs/12-rendimiento-y-monitoreo.md`.
- API (Swagger en desarrollo: `/swagger-ui`): `docs/05-api.md`.

Los documentos de requisitos, reglas, arquitectura, modelo de datos, certificación y aceptación (`docs/00` a `docs/04`, `docs/07`, `docs/08`, `docs/10`, `docs/11` y `docs/15`) vienen del proyecto base y todavía no incluyen los cambios de Bodega 95 (pago, domicilio, caja, compras por paquete). Lo que cambió está en `CHANGELOG.md`.

---

## 🧪 Pruebas

**Backend** — `./mvnw test`, contra una base de pruebas separada (`createdb -U postgres bodega95_test`). 161 pruebas; el build falla si la cobertura baja del 85 % de líneas. Además de las del proyecto base, cubren lo propio de Bodega 95:

| Prueba | Qué comprueba |
| --- | --- |
| `SalePaymentAndDeliveryHttpTest` | Efectivo, Nequi y mixto; domicilio sin bodega no se guarda; domicilio suma $1.000 y el cliente no puede cambiar el valor; venta sin conexión reenviada no se duplica y conserva pago y tipo. |
| `CashClosingFlowTest` | Cierre con gastos y pagos mixtos, un cierre por día, reenvío sin duplicar, base tomada del cierre anterior, lo que se deja y lo que se retira, permisos del empleado. |
| `PurchaseDetailsTest` | 2 paquetes de $6.200 con 50 unidades = $124 la unidad e inventario +100; proveedor y quién pagó; aviso de vencimiento con las unidades que quedan del lote. |
| `UnitUtilsTest`, `InitialCatalogTest` | Unidades enteras y decimales; categorías y unidades iniciales. |
| `RolePermissionsTest` y otras | Permisos por rol, validaciones, ventas simultáneas, inicio de sesión y registro de operaciones. |

**Frontend:** `npm run lint` y `npm run build`.

**Punta a punta** (`frontend/e2e/`): los ensayos con navegador real vienen del proyecto base y **todavía usan productos de prueba antiguos**; hay que adaptarlos a Bodega 95 antes de confiar en ellos.

**Integración continua:** `.github/workflows/ci.yml` ejecuta las pruebas en cada push (pestaña **Actions**), con escaneo de vulnerabilidades, Dependabot y CodeQL. Para reportar un problema de seguridad: `SECURITY.md`.

---

## 📌 Pendiente

- Cargar los productos reales desde la app (Productos → Crear producto), con su stock mínimo.
- Decidir si el empleado vuelve a hacer el cierre de caja, y si sería «a ciegas» (sin ver el efectivo esperado).
- Adaptar los ensayos punta a punta (`frontend/e2e/`) y los documentos técnicos de `docs/`.
- **Después:** gastos y cruce de cuentas entre socios; pedidos de almuerzo (fase 2).
- Tablero que se actualiza solo (Looker Studio o Excel conectado): las vistas de reporte y el usuario de solo lectura ya están listos; falta tener el sistema en la nube (`docs/16-tableros.md`).
- Elegir servidor y dominio para producción (`docs/13-produccion.md`).

---

## 📜 Licencia

Uso privado: **todos los derechos reservados**. El código se puede ver, pero no copiar, modificar, distribuir ni usar sin permiso por escrito. Ver [`LICENSE`](LICENSE).
