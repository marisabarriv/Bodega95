/*
 * Prueba de punta a punta de Bodega 95: ventas sin conexión, sincronización
 * y robustez (no duplicar, conflictos, sesión vencida, sin espacio...).
 *
 * Usa un navegador real (Playwright + Chromium) contra un backend y una
 * base de datos DE PRUEBA. Nunca la ejecutes contra la base de trabajo:
 * crea productos, usuarios y ventas.
 *
 * Requisitos (ver frontend/e2e/README.md):
 *   - Backend en E2E_API (por defecto http://localhost:8080) con una base vacía.
 *   - Frontend COMPILADO y servido en E2E_APP (por defecto http://localhost:4173):
 *       VITE_API_URL=http://localhost:8080 npm run build && npm run preview
 *   - E2E_ADMIN_USER / E2E_ADMIN_PASSWORD: administrador inicial de esa base.
 *   - Contra el kit de producción (deploy/) con certificado local:
 *       E2E_APP=https://localhost E2E_API=https://localhost E2E_INSECURE_TLS=1
 *
 * Ejecutar:  node e2e/offline-sync.e2e.cjs
 */
const { chromium } = require('playwright');

const APP = process.env.E2E_APP || 'http://localhost:4173';
const API = process.env.E2E_API || 'http://localhost:8080';
const ADMIN_USER = process.env.E2E_ADMIN_USER || 'admine2e';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'Prueba123';
const SHOTS = process.env.E2E_SCREENSHOTS || '';
// Certificado local de Caddy (SITE_ADDRESS=localhost): el navegador lo acepta;
// Node lo comprueba con NODE_EXTRA_CA_CERTS (ver e2e/README.md).
const INSECURE_TLS = process.env.E2E_INSECURE_TLS === '1';

const RUN = Date.now().toString(36).slice(-5);
const QUEUE = 'b95-offline-sales';
let failures = 0;

const step = (msg) => console.log(`\n▶ ${msg}`);
function check(condition, msg) {
    console.log(`  ${condition ? '✔' : '✘'} ${msg}`);
    if (!condition) failures++;
}

// ---------------------------------------------------------------
// API (preparación de datos y verificación del servidor)
// ---------------------------------------------------------------

async function api(path, { method = 'GET', body, token } = {}) {
    const response = await fetch(API + path, {
        method,
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch { data = { message: text }; }
    if (!response.ok) {
        const error = new Error(`${method} ${path} → ${response.status}: ${data.message || text}`);
        error.status = response.status;
        throw error;
    }
    return data;
}

async function login(identifier, password) {
    return (await api('/auth/login', { method: 'POST', body: { identifier, password } })).token;
}

async function stockOf(token, productId) {
    const inventory = await api('/api/inventory', { token });
    return Number(inventory.find((item) => item.productId === productId)?.quantity);
}

async function salesWith(token, clientRequestId) {
    const sales = await api('/api/sales', { token });
    return sales.filter((sale) => sale.clientRequestId === clientRequestId);
}

/** Venta directa por la API (otro punto de venta): efectivo y mesa. */
const apiSale = (token, productId, quantity = 1) => api('/api/sales', {
    method: 'POST', token,
    body: {
        items: [{ productId, quantity, specialPrice: false }],
        paymentMethod: 'CASH', saleType: 'TABLE',
    },
});

const adjust = (token, productId, countedQuantity, reason) => api('/api/inventory/adjustments', {
    method: 'POST', token, body: { productId, countedQuantity, reason },
});

// ---------------------------------------------------------------
// Navegador
// ---------------------------------------------------------------

async function uiLogin(page, username, password) {
    await page.goto(APP + '/');
    await page.fill('#identifier', username);
    await page.fill('#loginPassword', password);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await page.waitForURL('**/sale');
}

async function uiLogout(page) {
    // Acepta los avisos de esta salida (ventas pendientes, datos sin guardar)
    // y deja de escuchar al terminar, para no responder diálogos ajenos.
    const accept = (dialog) => dialog.accept().catch(() => {});
    page.on('dialog', accept);
    try {
        await page.getByRole('button', { name: 'Cerrar sesión' }).click();
        await page.waitForURL(APP + '/');
    } finally {
        page.off('dialog', accept);
    }
}

/** Tarjeta del producto en Vender (abre primero la pestaña de su categoría). */
async function productCard(page, product, timeout = 15000) {
    const tab = page.locator('.product-tab', { hasText: product.category });
    await tab.first().waitFor({ timeout });
    await tab.first().click();
    const card = page.locator('.product-card', { hasText: product.name });
    await card.waitFor({ timeout });
    return card;
}

/**
 * Vende un producto. Por defecto efectivo y mesa (lo que trae la ventana);
 * options: { payment: 'Nequi' | 'Mixto', mixedCash, saleType: 'Para llevar' | 'Domicilio', bodega }.
 */
async function sell(page, product, options = {}) {
    await (await productCard(page, product)).getByRole('button', { name: 'Agregar' }).click();
    await page.getByRole('button', { name: 'Finalizar venta' }).click();
    if (options.payment) {
        await page.getByRole('radio', { name: options.payment, exact: true }).click();
        if (options.mixedCash !== undefined) await page.fill('#mixedCash', String(options.mixedCash));
    }
    if (options.saleType) {
        await page.getByRole('radio', { name: options.saleType, exact: true }).click();
        if (options.bodega !== undefined) await page.fill('#deliveryLocation', String(options.bodega));
    }
    await page.getByRole('button', { name: 'Confirmar venta' }).click();
}

async function closeSaleModal(page) {
    await page.getByRole('button', { name: 'Nueva venta' }).click();
}

const pendingSales = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '[]'), QUEUE);
const pendingIds = async (page) => (await pendingSales(page)).map((sale) => sale.clientRequestId);
const queueEmpty = (page, timeout = 40000) => page.waitForFunction(
    (key) => JSON.parse(localStorage.getItem(key) || '[]').length === 0, QUEUE, { timeout });

// ---------------------------------------------------------------

(async () => {
    const adminToken = await login(ADMIN_USER, ADMIN_PASSWORD);

    step('Preparación: productos de Bodega 95 y dos vendedores');
    const categories = await api('/api/product-categories', { token: adminToken });
    const units = await api('/api/unit', { token: adminToken });
    const categoryId = (name) => categories.find((c) => c.name === name)?.id;
    const unidad = units.find((u) => u.abbreviation === 'und');
    check(Boolean(categoryId('Comida') && categoryId('Bebidas') && categoryId('Insumos y desechables') && unidad),
        'existen las categorías Comida, Bebidas, Insumos y desechables y la unidad «und»');

    const newProduct = async (name, category, price, stock) => ({
        ...(await api('/api/products', {
            method: 'POST',
            token: adminToken,
            body: {
                categoryId: categoryId(category), unitId: unidad.id, name,
                unitPrice: price, purchasePrice: price, minimumWholesaleQuantity: 0,
                purchasable: true, manufacturable: false, active: true,
                initialStock: stock,
            },
        })),
        category,
    });

    const empanada = await newProduct(`E2E Empanada ${RUN}`, 'Comida', 2500, 10);
    const ultima = await newProduct(`E2E Gaseosa última ${RUN}`, 'Bebidas', 3000, 1);

    const sellers = ['a', 'b'].map((suffix) => ({ username: `v${suffix}${RUN}`, password: 'Clave123' }));
    for (const [index, seller] of sellers.entries()) {
        await api('/users', {
            method: 'POST',
            token: adminToken,
            body: {
                ...seller, role: 'SELLER', active: true,
                phone: `30099${RUN.length}${index}${Date.now().toString().slice(-5)}`,
            },
        });
    }
    const [sellerA, sellerB] = sellers;
    check(true, `productos ${empanada.internalCode}, ${ultima.internalCode}; vendedores ${sellerA.username}, ${sellerB.username}`);

    // Con certificado local, Chromium solo registra el service worker (modo
    // sin conexión) si se le indica aceptar ese certificado al arrancar.
    const browser = await chromium.launch({ args: INSECURE_TLS ? ['--ignore-certificate-errors'] : [] });
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, ignoreHTTPSErrors: INSECURE_TLS });
    const page = await context.newPage();

    const cspViolations = [];
    page.on('console', (message) => {
        if (/Content Security Policy/i.test(message.text())) cspViolations.push(message.text());
    });
    page.on('pageerror', (error) => console.log('  [error de página]', error.message));

    // -----------------------------------------------------------
    step('1. Domicilio pagado mixto sin conexión, app reabierta sin conexión, sincronización');
    await uiLogin(page, sellerA.username, sellerA.password);
    await productCard(page, empanada);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForTimeout(1500);

    await context.setOffline(true);
    await sell(page, empanada, { payment: 'Mixto', mixedCash: 1000, saleType: 'Domicilio', bodega: '12' });
    await page.getByText('quedó guardada en este dispositivo').waitFor();
    check(await page.getByText('$3.500').first().isVisible(), 'total estimado: $2.500 + $1.000 de domicilio = $3.500');
    await closeSaleModal(page);
    const [queued] = await pendingSales(page);
    const firstId = queued?.clientRequestId;
    check(Boolean(firstId), 'la venta quedó en la cola del dispositivo');
    check(queued?.paymentMethod === 'MIXED' && Number(queued?.cashAmount) === 1000
        && queued?.saleType === 'DELIVERY' && queued?.deliveryLocation === '12',
    'la cola guarda medio de pago (Mixto, $1.000 en efectivo), tipo (Domicilio) y bodega 12');

    await page.reload();
    await page.getByText('Vendiendo sin conexión.').waitFor({ timeout: 15000 });
    check(await page.getByText('Ventas guardadas sin conexión (1)').isVisible(), 'la app reabre sin conexión y conserva la venta pendiente');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/e2e-1-sin-conexion.png` });

    await context.setOffline(false);
    await queueEmpty(page);
    const synced = await salesWith(adminToken, firstId);
    check(synced.length === 1, 'al volver la conexión llegó UNA sola vez');
    check(Boolean(synced[0]?.offlineCreatedAt), 'conserva la hora real de la venta');
    check(synced[0]?.sellerUsername === sellerA.username, 'queda a nombre del vendedor que la hizo');
    check(synced[0]?.paymentMethod === 'MIXED' && Number(synced[0]?.cashAmount) === 1000 && Number(synced[0]?.transferAmount) === 2500,
        'el servidor la registra mixta: $1.000 en efectivo y $2.500 por Nequi');
    check(synced[0]?.saleType === 'DELIVERY' && synced[0]?.deliveryLocation === '12'
        && Number(synced[0]?.deliveryFee) === 1000 && Number(synced[0]?.total) === 3500,
    'domicilio a la bodega 12 con $1.000 que fija el servidor (total $3.500)');
    check(await stockOf(adminToken, empanada.id) === 9, 'existencias 10 → 9');

    // -----------------------------------------------------------
    step('2. Se corta la conexión DESPUÉS de que el servidor guardó la venta');
    await context.setOffline(true);
    await page.reload().catch(() => {});
    await sell(page, empanada);
    await page.getByText('quedó guardada en este dispositivo').waitFor();
    await closeSaleModal(page);
    const [lostId] = await pendingIds(page);

    // El servidor recibe y guarda la venta, pero la respuesta nunca llega.
    let deliveredButLost = 0;
    await page.route('**/api/sales', async (route) => {
        if (route.request().method() !== 'POST') return route.continue();
        await route.fetch();
        deliveredButLost++;
        await route.abort('connectionreset');
    });
    await context.setOffline(false);
    for (let i = 0; i < 80 && deliveredButLost === 0; i++) {
        await page.waitForTimeout(500);
    }
    await page.waitForTimeout(500);
    check(deliveredButLost >= 1, 'el servidor recibió la venta pero el dispositivo no recibió respuesta');
    check((await pendingIds(page)).includes(lostId), 'el dispositivo la mantiene pendiente (no sabe si llegó)');

    await page.unroute('**/api/sales');
    // Equivale a "vuelve la conexión": dispara el reintento sin esperar 30 s.
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await queueEmpty(page);
    const lost = await salesWith(adminToken, lostId);
    check(lost.length === 1, 'al reintentar, el servidor la reconoce: NO se duplica');
    check(lost[0]?.paymentMethod === 'CASH' && lost[0]?.saleType === 'TABLE', 'con los valores por defecto: Efectivo y Mesa');
    check(await stockOf(adminToken, empanada.id) === 8, 'existencias 9 → 8 (descontada una sola vez)');

    // -----------------------------------------------------------
    step('3. Conflicto: otro vendedor vende la última unidad mientras tanto');
    await context.setOffline(true);
    await page.reload().catch(() => {});
    await sell(page, ultima);
    await page.getByText('quedó guardada en este dispositivo').waitFor();
    await closeSaleModal(page);
    const [conflictId] = await pendingIds(page);

    await apiSale(adminToken, ultima.id);

    await context.setOffline(false);
    await page.getByText('No se registró:').waitFor({ timeout: 40000 });
    check(await stockOf(adminToken, ultima.id) === 0, 'el inventario no queda negativo');
    check((await salesWith(adminToken, conflictId)).length === 0, 'la venta en conflicto no se registró');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/e2e-3-conflicto.png`, fullPage: true });

    // Llegó mercancía: se ajusta el inventario y se reintenta.
    await adjust(adminToken, ultima.id, 1, 'Error de conteo – E2E: llegó una unidad');
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await queueEmpty(page);
    check((await salesWith(adminToken, conflictId)).length === 1, 'tras el ajuste, "Reintentar" la registra');
    check(await stockOf(adminToken, ultima.id) === 0, 'existencias 1 → 0');

    // -----------------------------------------------------------
    step('4. Dispositivo compartido: otro vendedor inicia sesión con ventas pendientes');
    await context.setOffline(true);
    await page.reload().catch(() => {});
    await sell(page, empanada, { payment: 'Nequi', saleType: 'Para llevar' });
    await page.getByText('quedó guardada en este dispositivo').waitFor();
    await closeSaleModal(page);
    const [sharedId] = await pendingIds(page);

    let logoutWarning = '';
    page.once('dialog', (dialog) => { logoutWarning = dialog.message(); dialog.accept(); });
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await page.waitForURL(APP + '/');
    check(logoutWarning.includes('sin conexión'), 'al cerrar sesión avisa que hay ventas sin enviar');

    await context.setOffline(false);
    await uiLogin(page, sellerB.username, sellerB.password);
    await page.getByText('otro usuario').waitFor({ timeout: 10000 });
    await page.waitForTimeout(2000);
    check((await salesWith(adminToken, sharedId)).length === 0, 'la sesión de otro vendedor NO envía ventas ajenas');
    check((await pendingIds(page)).includes(sharedId), 'la venta sigue guardada en el dispositivo');

    await uiLogout(page);
    await uiLogin(page, sellerA.username, sellerA.password);
    await queueEmpty(page);
    const shared = await salesWith(adminToken, sharedId);
    check(shared.length === 1 && shared[0].sellerUsername === sellerA.username, 'al volver el vendedor original, se envía a su nombre');
    check(shared[0]?.paymentMethod === 'TRANSFER' && shared[0]?.saleType === 'TAKEAWAY', 'conserva Nequi y Para llevar');
    check(await stockOf(adminToken, empanada.id) === 7, 'existencias 8 → 7');

    // -----------------------------------------------------------
    step('5. Compra: se corta la conexión al guardar y se pulsa otra vez');
    await uiLogout(page);
    await uiLogin(page, ADMIN_USER, ADMIN_PASSWORD);
    const vasos = await newProduct(`E2E Vasos 7 oz ${RUN}`, 'Insumos y desechables', 200, 5);
    const purchasesBefore = (await api('/api/purchases', { token: adminToken })).length;

    await page.goto(APP + '/purchases');
    await page.getByRole('button', { name: '+ Registrar compra' }).click();
    await page.locator('select[id^="product-"]').first().selectOption(vasos.id);
    await page.locator('input[id^="qty-"]').first().fill('3');
    await page.locator('input[id^="cost-"]').first().fill('150');

    let purchaseLost = 0;
    await page.route('**/api/purchases', async (route) => {
        if (route.request().method() !== 'POST') return route.continue();
        await route.fetch();          // el servidor la guarda...
        purchaseLost++;
        await route.abort('connectionreset'); // ...pero la respuesta no llega
    });
    await page.getByRole('button', { name: 'Registrar compra', exact: true }).click();
    await page.getByText('Puedes volver a pulsar Guardar').waitFor({ timeout: 30000 });
    check(purchaseLost === 1, 'el servidor recibió la compra y la pantalla muestra el error de conexión');

    await page.unroute('**/api/purchases');
    await page.getByRole('button', { name: 'Registrar compra', exact: true }).click();
    await page.locator('.result.success, [role="status"]').first().waitFor({ timeout: 15000 });
    const purchasesAfter = (await api('/api/purchases', { token: adminToken })).length;
    check(purchasesAfter === purchasesBefore + 1, 'al pulsar otra vez se registra UNA sola compra');
    check(await stockOf(adminToken, vasos.id) === 8, 'los vasos suben una sola vez (5 + 3)');

    // -----------------------------------------------------------
    step('6. Ajuste con motivo de la lista y filtros del historial');
    await page.goto(APP + '/inventory');
    const vasosRow = page.locator('.inv-row', { hasText: vasos.name });
    await vasosRow.getByRole('button', { name: 'Ajustar' }).click();
    await page.fill('#countedQuantity', '7');
    const saveAdjust = page.getByRole('button', { name: 'Guardar ajuste' });
    check(await saveAdjust.isDisabled(), 'sin motivo no se puede guardar el ajuste');
    const motives = await page.locator('#adjustReason option').allInnerTexts();
    check(['Dañado', 'Vencido', 'Consumo de socios o empleado', 'Error de conteo', 'Otro'].every((m) => motives.includes(m)),
        'el motivo se elige de la lista (Dañado, Vencido, Consumo de socios o empleado, Error de conteo, Otro)');
    await page.selectOption('#adjustReason', 'Otro');
    check(await saveAdjust.isDisabled(), 'con «Otro» hay que escribir cuál');
    await page.fill('#adjustDetail', 'E2E se rompieron en la bodega');
    check(await saveAdjust.isEnabled(), 'con el detalle se habilita');
    await saveAdjust.click();
    await page.waitForFunction(() => !document.querySelector('#adjustReason'), null, { timeout: 10000 });
    check(await stockOf(adminToken, vasos.id) === 7, 'existencias 8 → 7');

    await page.getByRole('tab', { name: /Historial/ }).click();
    await page.locator('.history-filters select').nth(1).selectOption('ADJUSTMENT');
    await page.locator('.history-filters input[type="search"]').fill(ADMIN_USER);
    await page.waitForTimeout(1500);
    const kinds = await page.locator('.inv-movement-kind').allInnerTexts();
    check(kinds.length > 0 && kinds.every((kind) => /ajuste/i.test(kind)), `el filtro "Ajuste" solo muestra ajustes (${kinds.length})`);
    const owners = await page.locator('.inv-movement-meta').allInnerTexts();
    check(owners.every((meta) => meta.includes(ADMIN_USER)), 'el filtro de usuario solo muestra los del administrador');
    check(await page.locator('.inv-movement', { hasText: vasos.name }).filter({ hasText: 'Otro – E2E se rompieron en la bodega' }).count() === 1,
        'el movimiento guarda el motivo con su detalle');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/e2e-6-filtros.png`, fullPage: true });

    // -----------------------------------------------------------
    step('7. Dos pestañas abiertas sincronizan a la vez la misma venta');
    await page.goto(APP + '/sale');
    await productCard(page, empanada);
    const secondTab = await context.newPage();
    await secondTab.goto(APP + '/sale');
    await productCard(secondTab, empanada);
    const stockBeforeTabs = await stockOf(adminToken, empanada.id);

    await context.setOffline(true);
    await sell(page, empanada);
    await page.getByText('quedó guardada en este dispositivo').waitFor();
    await closeSaleModal(page);
    const [tabsId] = await pendingIds(page);
    await secondTab.waitForFunction(({ key, id }) =>
        JSON.parse(localStorage.getItem(key) || '[]').some((sale) => sale.clientRequestId === id),
    { key: QUEUE, id: tabsId }, { timeout: 10000 });
    check(true, 'la otra pestaña ve la venta pendiente');

    await context.setOffline(false); // las dos pestañas intentan enviarla
    for (const tab of [page, secondTab]) {
        await queueEmpty(tab);
    }
    check((await salesWith(adminToken, tabsId)).length === 1, 'se registró UNA sola vez');
    check(await stockOf(adminToken, empanada.id) === stockBeforeTabs - 1, 'el inventario bajó una sola vez');
    await secondTab.close();

    // -----------------------------------------------------------
    step('8. La sesión vence sin conexión: se sigue vendiendo y se envía al volver a entrar');
    await uiLogout(page);
    await uiLogin(page, sellerA.username, sellerA.password);
    await productCard(page, empanada);

    await context.setOffline(true);
    await page.evaluate(() => {
        // Simula que el token venció mientras no había conexión.
        const [header, payload, signature] = localStorage.getItem('token').split('.');
        const data = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
        data.exp = Math.floor(Date.now() / 1000) - 60;
        const encoded = btoa(JSON.stringify(data)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        localStorage.setItem('token', [header, encoded, signature].join('.'));
    });
    await page.reload().catch(() => {});
    await page.getByText('Vendiendo sin conexión.').waitFor({ timeout: 15000 });
    check(page.url().endsWith('/sale'), 'con la sesión vencida y sin conexión sigue en Nueva venta');

    await sell(page, empanada);
    await page.getByText('quedó guardada en este dispositivo').waitFor();
    await closeSaleModal(page);
    const [expiredId] = await pendingIds(page);

    await context.setOffline(false);
    await page.waitForURL((url) => url.pathname === '/', { timeout: 70000 });
    check((await pendingIds(page)).includes(expiredId), 'al volver la conexión pide iniciar sesión y la venta sigue guardada');
    check((await salesWith(adminToken, expiredId)).length === 0, 'no se envía sin una sesión válida');

    await uiLogin(page, sellerA.username, sellerA.password);
    await queueEmpty(page);
    const expiredSale = await salesWith(adminToken, expiredId);
    check(expiredSale.length === 1 && expiredSale[0].sellerUsername === sellerA.username,
        'tras iniciar sesión se envía una vez, a nombre del vendedor');

    // -----------------------------------------------------------
    step('9. Sin espacio en el dispositivo: la venta NO se da por guardada');
    await productCard(page, empanada);
    await context.setOffline(true);
    await page.evaluate((key) => {
        const original = Storage.prototype.setItem;
        window.__restoreSetItem = () => { Storage.prototype.setItem = original; };
        Storage.prototype.setItem = function (name, value) {
            if (name === key) {
                throw new DOMException('Sin espacio', 'QuotaExceededError');
            }
            return original.call(this, name, value);
        };
    }, QUEUE);
    await sell(page, empanada);
    await page.getByText('anótala en papel').waitFor({ timeout: 15000 });
    check(true, 'avisa que la venta NO se registró');
    check((await pendingIds(page)).length === 0, 'no queda una venta fantasma en la cola');
    check(await page.locator('.pos-cart-row', { hasText: empanada.name }).count() === 1, 'el carrito se conserva para reintentar');

    await page.evaluate(() => window.__restoreSetItem());
    await page.getByRole('button', { name: 'Confirmar venta' }).click();
    await page.getByText('quedó guardada en este dispositivo').waitFor();
    await closeSaleModal(page);
    await context.setOffline(false);
    await queueEmpty(page);
    check(true, 'con espacio disponible se guarda y luego se envía');

    // -----------------------------------------------------------
    step('10. Recorrido por las páginas con cada rol (sin Producción ni Personalizadas)');
    const pages = [
        ['/sale', 'Nueva venta'], ['/cash', 'Caja'], ['/inventory', 'Inventario'],
        ['/products', 'Productos'], ['/profile', 'Mi perfil'],
        ['/sales', 'Ventas'], ['/purchases', 'Compras'], ['/admin', 'Administrar usuarios'],
    ];
    const adminOnly = ['/sales', '/purchases', '/admin'];
    const pageErrors = [];
    const onPageError = (error) => pageErrors.push(`${page.url()}: ${error.message}`);
    page.on('pageerror', onPageError);

    for (const [who, user, password] of [['administrador', ADMIN_USER, ADMIN_PASSWORD], ['vendedor', sellerA.username, sellerA.password]]) {
        await uiLogout(page).catch(() => {});
        await uiLogin(page, user, password);
        const isAdmin = who === 'administrador';
        let loaded = 0;
        for (const [path, title] of pages) {
            await page.goto(APP + path);
            const restricted = !isAdmin && adminOnly.includes(path);
            const heading = restricted ? 'Sección restringida' : title;
            const ok = await page.getByRole('heading', { level: 1, name: heading, exact: true }).waitFor({ timeout: 10000 })
                .then(() => true, () => false);
            if (ok) loaded++;
            else console.log(`    no cargó ${path} como ${who}`);
        }
        check(loaded === pages.length, `${who}: las ${pages.length} páginas cargan (las de administrador muestran "Sección restringida" al vendedor)`);

        let redirected = 0;
        for (const oldPath of ['/production', '/custom-orders']) {
            await page.goto(APP + oldPath);
            if (await page.waitForURL('**/sale', { timeout: 5000 }).then(() => true, () => false)) redirected++;
        }
        check(redirected === 2, `${who}: /production y /custom-orders llevan a Vender`);

        const menu = await page.locator('.sidebar-nav').innerText();
        check(isAdmin === /Ventas/.test(menu) && isAdmin === /Compras/.test(menu) && isAdmin === /Administrar usuarios/.test(menu)
            && /Caja/.test(menu) && !/Producción|Personalizadas/.test(menu),
        `${who}: el menú muestra solo lo que le corresponde (con Caja, sin Producción ni Personalizadas)`);
        check(/Bodega\s*95/.test(await page.locator('.sidebar-brand').innerText()) && /Bodega 95/.test(await page.title()),
            `${who}: la marca es «Bodega 95»`);

        await page.goto(APP + '/cash');
        await page.getByRole('heading', { level: 1, name: 'Caja' }).waitFor();
        await page.getByText('Cargando la caja').waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
        const closingVisible = await page.getByRole('heading', { name: 'Cierre de caja' }).count();
        check(isAdmin ? closingVisible === 1 : closingVisible === 0 && await page.getByText('El cierre de caja lo hace un socio.').isVisible(),
            `${who}: ${isAdmin ? 've' : 'no ve'} el cierre de caja`);

        await page.goto(APP + '/products');
        await page.getByRole('heading', { level: 1, name: 'Productos' }).waitFor();
        // Esperar a que termine de cargar (con muchos productos tarda un poco más).
        await page.getByText('Cargando productos').waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
        if (isAdmin) {
            await page.getByRole('button', { name: '+ Crear producto' }).waitFor({ timeout: 10000 }).catch(() => {});
        }
        const canCreate = await page.getByRole('button', { name: '+ Crear producto' }).count();
        check(isAdmin ? canCreate === 1 : canCreate === 0, `${who}: ${isAdmin ? 'puede' : 'no puede'} crear productos`);

        await page.goto(APP + '/inventory');
        await page.locator('.inv-row').first().waitFor();
        check(await page.getByRole('button', { name: 'Ajustar' }).count() > 0, `${who}: puede ajustar inventario por conteo`);
    }
    page.off('pageerror', onPageError);
    check(pageErrors.length === 0, `sin errores de JavaScript en ninguna página${pageErrors.length ? `: ${pageErrors[0]}` : ''}`);

    // -----------------------------------------------------------
    step('11. Actualización automática y seguridad de contenido');
    await page.goto(APP + '/inventory');
    await page.locator('.inv-row', { hasText: empanada.name }).waitFor();
    // Otro usuario cuenta y deja 2 unidades menos (el valor depende de los pasos anteriores).
    const counted = (await stockOf(adminToken, empanada.id)) - 2;
    await adjust(adminToken, empanada.id, counted, 'Error de conteo – E2E');
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForFunction(({ name, expected }) => {
        const row = [...document.querySelectorAll('.inv-row')].find((r) => r.innerText.includes(name));
        return row && new RegExp(`(^|\\s)${expected} und\\b`).test(row.innerText);
    }, { name: empanada.name, expected: counted }, { timeout: 10000 }).then(() => true, () => false)
        .then((ok) => check(ok, 'el inventario se actualiza solo al volver a la app'));
    check(cspViolations.length === 0, `sin violaciones de la política de seguridad (CSP)${cspViolations.length ? `: ${cspViolations[0]}` : ''}`);

    // -----------------------------------------------------------
    step('12. El servidor falla al guardar (p. ej. la base de datos se cae)');
    await adjust(adminToken, empanada.id, 5, 'Error de conteo – E2E: base caída');
    await page.goto(APP + '/sale');
    await productCard(page, empanada);
    let failedOnce = false;
    await page.route('**/api/sales', async (route) => {
        if (route.request().method() !== 'POST' || failedOnce) return route.continue();
        failedOnce = true;
        await route.fulfill({ status: 500, contentType: 'application/json',
            body: JSON.stringify({ status: 500, message: 'Ha ocurrido un error interno. Código de referencia: e2e00000.' }) });
    });
    await sell(page, empanada, { saleType: 'Domicilio', bodega: '40' });
    const keptOnDevice = await page.getByText('quedó guardada en este dispositivo').waitFor({ timeout: 15000 })
        .then(() => true, () => false);
    check(keptOnDevice, 'la venta NO se pierde: queda guardada en el dispositivo');
    await closeSaleModal(page).catch(() => {});
    const [serverDownId] = await pendingIds(page);
    await page.unroute('**/api/sales');
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await queueEmpty(page).catch(() => {});
    const recovered = serverDownId ? await salesWith(adminToken, serverDownId) : [];
    check(recovered.length === 1, 'cuando el servidor se recupera, se envía sola y una sola vez');
    check(recovered[0]?.saleType === 'DELIVERY' && recovered[0]?.deliveryLocation === '40', 'conserva el domicilio a la bodega 40');
    check(await stockOf(adminToken, empanada.id) === 4, 'existencias 5 → 4');

    // -----------------------------------------------------------
    step('13. Aviso al salir con datos sin guardar');
    await page.goto(APP + '/sale');
    await (await productCard(page, empanada)).getByRole('button', { name: 'Agregar' }).click();
    let asked = '';
    page.once('dialog', (dialog) => { asked = dialog.message(); dialog.dismiss(); });
    await page.locator('.sidebar-nav').getByRole('link', { name: 'Inventario' }).click();
    await page.waitForTimeout(300);
    check(/sin guardar/.test(asked) && page.url().endsWith('/sale'), 'con productos en el carrito, pregunta antes de cambiar de pantalla y se puede quedar');
    check(await page.locator('.pos-cart-row', { hasText: empanada.name }).count() === 1, 'el carrito sigue intacto');
    page.once('dialog', (dialog) => dialog.accept());
    await page.locator('.sidebar-nav').getByRole('link', { name: 'Inventario' }).click();
    check(await page.waitForURL('**/inventory', { timeout: 5000 }).then(() => true, () => false), 'si confirma, cambia de pantalla');
    await page.locator('.inv-row', { hasText: empanada.name }).getByRole('button', { name: 'Ajustar' }).click();
    await page.selectOption('#adjustReason', 'Dañado');
    asked = '';
    page.once('dialog', (dialog) => { asked = dialog.message(); dialog.dismiss(); });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    check(Boolean(asked) && await page.locator('#adjustReason').isVisible(), 'formulario a medio llenar: Escape pregunta y no lo cierra');
    page.once('dialog', (dialog) => dialog.accept());
    await page.keyboard.press('Escape');
    check(await page.locator('#adjustReason').waitFor({ state: 'detached', timeout: 5000 }).then(() => true, () => false), 'si confirma, se cierra');

    await browser.close();

    console.log(failures ? `\nRESULTADO: ${failures} FALLA(S)` : '\nRESULTADO: TODO CORRECTO');
    process.exit(failures ? 1 : 0);
})().catch((error) => {
    console.error('\nERROR:', error);
    process.exit(1);
});
