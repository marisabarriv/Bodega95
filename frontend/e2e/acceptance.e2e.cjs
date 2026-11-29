/*
 * Ensayo de aceptación de Bodega 95, ejecutado por la INTERFAZ como lo haría
 * una persona: clics, formularios y mensajes en pantalla. Incluye las
 * pruebas de aceptación de la especificación (escenarios 01 a 10) y otras
 * comprobaciones del uso diario (11 a 17). Cada escenario deja una captura
 * (ACCEPT_SHOTS); con ACCEPT_MANUAL=1 deja además las del manual de usuario.
 *
 * No reemplaza la aceptación de las socias y los socios del negocio: la
 * prepara. Si el ensayo pasa, el recorrido humano confirma lo mismo con
 * criterio de negocio (precios reales, procedimientos reales).
 *
 * Requisitos: igual que offline-sync.e2e.cjs (backend con base VACÍA,
 * frontend compilado). El escenario 08 cierra la caja de HOY y solo hay un
 * cierre por día: usa una base nueva en cada corrida (ver e2e/README.md).
 * Variables: E2E_APP, E2E_API, E2E_ADMIN_USER, E2E_ADMIN_PASSWORD,
 * ACCEPT_SHOTS (carpeta de capturas), ACCEPT_RUN, ACCEPT_MANUAL, E2E_INSECURE_TLS.
 *
 * Ejecutar:  node e2e/acceptance.e2e.cjs
 */
const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('playwright');

const APP = process.env.E2E_APP || 'http://localhost:4173';
const API = process.env.E2E_API || 'http://localhost:8080';
const ADMIN_USER = process.env.E2E_ADMIN_USER || 'admine2e';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'Prueba123';
const SHOTS = process.env.ACCEPT_SHOTS || '';
// Certificado local de Caddy: el navegador lo acepta; Node lo comprueba con
// NODE_EXTRA_CA_CERTS (ver e2e/README.md).
const INSECURE_TLS = process.env.E2E_INSECURE_TLS === '1';

// Sufijo para que cada corrida use nombres nuevos. ACCEPT_RUN= (vacío) en una
// base nueva da nombres naturales, para las capturas del manual.
const RUN = process.env.ACCEPT_RUN ?? Date.now().toString(36).slice(-4);
const tag = (text) => (RUN ? `${text} ${RUN}` : text);
const results = [];
let current = null;

// ---------------------------------------------------------------
// Apoyo
// ---------------------------------------------------------------

async function api(p, { method = 'GET', body, token } = {}) {
    const response = await fetch(API + p, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch { data = { message: text }; }
    if (!response.ok) {
        const error = new Error(`${method} ${p} → ${response.status}: ${data.message || text}`);
        error.status = response.status;
        throw error;
    }
    return data;
}
const statusOf = (promise) => promise.then(() => 200, (error) => error.status || 0);
const login = async (u, p) => (await api('/auth/login', { method: 'POST', body: { identifier: u, password: p } })).token;
async function stockByName(token, name) {
    const item = (await api('/api/inventory', { token })).find((i) => i.productName === name);
    return item ? Number(item.quantity) : NaN;
}
const productByName = async (token, name) => (await api('/api/products', { token })).find((p) => p.name === name);
/** Ventas registradas después de `before` (lista de ventas anterior). */
async function newSales(token, before) {
    const known = new Set(before.map((sale) => sale.id));
    return (await api('/api/sales', { token })).filter((sale) => !known.has(sale.id));
}
const isToday = (value) => new Date(value).toDateString() === new Date().toDateString();
const saleDate = (sale) => sale.offlineCreatedAt || sale.createdAt;

function check(condition, msg) {
    current.checks.push({ ok: Boolean(condition), msg });
    console.log(`    ${condition ? '✔' : '✘'} ${msg}`);
}

async function shot(page, name) {
    if (!SHOTS) return;
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
}

const slug = (text) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Un escenario: corre, registra resultado y captura. */
async function scenario(id, block, title, page, fn) {
    current = { id, block, title, checks: [] };
    results.push(current);
    console.log(`\n▶ ${id}. ${title}`);
    try {
        await fn();
    } catch (error) {
        check(false, `error inesperado: ${error.message.split('\n')[0]}`);
    }
    await shot(page, `${id}-${slug(title)}`).catch(() => {});
}

async function uiLogin(page, username, password) {
    await page.goto(APP + '/');
    await page.fill('#identifier', username);
    await page.fill('#loginPassword', password);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await page.waitForURL('**/sale');
}

const visible = (locator, timeout = 8000) => locator.first().waitFor({ timeout }).then(() => true, () => false);
const money = (n) => `$${Number(n).toLocaleString('es-CO', { maximumFractionDigits: 2 })}`;
const localDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Crear un producto desde la pantalla Productos. */
async function createProduct(page, { name, category, price, stock, minimum }) {
    await page.goto(APP + '/products');
    await page.getByRole('button', { name: '+ Crear producto' }).click();
    await page.fill('#productName', name);
    await page.selectOption('#categoryId', { label: category });
    await page.fill('#price', String(price));
    if (stock !== undefined) await page.fill('#initialStock', String(stock));
    if (minimum !== undefined) await page.fill('#minimumStock', String(minimum));
    await page.getByRole('button', { name: 'Crear producto', exact: true }).click();
    await page.locator('#productName').waitFor({ state: 'detached' }).catch(() => {});
}

async function openEdit(page, name) {
    await page.goto(APP + '/products');
    await page.getByLabel('Buscar producto').fill(name);
    await page.locator('.inv-row', { hasText: name }).getByRole('button', { name: 'Editar' }).click();
}

/** Agrega un producto al carrito desde la pestaña de su categoría. */
async function addToCart(page, { name, category }, times = 1) {
    await page.locator('.product-tab', { hasText: category }).first().click();
    const button = page.locator('.product-card', { hasText: name }).getByRole('button', { name: 'Agregar' });
    for (let i = 0; i < times; i++) await button.click();
}

async function goSell(page) {
    await page.goto(APP + '/sale');
    await page.locator('.product-tab').first().waitFor();
}

const confirmTotal = (page) => page.locator('.pos-confirm-total strong').innerText();
const checked = (page, name) => page.getByRole('radio', { name, exact: true }).getAttribute('aria-checked');

// ---------------------------------------------------------------
// Ensayo
// ---------------------------------------------------------------

(async () => {
    const browser = await chromium.launch({ args: INSECURE_TLS ? ['--ignore-certificate-errors'] : [] });
    // Socio (ADMIN) en computador; vendedor en celular (como en el local).
    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 860 }, ignoreHTTPSErrors: INSECURE_TLS, acceptDownloads: true });
    const sellerCtx = await browser.newContext({ ...devices['Pixel 7'], ignoreHTTPSErrors: INSECURE_TLS });
    const admin = await adminCtx.newPage();
    const seller = await sellerCtx.newPage();
    admin.setDefaultTimeout(10000);
    seller.setDefaultTimeout(10000);
    const adminToken = await login(ADMIN_USER, ADMIN_PASSWORD);

    const pageErrors = [];
    const cspViolations = [];
    for (const page of [admin, seller]) {
        page.on('pageerror', (error) => pageErrors.push(`${page.url()}: ${error.message}`));
        page.on('console', (message) => {
            if (/Content Security Policy/i.test(message.text())) cspViolations.push(message.text());
        });
    }

    const EMPANADA = { name: tag('Empanada'), category: 'Comida' };
    const TINTO = { name: tag('Tinto 3 oz'), category: 'Café' };
    const GASEOSA = { name: tag('Gaseosa personal'), category: 'Bebidas' };
    const SALSERA = { name: tag('Salsera desechable'), category: 'Insumos y desechables' };
    const PASTEL = { name: tag('Pastel de pollo'), category: 'Comida' };
    const BUNUELO = { name: tag('Buñuelo'), category: 'Comida' };
    const SELLER = (RUN ? `vende${RUN}` : 'vendedora'); // el usuario admite hasta 12 caracteres
    const SELLER_PASSWORD = 'Venta2026';
    let sellerToken = null;

    await uiLogin(admin, ADMIN_USER, ADMIN_PASSWORD);

    // ======================= PREPARACIÓN (socio) =======================

    await scenario('11', 'Productos', 'Crear productos y validar unidades', admin, async () => {
        await admin.goto(APP + '/products');
        await admin.getByRole('button', { name: '+ Crear producto' }).click();
        await admin.locator('#unitId').waitFor();
        const unitOptions = await admin.locator('#unitId option').allInnerTexts();
        const chosen = await admin.$eval('#unitId', (select) => select.options[select.selectedIndex]?.text);
        check(chosen === 'Unidad (und)', `«Se cuenta por» trae Unidad por defecto (${chosen})`);
        check(['Unidad (und)', 'Paquete (paq)', 'Kilogramo (kg)', 'Litro (L)', 'Onza (oz)'].every((u) => unitOptions.includes(u))
            && !unitOptions.some((u) => /Manta|Tela|metro|#/i.test(u)), 'unidades: Unidad, Paquete, Kilogramo, Litro y Onza; no hay metros ni «#»');
        const categoryOptions = await admin.locator('#categoryId option').allInnerTexts();
        check(!categoryOptions.some((c) => /Manta|Tela/.test(c)), 'no hay categorías Manta ni Tela');

        // Validaciones: precio 0 y media empanada.
        await admin.fill('#productName', tag('Empanada precio cero'));
        await admin.selectOption('#categoryId', { label: 'Comida' });
        await admin.fill('#price', '0');
        await admin.getByRole('button', { name: 'Crear producto', exact: true }).click();
        check(await visible(admin.getByText('El precio debe ser mayor que cero.')), 'precio 0: el formulario avisa y no lo crea');
        await admin.fill('#price', '2500');
        await admin.fill('#initialStock', '2.5');
        check(await admin.$eval('#initialStock', (input) => !input.checkValidity()), 'por Unidad no acepta 2,5 (solo enteros)');
        await admin.getByRole('button', { name: 'Crear producto', exact: true }).click();
        check(!(await productByName(adminToken, tag('Empanada precio cero'))), 'ninguno de los dos se creó');
        admin.once('dialog', (dialog) => dialog.accept());
        await admin.keyboard.press('Escape');
        await admin.locator('#productName').waitFor({ state: 'detached' }).catch(() => {});

        await createProduct(admin, { ...EMPANADA, price: 2500, stock: 20, minimum: 5 });
        await createProduct(admin, { ...TINTO, price: 1500, stock: 30 });
        await createProduct(admin, { ...GASEOSA, price: 3000, stock: 12 });
        await createProduct(admin, { ...SALSERA, price: 200, stock: 0 });
        await createProduct(admin, { ...PASTEL, price: 4000, stock: 1 });
        await createProduct(admin, { ...BUNUELO, price: 1200, stock: 5 });
        if (RUN) await admin.getByLabel('Buscar producto').fill(RUN);
        check(await visible(admin.locator('.inv-row', { hasText: EMPANADA.name }).getByText(money(2500))), `la empanada aparece en la lista (${money(2500)})`);
        const tinto = await productByName(adminToken, TINTO.name);
        const units = await api('/api/unit', { token: adminToken });
        check(units.find((u) => u.id === tinto?.unitId)?.abbreviation === 'und', 'el tinto 3 oz se cuenta por Unidad (la onza va en el nombre)');
        check(await stockByName(adminToken, EMPANADA.name) === 20 && await stockByName(adminToken, TINTO.name) === 30
            && await stockByName(adminToken, GASEOSA.name) === 12, 'existencias iniciales: 20 empanadas, 30 tintos, 12 gaseosas');

        await goSell(admin);
        const tabs = await admin.locator('.product-tab').allInnerTexts();
        const expected = ['Comida', 'Bebidas', 'Café', 'Cerveza', 'Almuerzos'];
        check(tabs.length === expected.length && expected.every((name, i) => tabs[i]?.trim() === name),
            `Vender muestra las categorías en orden y sin Insumos: ${tabs.join(', ')}`);
        await admin.fill('input[type="search"]', SALSERA.name);
        check(await visible(admin.getByText('No hay productos disponibles.')), 'los insumos (salsera) no salen al buscar en Vender');
        await admin.fill('input[type="search"]', '');
        await admin.locator('.product-tab', { hasText: 'Cerveza' }).click();
        check(await visible(admin.getByText('No hay productos disponibles.')), 'las categorías sin productos también se ven (Cerveza)');
    });

    await scenario('12', 'Usuarios', 'Crear vendedor', admin, async () => {
        await admin.goto(APP + '/admin');
        await admin.getByRole('button', { name: '+ Crear usuario' }).click();
        await admin.fill('#userUsername', SELLER);
        await admin.fill('#userPhone', `31${String(Date.now()).slice(-8)}`);
        await admin.fill('#userPassword', SELLER_PASSWORD);
        await admin.selectOption('#userRole', 'SELLER');
        await admin.getByRole('button', { name: 'Crear usuario', exact: true }).click();
        check(await visible(admin.getByText(`Usuario ${SELLER} creado.`)), `confirma: "Usuario ${SELLER} creado."`);
        check(await visible(admin.locator('li', { hasText: SELLER }).getByText('Activo')), 'aparece en la lista como activo');
        sellerToken = await login(SELLER, SELLER_PASSWORD);
    });

    await scenario('14', 'Productos', 'Editar y desactivar productos', admin, async () => {
        await openEdit(admin, BUNUELO.name);
        await admin.fill('#price', '1500');
        await admin.getByRole('button', { name: 'Guardar cambios' }).click();
        check(await visible(admin.locator('.inv-row', { hasText: BUNUELO.name }).getByText(money(1500))), 'el precio del buñuelo cambió a $1.500');
        await openEdit(admin, BUNUELO.name);
        await admin.getByLabel('Producto activo').uncheck();
        await admin.getByRole('button', { name: 'Guardar cambios' }).click();
        await admin.getByRole('button', { name: /^Inactivos/ }).click();
        check(await visible(admin.locator('.inv-row', { hasText: BUNUELO.name })), 'aparece en "Inactivos"');
        await goSell(admin);
        await admin.getByLabel('Buscar producto').fill(BUNUELO.name);
        check(!(await visible(admin.locator('.product-card', { hasText: BUNUELO.name }), 3000)), 'ya no se puede vender');
    });

    // ======================= ESPECIFICACIÓN =======================

    await uiLogin(seller, SELLER, SELLER_PASSWORD);

    await scenario('01', 'Menús y permisos', 'Cada rol ve su menú', seller, async () => {
        const adminMenu = await admin.locator('.sidebar-nav').innerText();
        check(['Nueva venta', 'Caja', 'Productos', 'Inventario', 'Ventas', 'Compras', 'Administrar usuarios'].every((m) => adminMenu.includes(m))
            && !/Producción|Personalizadas/.test(adminMenu), 'socio (ADMIN): Nueva venta, Caja, Productos, Inventario, Ventas, Compras y Usuarios; sin Producción ni Personalizadas');

        // En el celular se navega con la barra inferior; el resto está en "Más".
        await seller.goto(APP + '/sale');
        const bar = await seller.locator('.bottom-nav').innerText();
        await seller.locator('.bottom-nav').getByRole('button', { name: 'Más' }).click();
        const menu = `${bar}\n${await seller.locator('.more-sheet').innerText()}`;
        await seller.keyboard.press('Escape');
        check(['Vender', 'Caja', 'Inventario', 'Productos', 'Mi perfil'].every((m) => menu.includes(m)),
            'vendedor: Vender, Caja, Inventario, Productos y Mi perfil');
        check(!/\bVentas\b|Compras|Usuarios|Producción|Personalizadas/.test(menu), 'vendedor: sin Ventas (montos), Compras, Usuarios, Producción ni Personalizadas');
        for (const p of ['/sales', '/purchases', '/admin']) {
            await seller.goto(APP + p);
            check(await visible(seller.getByRole('heading', { name: 'Sección restringida' })), `${p}: "Sección restringida"`);
        }
        let redirected = 0;
        for (const p of ['/production', '/custom-orders']) {
            await seller.goto(APP + p);
            if (await seller.waitForURL('**/sale', { timeout: 5000 }).then(() => true, () => false)) redirected++;
        }
        check(redirected === 2, '/production y /custom-orders llevan a Vender');

        await seller.goto(APP + '/cash');
        await seller.getByRole('heading', { level: 1, name: 'Caja' }).waitFor();
        await seller.getByRole('button', { name: 'Anotar gasto' }).waitFor();
        check(await seller.getByRole('heading', { name: 'Cierre de caja' }).count() === 0
            && await seller.getByRole('button', { name: 'Cerrar caja' }).count() === 0
            && await visible(seller.getByText('El cierre de caja lo hace un socio.')), 'en Caja el vendedor no ve el cierre');
        const ice = seller.locator('.cash-expenses li', { hasText: 'Hielo' }).filter({ hasText: money(3000) });
        const iceBefore = await ice.count();
        await seller.getByLabel('¿En qué se gastó?').fill('Hielo');
        await seller.getByLabel('Valor ($)').fill('3000');
        await seller.getByRole('button', { name: 'Anotar gasto' }).click();
        check(await visible(ice.nth(iceBefore)), 'el vendedor anota un gasto de caja de hoy: Hielo $3.000');
        const codes = [
            await statusOf(api('/api/cash-closings/preview', { token: sellerToken })),
            await statusOf(api('/api/cash-closings', { token: sellerToken })),
            await statusOf(api('/api/cash-closings', { method: 'POST', token: sellerToken, body: { countedCash: 0, openingBase: 0 } })),
        ];
        check(codes.every((code) => code === 403), `aunque llame a la API, el cierre responde 403 al vendedor (${codes.join(', ')})`);
        await seller.goto(APP + '/products');
        await seller.getByText('Cargando productos').waitFor({ state: 'detached' }).catch(() => {});
        check(await seller.getByRole('button', { name: '+ Crear producto' }).count() === 0 && await seller.getByRole('button', { name: 'Editar' }).count() === 0, 'en Productos solo consulta: no crea ni edita');
    });

    await scenario('02', 'Vender', 'Dos empanadas y un tinto en mesa y efectivo', seller, async () => {
        const before = await api('/api/sales', { token: adminToken });
        const empBefore = await stockByName(adminToken, EMPANADA.name);
        const tintoBefore = await stockByName(adminToken, TINTO.name);
        await goSell(seller);
        await addToCart(seller, EMPANADA, 2);
        await addToCart(seller, TINTO);
        check(/6\.500/.test(await seller.locator('.cart-total').innerText()), 'el carrito suma $6.500');
        await seller.getByRole('button', { name: 'Finalizar venta' }).click();
        await seller.getByRole('heading', { name: 'Confirmar venta' }).waitFor();
        check(await checked(seller, 'Efectivo') === 'true' && await checked(seller, 'Mesa') === 'true', '«Confirmar venta» trae Efectivo y Mesa marcados');
        check(await confirmTotal(seller) === money(6500), 'total a cobrar: $6.500');
        await seller.getByRole('button', { name: 'Confirmar venta' }).click();
        check(await visible(seller.getByText('La venta se guardó correctamente.')), 'confirma: "La venta se guardó correctamente."');
        const [sale] = await newSales(adminToken, before);
        check(Number(sale?.total) === 6500 && sale?.paymentMethod === 'CASH' && sale?.saleType === 'TABLE', 'el servidor la registra: $6.500, efectivo, mesa');
        check(await stockByName(adminToken, EMPANADA.name) === empBefore - 2 && await stockByName(adminToken, TINTO.name) === tintoBefore - 1,
            `inventario: empanadas ${empBefore} → ${empBefore - 2}, tintos ${tintoBefore} → ${tintoBefore - 1}`);
        await seller.getByRole('button', { name: 'Nueva venta' }).click();
    });

    await scenario('03', 'Vender', 'Domicilio sin bodega no se guarda', seller, async () => {
        const before = await api('/api/sales', { token: adminToken });
        const stockBefore = await stockByName(adminToken, GASEOSA.name);
        await goSell(seller);
        await addToCart(seller, GASEOSA);
        await seller.getByRole('button', { name: 'Finalizar venta' }).click();
        await seller.getByRole('radio', { name: 'Domicilio', exact: true }).click();
        check(await visible(seller.getByLabel('Bodega n.°')), 'con Domicilio aparece «Bodega n.°»');
        check(await confirmTotal(seller) === money(4000) && /1\.000/.test(await seller.locator('.pos-confirm-delivery').innerText()),
            'se suman $1.000 de domicilio: total $4.000');
        await seller.getByRole('button', { name: 'Confirmar venta' }).click();
        check(await visible(seller.getByText('Escribe la bodega a la que se lleva el domicilio.')), 'avisa: "Escribe la bodega a la que se lleva el domicilio."');
        check((await newSales(adminToken, before)).length === 0 && await stockByName(adminToken, GASEOSA.name) === stockBefore, 'no se guardó ninguna venta y el inventario no cambió');
        const gaseosa = await productByName(adminToken, GASEOSA.name);
        const code = await statusOf(api('/api/sales', { method: 'POST', token: sellerToken, body: {
            items: [{ productId: gaseosa.id, quantity: 1, specialPrice: false }], paymentMethod: 'CASH', saleType: 'DELIVERY' } }));
        check(code === 400, `el servidor también la rechaza sin bodega (${code})`);
    });

    await scenario('04', 'Vender', 'Domicilio a la bodega 37 por Nequi', seller, async () => {
        // Sigue en la misma ventana del escenario 03.
        const before = await api('/api/sales', { token: adminToken });
        await seller.getByLabel('Bodega n.°').fill('37');
        await seller.getByRole('radio', { name: 'Nequi', exact: true }).click();
        check(await checked(seller, 'Nequi') === 'true' && await checked(seller, 'Domicilio') === 'true', 'marcados Nequi y Domicilio');
        await shot(seller, '04b-domicilio-nequi');
        await seller.getByRole('button', { name: 'Confirmar venta' }).click();
        check(await visible(seller.getByText('La venta se guardó correctamente.')), 'venta registrada');
        check(await visible(seller.locator('.pos-success').getByText(money(4000))), 'total: $3.000 + $1.000 = $4.000');
        const [sale] = await newSales(adminToken, before);
        check(sale?.paymentMethod === 'TRANSFER' && sale?.saleType === 'DELIVERY' && sale?.deliveryLocation === '37',
            'el servidor la registra por Nequi, a domicilio, bodega 37');
        check(Number(sale?.deliveryFee) === 1000 && Number(sale?.total) === 4000 && Number(sale?.transferAmount) === 4000,
            'domicilio de $1.000 fijado por el servidor; $4.000 por Nequi');
        await seller.getByRole('button', { name: 'Nueva venta' }).click();
        await admin.goto(APP + '/sales');
        check(await visible(admin.locator('.sales-row', { hasText: 'Nequi / Transferencia · Domicilio (bodega 37)' })),
            'en Ventas se ve «Nequi / Transferencia · Domicilio (bodega 37)»');
    });

    await scenario('13', 'Vender', 'Pago mixto', seller, async () => {
        const before = await api('/api/sales', { token: adminToken });
        await goSell(seller);
        await addToCart(seller, EMPANADA);
        await addToCart(seller, GASEOSA);
        await seller.getByRole('button', { name: 'Finalizar venta' }).click();
        await seller.getByRole('radio', { name: 'Mixto', exact: true }).click();
        await seller.fill('#mixedCash', '6000');
        await seller.getByRole('button', { name: 'Confirmar venta' }).click();
        check(await visible(seller.getByText(`menor que ${money(5500)}`)), 'efectivo mayor que el total ($5.500): avisa y no guarda');
        await seller.fill('#mixedCash', '2000');
        check(await visible(seller.getByText(`Nequi: ${money(3500)}`)), 'muestra el resto por Nequi: $3.500');
        await seller.getByRole('button', { name: 'Confirmar venta' }).click();
        check(await visible(seller.getByText('La venta se guardó correctamente.')), 'venta registrada');
        const [sale] = await newSales(adminToken, before);
        check(sale?.paymentMethod === 'MIXED' && Number(sale?.cashAmount) === 2000 && Number(sale?.transferAmount) === 3500,
            'el servidor la registra mixta: $2.000 en efectivo y $3.500 por Nequi');
        await seller.getByRole('button', { name: 'Nueva venta' }).click();
    });

    await scenario('17', 'Vender', 'Precio especial a una unidad', seller, async () => {
        await goSell(seller);
        await addToCart(seller, EMPANADA);
        await seller.locator('.pos-cart-row', { hasText: EMPANADA.name }).getByRole('button', { name: 'Cambiar precio' }).click();
        await seller.fill('#specialPriceInput', '2000');
        check(await visible(seller.getByText(/20 % · ahorra \$\s?500 por unidad/)), 'muestra: 20 % · ahorra $500 por unidad');
        await seller.getByRole('button', { name: 'Aplicar' }).click();
        await seller.getByRole('button', { name: 'Finalizar venta' }).click();
        check(await confirmTotal(seller) === money(2000), 'la confirmación cobra $2.000');
        await seller.getByRole('button', { name: 'Confirmar venta' }).click();
        check(await visible(seller.getByText('La venta se guardó correctamente.')), 'venta registrada');
        check(Number((await productByName(adminToken, EMPANADA.name)).unitPrice) === 2500, 'el precio de la empanada sigue en $2.500');
        await seller.getByRole('button', { name: 'Nueva venta' }).click();
    });

    await scenario('15', 'Vender', 'Última unidad vendida mientras tanto', seller, async () => {
        await goSell(seller);
        await addToCart(seller, PASTEL);
        // Mientras tanto, el último pastel se cuenta y no está.
        const last = await productByName(adminToken, PASTEL.name);
        await api('/api/inventory/adjustments', { method: 'POST', token: adminToken, body: { productId: last.id, countedQuantity: 0, reason: 'Error de conteo – ensayo' } });
        await seller.getByRole('button', { name: 'Finalizar venta' }).click();
        await seller.getByRole('button', { name: 'Confirmar venta' }).click();
        check(await visible(seller.getByText(/No hay suficiente inventario/)), 'rechaza: "No hay suficiente inventario…"');
        check(await stockByName(adminToken, PASTEL.name) === 0, 'el inventario no queda negativo');
        await seller.keyboard.press('Escape').catch(() => {});
        check(await visible(seller.locator('.pos-cart-row', { hasText: PASTEL.name })), 'el carrito se conserva para corregir');
        await seller.locator('.pos-cart-row', { hasText: PASTEL.name }).getByRole('button', { name: 'Quitar', exact: true }).click();
        check(await seller.locator('.pos-cart-row').count() === 0, 'se quita del carrito');
    });

    let offlineId = null;
    await scenario('05', 'Sin conexión', 'Vender sin internet y reconectar', seller, async () => {
        const stockBefore = await stockByName(adminToken, TINTO.name);
        await goSell(seller);
        await sellerCtx.setOffline(true);
        await addToCart(seller, TINTO);
        await seller.getByRole('button', { name: 'Finalizar venta' }).click();
        await seller.getByRole('radio', { name: 'Para llevar', exact: true }).click();
        await seller.getByRole('button', { name: 'Confirmar venta' }).click();
        check(await visible(seller.getByText('quedó guardada en este dispositivo')), 'sin internet: "la venta quedó guardada en este dispositivo"');
        await seller.getByRole('button', { name: 'Nueva venta' }).click();
        check(await visible(seller.getByText(/Ventas guardadas sin conexión \(1\)/)), 'aparece en "Ventas guardadas sin conexión (1)"');
        const queued = (await seller.evaluate(() => JSON.parse(localStorage.getItem('b95-offline-sales') || '[]')))[0];
        offlineId = queued?.clientRequestId;
        check(queued?.paymentMethod === 'CASH' && queued?.saleType === 'TAKEAWAY', 'guarda el medio de pago (Efectivo) y el tipo (Para llevar)');

        await sellerCtx.setOffline(false);
        await seller.evaluate(() => window.dispatchEvent(new Event('online')));
        await seller.waitForFunction(() => JSON.parse(localStorage.getItem('b95-offline-sales') || '[]').length === 0, null, { timeout: 40000 }).catch(() => {});
        const sales = (await api('/api/sales', { token: adminToken })).filter((s) => s.clientRequestId === offlineId);
        check(sales.length === 1 && sales[0].sellerUsername === SELLER, 'al volver la conexión se envía sola, UNA vez, a nombre del vendedor');
        check(sales[0]?.paymentMethod === 'CASH' && sales[0]?.saleType === 'TAKEAWAY' && Boolean(sales[0]?.offlineCreatedAt),
            'llega con Efectivo, Para llevar y su hora real');
        check(await stockByName(adminToken, TINTO.name) === stockBefore - 1, `tintos ${stockBefore} → ${stockBefore - 1}`);
        // Se reenvía la misma venta (como si el celular no supiera que llegó): no se duplica.
        const item = sales[0].items[0];
        await api('/api/sales', { method: 'POST', token: sellerToken, body: {
            clientRequestId: offlineId, items: [{ productId: item.productId, quantity: 1 }], paymentMethod: 'CASH', saleType: 'TAKEAWAY' } });
        check((await api('/api/sales', { token: adminToken })).filter((s) => s.clientRequestId === offlineId).length === 1, 'reenviada otra vez: sigue siendo una sola');
        await admin.goto(APP + '/sales');
        check(await visible(admin.locator('.sales-row', { hasText: 'Hecha sin conexión' }).filter({ hasText: 'Para llevar' })), 'en Ventas aparece marcada "Hecha sin conexión"');
    });

    await scenario('06', 'Ventas', 'Última hora muestra solo los últimos 60 minutos', admin, async () => {
        // Una venta de hace hora y media (llega como hecha sin conexión).
        const gaseosa = await productByName(adminToken, GASEOSA.name);
        const old = await api('/api/sales', { method: 'POST', token: adminToken, body: {
            items: [{ productId: gaseosa.id, quantity: 1, specialPrice: false }], paymentMethod: 'CASH', saleType: 'TABLE',
            offlineCreatedAt: new Date(Date.now() - 90 * 60 * 1000).toISOString(), observations: 'Ensayo: hace hora y media' } });
        const oldText = await admin.evaluate((value) => new Date(value).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }), saleDate(old));

        await admin.goto(APP + '/sales');
        await admin.getByRole('button', { name: 'Última hora', exact: true }).click();
        const since = Date.now() - 60 * 60 * 1000;
        const recent = (await api('/api/sales', { token: adminToken })).filter((s) => new Date(saleDate(s)).getTime() >= since);
        const card = admin.locator('.inv-card', { hasText: 'Última hora' });
        await card.waitFor();
        const help = await card.locator('.inv-card-help').innerText();
        check(help.startsWith(`${recent.length} `) && /últimos 60 minutos/.test(help), `cuenta ${recent.length} ventas en los últimos 60 minutos («${help}»)`);
        check(await card.locator('.inv-card-number').innerText() === money(recent.reduce((sum, s) => sum + Number(s.total), 0)), 'y su total');
        check(await visible(admin.getByRole('heading', { name: 'Desglose de la última hora' })), 'el desglose es «de la última hora»');
        check(await admin.locator('.sales-row', { hasText: oldText }).count() === 0, `la venta de hace hora y media (${oldText}) no aparece`);
        await admin.getByRole('button', { name: '7 días', exact: true }).click();
        check(await visible(admin.locator('.sales-row', { hasText: oldText })), 'en «7 días» sí aparece');
    });

    await scenario('07', 'Ventas', 'El desglose de hoy cuadra', admin, async () => {
        await admin.goto(APP + '/sales');
        await admin.getByRole('button', { name: 'Hoy', exact: true }).click();
        await admin.getByRole('button', { name: /^Hoy \(/ }).click();
        await admin.getByRole('heading', { name: 'Desglose de hoy' }).waitFor();
        const today = (await api('/api/sales', { token: adminToken })).filter((s) => isToday(saleDate(s)));
        const sum = (fn) => today.reduce((total, s) => total + fn(s), 0);
        const cash = sum((s) => Number(s.cashAmount ?? s.total));
        const transfer = sum((s) => Number(s.transferAmount ?? 0));
        const deliveries = today.filter((s) => s.saleType === 'DELIVERY');
        const shown = await admin.locator('.sales-breakdown-grid > div').evaluateAll((rows) =>
            Object.fromEntries(rows.map((row) => [row.querySelector('dt').innerText.trim(), row.querySelector('dd').innerText.trim()])));
        const preview = await api('/api/cash-closings/preview', { token: adminToken });
        check(shown['Efectivo'] === money(cash) && Number(preview.cashSales) === cash, `Efectivo ${shown['Efectivo']} = ventas de hoy = caja (${money(preview.cashSales)})`);
        check(shown['Nequi / Transferencia'] === money(transfer) && Number(preview.transferSales) === transfer,
            `Nequi ${shown['Nequi / Transferencia']} = ventas de hoy = caja (${money(preview.transferSales)})`);
        check(shown['Domicilios']?.startsWith(`${deliveries.length}`) && Number(preview.deliveryCount) === deliveries.length
            && shown['Domicilios'].includes(money(preview.deliveryFees)), `domicilios: ${shown['Domicilios']}`);
        check(cash + transfer === Number(preview.totalSales) && await visible(admin.locator('.inv-card', { hasText: 'Vendido hoy' }).getByText(money(preview.totalSales))),
            `efectivo + Nequi = «Vendido hoy» = ${money(preview.totalSales)}`);

        const [download] = await Promise.all([
            admin.waitForEvent('download'),
            admin.getByRole('button', { name: 'Descargar en Excel' }).click(),
        ]);
        const file = await download.path();
        const header = file ? fs.readFileSync(file).subarray(0, 2).toString() : '';
        check(download.suggestedFilename() === `ventas_bodega95_${localDate(new Date())}.xlsx` && header === 'PK',
            `«Descargar en Excel» baja ${download.suggestedFilename()} (un .xlsx válido)`);
    });

    await scenario('09', 'Compras', 'Compra de salseras por paquete', admin, async () => {
        const salsera = await productByName(adminToken, SALSERA.name);
        const stockBefore = await stockByName(adminToken, SALSERA.name);
        const expires = new Date(); expires.setDate(expires.getDate() + 2);
        await admin.goto(APP + '/purchases');
        await admin.getByRole('button', { name: '+ Registrar compra' }).click();
        await admin.fill('#purchaseSupplier', 'Distriloiza Bovea');
        await admin.selectOption('#purchasePaidBy', 'Lorena');
        await admin.selectOption('#purchasePayment', 'CASH');
        const partners = await admin.locator('#purchasePaidBy option').allInnerTexts();
        check(['Lorena', 'Luz Mery', 'Joskin', 'Luisfer'].every((p) => partners.includes(p)), '¿Quién pagó?: Lorena, Luz Mery, Joskin o Luisfer');
        await admin.locator('select[id^="product-"]').first().selectOption(salsera.id);
        await admin.getByRole('radio', { name: 'Por paquete' }).click();
        await admin.locator('input[id^="packages-"]').first().fill('2');
        await admin.locator('input[id^="units-"]').first().fill('50');
        await admin.locator('input[id^="pprice-"]').first().fill('6200');
        await admin.locator('input[id^="exp-"]').first().fill(localDate(expires));
        check(/Entran 100 unidades a \$124 cada una/.test(await admin.locator('.purchase-package-result').innerText()), '«Entran 100 unidades a $124 cada una.»');
        check(await admin.locator('.purchase-total strong').innerText() === money(12400), 'total de la compra: 2 × $6.200 = $12.400');
        await shot(admin, '09b-compra-por-paquete');
        await admin.getByRole('button', { name: 'Registrar compra', exact: true }).click();
        check(await visible(admin.getByText('Compra registrada por $12.400. Las cantidades ya se sumaron al inventario.')), 'confirma: "Compra registrada por $12.400…"');
        const purchase = (await api('/api/purchases', { token: adminToken })).find((p) => p.items?.some((i) => i.productId === salsera.id));
        const item = purchase?.items.find((i) => i.productId === salsera.id);
        check(Number(item?.quantity) === 100 && Number(item?.unitCost) === 124 && item?.unitsPerPackage === 50 && Number(item?.packagePrice) === 6200,
            'la compra guarda 100 unidades a $124 (paquete de 50 a $6.200)');
        check(purchase?.supplier === 'Distriloiza Bovea' && purchase?.paidBy === 'Lorena' && purchase?.paymentMethod === 'CASH', 'con proveedor, quién pagó y cómo');
        check(Number((await productByName(adminToken, SALSERA.name)).purchasePrice) === 124, 'el costo de la salsera queda en $124');
        check(await stockByName(adminToken, SALSERA.name) === stockBefore + 100, `inventario ${stockBefore} → ${stockBefore + 100}`);
        await admin.goto(APP + '/inventory');
        check(await visible(admin.locator('.expiring', { hasText: 'Vencen pronto' }).locator('li', { hasText: SALSERA.name })),
            'Inventario avisa «Vencen pronto» con las salseras');
    });

    await scenario('10', 'Inventario', 'Ajuste por vencido', admin, async () => {
        const before = await stockByName(adminToken, EMPANADA.name);
        await admin.goto(APP + '/inventory');
        await admin.getByLabel('Buscar producto').fill(EMPANADA.name);
        await admin.locator('.inv-row', { hasText: EMPANADA.name }).getByRole('button', { name: 'Ajustar' }).click();
        await admin.fill('#countedQuantity', String(before - 3));
        await admin.selectOption('#adjustReason', 'Vencido');
        await admin.fill('#adjustDetail', '3 empanadas del día anterior');
        check(await visible(admin.getByText('Se registrará una salida de 3 und')), 'antes de guardar explica: "salida de 3 und"');
        await admin.getByRole('button', { name: 'Guardar ajuste' }).click();
        await admin.locator('#adjustReason').waitFor({ state: 'detached' }).catch(() => {});
        check(await stockByName(adminToken, EMPANADA.name) === before - 3, `empanadas ${before} → ${before - 3}`);
        await admin.getByRole('tab', { name: 'Historial de movimientos' }).click();
        const movement = admin.locator('.inv-movement', { hasText: EMPANADA.name }).filter({ hasText: 'Vencido – 3 empanadas del día anterior' });
        check(await visible(movement), 'el historial guarda el motivo «Vencido – 3 empanadas del día anterior»');
        check(/Salida por ajuste/.test(await movement.first().innerText().catch(() => '')) && /Registrado por/.test(await movement.first().innerText().catch(() => '')),
            'como «Salida por ajuste», con quién lo registró');
    });

    await scenario('16', 'Usuarios', 'Foto de perfil', seller, async () => {
        await seller.goto(APP + '/profile');
        // PNG de 1×1 válido (la firma real de la imagen se verifica en el servidor).
        const png = (n) => ({ name: `foto-${n}.png`, mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') });
        await seller.locator('input[type=file]').setInputFiles(png('a'));
        check(await visible(seller.getByRole('button', { name: 'Cambiar foto' }), 10000), 'foto subida: aparece "Cambiar foto"');
        // Esperar la respuesta: si el archivo inválido se envía antes, el
        // "Foto actualizada" de esta subida puede llegar después y tapar el error.
        await Promise.all([
            seller.waitForResponse((r) => r.url().endsWith('/api/me/photo') && ['POST', 'PUT'].includes(r.request().method())),
            seller.locator('input[type=file]').setInputFiles(png('b')),
        ]);
        await seller.getByText('Foto actualizada.').waitFor();
        check(await visible(seller.getByRole('button', { name: 'Quitar foto' })), 'se puede actualizar y quitar');
        await seller.locator('input[type=file]').setInputFiles({ name: 'no-es-foto.png', mimeType: 'image/png', buffer: Buffer.from('esto no es una imagen') });
        check(await visible(seller.locator('[role=alert], .result.error')), 'un archivo que no es imagen se rechaza aunque diga .png');
    });

    // El cierre va al final: después de cerrar no se anotan más gastos hoy.
    await scenario('08', 'Caja', 'Cierre de caja con base de $200.000', admin, async () => {
        const preview = await api('/api/cash-closings/preview', { token: adminToken });
        if (preview.closing) {
            check(false, 'la caja de HOY ya estaba cerrada en esta base: usa una base de datos nueva en cada corrida (ver e2e/README.md)');
            return;
        }
        await admin.goto(APP + '/cash');
        await admin.getByRole('heading', { name: 'Cierre de caja' }).waitFor();
        const baseField = admin.getByLabel(/Base con la que abrió la caja/);
        const first = preview.openingBase == null;
        check(first ? await baseField.isVisible() : await baseField.count() === 0,
            first ? 'primer cierre: pide la base con la que abrió la caja' : `la base sale del cierre anterior (${money(preview.openingBase)})`);
        const base = first ? 200000 : Number(preview.openingBase);
        if (first) await baseField.fill(String(base));
        const expected = base + Number(preview.cashSales) - Number(preview.cashExpenses);
        check(Number(preview.cashExpenses) >= 3000, `los gastos de caja incluyen el hielo del vendedor (${money(preview.cashExpenses)})`);
        check(await admin.locator('.cash-close-form .cash-line-total dd').innerText() === money(expected),
            `efectivo esperado = ${money(base)} + ${money(preview.cashSales)} − ${money(preview.cashExpenses)} = ${money(expected)}`);
        const counted = expected - 500;
        await admin.getByLabel('Efectivo contado en la caja ($)').fill(String(counted));
        await admin.getByLabel('Se deja en la caja para mañana ($)').fill('150000');
        check(await visible(admin.locator('.cash-close-form').getByText(`Faltan ${money(500)}`)), 'contó $500 menos: «Faltan $500»');
        await shot(admin, '08b-cierre-antes-de-guardar');
        await admin.getByRole('button', { name: 'Cerrar caja' }).click();
        await admin.getByRole('heading', { name: '¿Cerrar la caja?' }).waitFor();
        await admin.getByRole('button', { name: 'Guardar cierre' }).click();
        check(await visible(admin.getByText(/✓ Caja cerrada/)), 'queda «✓ Caja cerrada»');
        const saved = (await api('/api/cash-closings/preview', { token: adminToken })).closing;
        check(Number(saved?.openingBase) === base && Number(saved?.expectedCash) === expected && Number(saved?.countedCash) === counted,
            `el servidor guarda base ${money(base)}, esperado ${money(expected)} y contado ${money(counted)}`);
        check(Number(saved?.cashDifference) === -500 && Number(saved?.cashLeft) === 150000 && Number(saved?.withdrawn) === counted - 150000,
            `diferencia −$500; se dejan $150.000 para mañana y se retiran ${money(counted - 150000)}`);
        check(await admin.getByRole('button', { name: 'Cerrar caja' }).count() === 0 && await admin.getByRole('button', { name: 'Anotar gasto' }).count() === 0,
            'ya no se puede cerrar otra vez ni anotar gastos hoy');
        const code = await statusOf(api('/api/cash-closings', { method: 'POST', token: adminToken, body: { countedCash: 1000, openingBase: 0 } }));
        check(code === 409, `un segundo cierre el mismo día se rechaza (${code})`);
        check(await visible(admin.locator('.cash-history-row', { hasText: 'Faltan' })), 'el cierre aparece en el historial');
    });

    // ---------------------------------------------------------------
    // Capturas adicionales para el manual de usuario (ACCEPT_MANUAL=1).
    // No forman parte de los escenarios.
    // ---------------------------------------------------------------
    if (process.env.ACCEPT_MANUAL === '1' && SHOTS) {
        const extra = async (name, fn) => {
            try { await fn(); } catch (error) { console.log(`    (captura ${name}: ${error.message.split('\n')[0]})`); }
        };
        await extra('m-login', async () => {
            const fresh = await browser.newContext({ ...devices['Pixel 7'], ignoreHTTPSErrors: INSECURE_TLS });
            const page = await fresh.newPage();
            await page.goto(APP + '/');
            await page.locator('#identifier').waitFor();
            await shot(page, 'm01-iniciar-sesion');
            await fresh.close();
        });
        await extra('m-menu', async () => {
            await goSell(seller);
            await seller.locator('.bottom-nav').getByRole('button', { name: 'Más' }).click();
            await seller.waitForTimeout(400);
            await shot(seller, 'm02-menu-vendedor');
            await seller.keyboard.press('Escape');
        });
        await extra('m-vender', async () => {
            await goSell(seller);
            await shot(seller, 'm03-vender-categorias');
            await addToCart(seller, EMPANADA, 2);
            await addToCart(seller, TINTO);
            await shot(seller, 'm04-carrito');
            await seller.getByRole('button', { name: 'Finalizar venta' }).click();
            await seller.waitForTimeout(300);
            await shot(seller, 'm05-confirmar-venta');
            await seller.getByRole('radio', { name: 'Domicilio', exact: true }).click();
            await seller.getByLabel('Bodega n.°').fill('37');
            await seller.getByRole('radio', { name: 'Nequi', exact: true }).click();
            await shot(seller, 'm06-domicilio-nequi');
            await seller.getByRole('button', { name: 'Volver al carrito' }).click();
            // Vaciar el carrito (si no, al cambiar de pantalla pregunta).
            for (let i = 0; i < 5 && await seller.locator('.pos-cart-row').count() > 0; i++) {
                await seller.locator('.pos-cart-row').first().getByRole('button', { name: 'Quitar', exact: true }).click();
            }
        });
        await extra('m-caja-vendedor', async () => {
            await seller.goto(APP + '/cash');
            await seller.getByRole('heading', { level: 1, name: 'Caja' }).waitFor();
            await seller.waitForTimeout(300);
            await shot(seller, 'm07-caja-vendedor');
        });
        await extra('m-perfil', async () => {
            await seller.goto(APP + '/profile');
            await seller.waitForTimeout(500);
            await shot(seller, 'm08-mi-perfil');
        });
        await extra('m-pantallas-socio', async () => {
            for (const [route, name, wait] of [
                ['/inventory', 'm09-inventario-vencen-pronto', '.inv-row'],
                ['/sales', 'm10-ventas-desglose', '.sales-row'],
                ['/cash', 'm11-caja-cierre', '.cash-section'],
                ['/purchases', 'm12-compras', '.inv-row'],
                ['/products', 'm13-productos', '.inv-row'],
                ['/admin', 'm14-usuarios', 'li'],
            ]) {
                await admin.goto(APP + route);
                await admin.locator(wait).first().waitFor().catch(() => {});
                await admin.waitForTimeout(300);
                await shot(admin, name);
            }
        });
    }

    await browser.close();

    // Robustez general de todo el recorrido.
    current = { id: '99', block: 'General', title: 'Sin errores de JavaScript ni de seguridad de contenido', checks: [] };
    results.push(current);
    console.log(`\n▶ 99. ${current.title}`);
    check(pageErrors.length === 0, `sin errores de JavaScript${pageErrors.length ? `: ${pageErrors[0]}` : ''}`);
    check(cspViolations.length === 0, `sin violaciones de la política de seguridad (CSP)${cspViolations.length ? `: ${cspViolations[0]}` : ''}`);

    // ---------------------------------------------------------------
    const ordered = results.sort((a, b) => a.id.localeCompare(b.id));
    const passed = ordered.filter((r) => r.checks.length && r.checks.every((c) => c.ok));
    const total = ordered.length;
    const checks = ordered.reduce((sum, r) => sum + r.checks.length, 0);
    console.log(`\nRESUMEN: ${passed.length}/${total} escenarios correctos (${checks} comprobaciones)`);
    for (const r of ordered) {
        const ok = r.checks.length && r.checks.every((c) => c.ok);
        console.log(`  ${ok ? '✔' : '✘'} ${r.id}. [${r.block}] ${r.title}`);
    }
    if (SHOTS) fs.writeFileSync(path.join(SHOTS, 'resultado.json'), JSON.stringify(ordered, null, 2));
    console.log(passed.length === total ? '\nRESULTADO: TODO CORRECTO' : '\nRESULTADO: HAY ESCENARIOS CON FALLAS');
    process.exit(passed.length === total ? 0 : 1);
})().catch((error) => {
    console.error('\nERROR:', error);
    process.exit(1);
});
