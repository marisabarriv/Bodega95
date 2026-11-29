# Tableros de ventas — Bodega 95

Hay dos formas de ver las ventas en gráficas:

| | **Excel desde la app** | **Tablero conectado** |
| --- | --- | --- |
| Dónde | *Ventas* → **Descargar en Excel** | Looker Studio (en el navegador) o Excel conectado a la base |
| Datos | Los del periodo que se está viendo, **en el momento de descargar** | **Siempre al día**: se actualiza solo |
| Gráficas | Ya vienen hechas: lo más vendido, ventas por hora, por día y por medio de pago | Se arman una vez y quedan |
| Requisito | Ninguno: funciona hoy, en local | El sistema debe estar **en la nube** (`docs/13-produccion.md`) |
| Quién | Socios | Socios, con un enlace compartido |

## 1. Excel desde la app (ya disponible)

En **Ventas**, elige el periodo (Última hora, Hoy, 7 días, 30 días, 3 meses o fechas) y pulsa **Descargar en Excel**. El archivo `.xlsx` trae:

1. **Más vendidos:** unidades y total por producto, del más vendido al menos vendido, con una gráfica de barras (los 15 primeros).
2. **Por hora:** total y número de ventas de cada hora, de 7 a. m. a 8 p. m. Se ve la hora pico.
3. **Por día:** total de cada día del periodo.
4. **Por pago:** efectivo y Nequi, y los domicilios (cantidad y cobrado).
5. **Ventas:** una fila por producto vendido, con filtros en los títulos.

Es una **foto del momento**: para tener los datos nuevos, se descarga otra vez. El archivo se arma en el celular o en el computador; no se envía a ningún otro lado.

## 2. Tablero conectado (cuando el sistema esté en la nube)

### Lo que ya está listo

- **Vistas de reporte** en la base (migración `V27__report_views.sql`), con nombres en español:
  - `reporte_ventas`: una fila por producto vendido (fecha, hora, producto, categoría, cantidad, precio, subtotal, total de la venta, medio de pago, efectivo, Nequi, tipo de venta, bodega, domicilio y vendedor). La fecha es la hora real de la venta.
  - `reporte_ventas_resumen`: una fila por venta, para sumar efectivo, Nequi y domicilios sin repetirlos.
  - `reporte_cierres`: los cierres de caja.
- **Usuario de solo lectura** `reportes`: el script `deploy/reportes/crear-usuario-reportes.sh` lo crea. Ese usuario **solo** puede leer esas tres vistas: no ve usuarios ni contraseñas y no puede cambiar nada.

### Pasos en el servidor

1. Instala el sistema en la nube con `docs/13-produccion.md`.
2. Crea el usuario de solo lectura, con una clave larga (mínimo 16 caracteres) que no se use en otro lado:

   ```bash
   cd deploy
   REPORTES_PASSWORD='una-clave-larga-y-unica' ./reportes/crear-usuario-reportes.sh
   ```

3. **Abre el acceso a la base solo para el tablero.** Hoy `docker-compose.yml` no publica el puerto de PostgreSQL, a propósito: la base nunca debe quedar abierta a todo internet. Dos opciones:
   - **Looker Studio:** publica el puerto 5432 **solo para las direcciones IP de Google** (lista en la ayuda de Looker Studio, «Conectarse a PostgreSQL»), con el cortafuegos del servidor, y exige SSL.
   - **Excel en el computador de un socio:** sin abrir el puerto, con un túnel SSH desde ese computador (`ssh -L 5432:localhost:5432 usuario@servidor`) y Excel apuntando a `localhost`.

### Looker Studio (gratis)

1. Entra a <https://lookerstudio.google.com> → **Crear** → **Fuente de datos** → **PostgreSQL**.
2. Servidor, puerto `5432`, base `bodega95_db`, usuario `reportes` y su clave. Activa **SSL**.
3. Elige la vista `reporte_ventas` (y agrega `reporte_ventas_resumen` como segunda fuente).
4. Crea el informe. Gráficas recomendadas:
   - **Lo que más se vende:** barras, dimensión `producto`, métrica `SUM(cantidad)`, orden descendente.
   - **Ventas por hora:** columnas, dimensión `hora`, métrica `SUM(subtotal)`.
   - **Ventas por día:** serie temporal, dimensión `fecha`, métrica `SUM(subtotal)`.
   - **Medio de pago:** con `reporte_ventas_resumen`, métricas `SUM(efectivo)` y `SUM(nequi)`.
   - Un **control de fechas** arriba para elegir el periodo.
5. **Compartir** → con los correos de los socios, como *Lector*. Los datos se actualizan solos (por defecto cada 12 horas; se puede bajar a 15 minutos en la fuente de datos).

### Excel conectado

En Excel: **Datos → Obtener datos → De una base de datos → Desde una base de datos PostgreSQL**. Servidor (o `localhost` con el túnel), base `bodega95_db`, usuario `reportes`. Elige `reporte_ventas` y arma una tabla dinámica con un gráfico dinámico. **Datos → Actualizar todo** trae los datos nuevos.

### Seguridad

- Usa solo el usuario `reportes`, nunca el de la app ni `postgres`.
- Si se filtra la clave, vuelve a correr el script con otra clave.
- Para quitar el acceso: `DROP ROLE reportes;` y cerrar el puerto del cortafuegos.
