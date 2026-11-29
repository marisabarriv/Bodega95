# Pruebas de punta a punta (E2E) de Bodega 95

Abren la app en un navegador real (Chromium, con Playwright) contra un backend y una base de datos **de prueba**.

## `offline-sync.e2e.cjs`: ventas sin conexión y robustez

1. Domicilio pagado **Mixto** sin conexión, app reabierta sin conexión y sincronización: llega una sola vez, con su hora real, medio de pago, tipo de venta, bodega y los $1.000 de domicilio que fija el servidor.
2. Se corta la conexión **después** de que el servidor guardó la venta: al reintentar no se duplica.
3. Conflicto: otro punto de venta vende la última unidad. La venta se rechaza sin dejar el inventario negativo, y "Reintentar" la registra después de un ajuste.
4. Dispositivo compartido: aviso al cerrar sesión con ventas pendientes, otro vendedor no envía ventas ajenas y la venta (Nequi, Para llevar) queda a nombre de quien la hizo.
5. Compra: se corta la conexión justo al guardar y se pulsa otra vez → una sola compra y el inventario sube una sola vez.
6. Ajuste con motivo de la lista (Dañado, Vencido, Consumo de socios o empleado, Error de conteo, Otro; con «Otro» se pide el detalle) y filtros del historial (origen y usuario).
7. Dos pestañas abiertas sincronizan a la vez la misma venta: se registra una sola vez.
8. La sesión vence mientras no hay conexión: se sigue vendiendo, y al volver la conexión pide iniciar sesión y envía la venta a nombre de quien la hizo.
9. Sin espacio en el dispositivo: la venta no se da por guardada, se avisa y el carrito se conserva para reintentar.
10. Recorrido por las páginas con cada rol: Vender, Caja, Inventario, Productos y Mi perfil (vendedor y socio) y además Ventas, Compras y Usuarios (socio; el vendedor ve "Sección restringida"). Sin errores de JavaScript, marca «Bodega 95», menú según el rol sin Producción ni Personalizadas (`/production` y `/custom-orders` llevan a Vender) y el cierre de caja solo para el socio.
11. Actualización automática del inventario y ausencia de violaciones de la política de seguridad (CSP).
12. El servidor falla al guardar una venta (por ejemplo, la base de datos se cae): la venta queda en el dispositivo y se envía sola, una vez, cuando el servidor se recupera.
13. Aviso al salir con datos sin guardar: carrito con productos o formulario a medio llenar; se puede quedar o salir.

## `acceptance.e2e.cjs`: ensayo de aceptación por la interfaz

El vendedor usa tamaño de celular y el socio (ADMIN) computador. Escenarios de la especificación:

| # | Escenario |
| - | --------- |
| 01 | Cada rol ve su menú, sin Producción ni Personalizadas; en Caja el vendedor solo anota gastos (no ve el cierre y la API le responde 403) |
| 02 | 2 empanadas + 1 tinto en mesa y efectivo → total $6.500 y el inventario baja |
| 03 | Domicilio sin bodega no se guarda (ni por la pantalla ni por la API) |
| 04 | Domicilio a la bodega 37 por Nequi → productos + $1.000, Nequi y Domicilio |
| 05 | Sin internet: vender y reconectar → se envía sola, una vez, con medio de pago y tipo |
| 06 | «Última hora» solo muestra los últimos 60 minutos |
| 07 | El desglose de hoy cuadra con las ventas y con la caja; «Descargar en Excel» baja un .xlsx |
| 08 | Cierre de caja (socio) con base $200.000 → efectivo esperado y diferencia correctos; no deja un segundo cierre el mismo día |
| 09 | Compra de 2 paquetes de salseras a $6.200 con 50 unidades → costo $124, inventario +100 y aviso «Vencen pronto» |
| 10 | Ajuste «Vencido» baja el inventario y queda con su motivo |

Además: 11 crear productos y validar unidades (Unidad por defecto, sin metros; categorías en el orden de Vender), 12 crear vendedor, 13 pago mixto, 14 editar y desactivar, 15 última unidad vendida mientras tanto, 16 foto de perfil, 17 precio especial y 99 sin errores de JavaScript ni de CSP en todo el recorrido. Termina con `RESUMEN: n/n escenarios correctos` y `RESULTADO: TODO CORRECTO`.

Variables propias: `ACCEPT_SHOTS` (carpeta para una captura por escenario y `resultado.json`), `ACCEPT_RUN` (sufijo de los nombres; vacío = nombres naturales: «Empanada», «Tinto 3 oz»…) y `ACCEPT_MANUAL=1` (con `ACCEPT_SHOTS`, deja también las capturas del manual: `m01-iniciar-sesion`, `m02-menu-vendedor`, `m03-vender-categorias`, `m04-carrito`, `m05-confirmar-venta`, `m06-domicilio-nequi`, `m07-caja-vendedor`, `m08-mi-perfil`, `m09-inventario-vencen-pronto`, `m10-ventas-desglose`, `m11-caja-cierre`, `m12-compras`, `m13-productos`, `m14-usuarios`).

> **Una base nueva en cada corrida.** El escenario 08 cierra la caja de **hoy** y solo se permite un cierre por día (además, después del cierre ya no se anotan gastos ese día). Si repites el ensayo el mismo día sobre la misma base, el 08 falla con el aviso «la caja de HOY ya estaba cerrada». En la CI cada corrida usa una base temporal vacía. `offline-sync.e2e.cjs` no cierra la caja: se puede correr antes del ensayo sobre la misma base (así lo hace la CI).

Se ejecutan solas en GitHub Actions (`.github/workflows/ci.yml`) en cada push.

## Ejecutarlas en tu PC

> **Nunca contra tu base de trabajo.** Las pruebas crean productos, vendedores, ventas, compras y un cierre de caja. Usa una base vacía y nueva en cada corrida.

1. Crea una base vacía (cambia el número en cada corrida):

   ```bash
   createdb -U postgres bodega95_e2e_1
   ```

2. Arranca el backend contra esa base (perfil `prod`, todo por variables de entorno). En PowerShell, desde `backend`:

   ```powershell
   ./mvnw.cmd -DskipTests package
   $env:SPRING_PROFILES_ACTIVE="prod"; $env:DB_URL="jdbc:postgresql://localhost:5432/bodega95_e2e_1"
   $env:DB_USERNAME="postgres"; $env:DB_PASSWORD="TU_CONTRASEÑA"
   $env:JWT_SECRET="clave-solo-para-pruebas-e2e-de-al-menos-32-caracteres"; $env:JWT_EXPIRATION="3600000"
   $env:INITIAL_ADMIN_USERNAME="admine2e"; $env:INITIAL_ADMIN_PHONE="3001112233"; $env:INITIAL_ADMIN_PASSWORD="Prueba123"
   java -jar target/backend-1.0.0-rc.1.jar
   ```

   Si el puerto 8080 está ocupado, agrega `$env:SERVER_PORT="8081"` y usa ese puerto en `VITE_API_URL` y `E2E_API` (pasos 3 y 4); para servir la app en otro puerto: `npm run preview -- --port 4174` y `E2E_APP=http://localhost:4174`. Si `package` falla en la comprobación de cobertura por un informe viejo de JaCoCo, agrega `-Djacoco.skip=true`.

3. En otra terminal, desde `frontend`, compila y sirve la app (las pruebas necesitan la versión compilada, con la política CSP que permite hablar con ese backend):

   ```powershell
   $env:VITE_API_URL="http://localhost:8080"; npm run build; npm run preview
   ```

4. En otra terminal, desde `frontend`, instala Playwright (solo la primera vez) y ejecuta:

   ```bash
   npm install --no-save playwright
   ```
   ```bash
   npx playwright install chromium
   ```
   ```bash
   node e2e/offline-sync.e2e.cjs
   ```
   ```bash
   node e2e/acceptance.e2e.cjs
   ```

   Si Playwright ya está instalado en otra carpeta, basta con `NODE_PATH=<esa carpeta>/node_modules`.

Cada una termina con `RESULTADO: TODO CORRECTO`, o indica qué comprobación falló.

Variables comunes: `E2E_APP` (por defecto `http://localhost:4173`), `E2E_API` (`http://localhost:8080`), `E2E_ADMIN_USER`, `E2E_ADMIN_PASSWORD`, `E2E_SCREENSHOTS` (capturas de `offline-sync`) y `E2E_INSECURE_TLS`.

Contra el kit de producción (`deploy/`, ver `docs/13-produccion.md`) con certificado local:

```bash
(cd ../deploy && docker compose cp web:/data/caddy/pki/authorities/local/root.crt ./caddy-root.crt)
NODE_EXTRA_CA_CERTS=../deploy/caddy-root.crt E2E_APP=https://localhost E2E_API=https://localhost E2E_INSECURE_TLS=1 node e2e/offline-sync.e2e.cjs
NODE_EXTRA_CA_CERTS=../deploy/caddy-root.crt E2E_APP=https://localhost E2E_API=https://localhost E2E_INSECURE_TLS=1 node e2e/acceptance.e2e.cjs
```
