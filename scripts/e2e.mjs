// Prueba de punta a punta en modo demo. Uso: npm run build && npx vite preview --port 4173 & node scripts/e2e.mjs
import { createRequire } from 'node:module';
// Playwright viene instalado en el entorno; si no, instalalo con: npm i -D playwright
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.BASE ?? 'http://localhost:4173';
const SHOTS = process.env.SHOTS ?? '';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('popup', (p) => p.close().catch(() => {})); // ventana de WhatsApp
const shot = async (name, p = page) => SHOTS && (await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false }));
const vis = (loc) => loc.first().waitFor({ timeout: 5000 }).then(() => true, () => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error('FALLÓ: ' + msg);
  console.log('✓', msg);
};

// 1. Tienda pública (celular)
// Mismo contexto que el panel: en modo demo los datos viven en el localStorage del navegador.
const m = await ctx.newPage();
await m.setViewportSize({ width: 390, height: 844 });
m.on('pageerror', (e) => errors.push(e.message));
m.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
m.on('popup', (p) => p.close().catch(() => {}));
await m.goto(`${BASE}/demo`);
await m.getByRole('heading', { name: 'Tienda Demo' }).waitFor();
await shot('01-tienda-movil', m);
await m.getByRole('button', { name: /Producto con variantes/ }).click();
await m.getByText('Opción B').click();
await m.getByText('Adicional 1').click();
await shot('02-producto', m);
await m.getByRole('button', { name: /Agregar/ }).click();
await m.getByRole('button', { name: /Ver mi pedido/ }).click();
await m.getByRole('button', { name: /Continuar/ }).click();
await m.getByLabel('Nombre').fill('Cliente Prueba');
await m.getByLabel('Teléfono (WhatsApp)').fill('11 5555 4444');
await m.getByLabel('Dirección').fill('Av. Siempreviva 742');
await shot('03-checkout', m);
await m.getByRole('button', { name: /Hacer pedido/ }).click();
await m.getByRole('heading', { name: /Pedido #\d+ listo/ }).waitFor();
const href = await m.getByRole('link', { name: 'Enviar pedido por WhatsApp' }).getAttribute('href');
const msg = decodeURIComponent(href.split('text=')[1]).replace(/\u00a0/g, ' ');
ok(msg.includes('Producto con variantes') && msg.includes('Opción B') && msg.includes('$ 17.500'), 'el mensaje de WhatsApp sale armado con el total correcto (15.000 + 2.000 + 500)');
await shot('04-confirmado', m);
const orderNum = (await m.getByRole('heading', { name: /Pedido #/ }).textContent()).match(/#(\d+)/)[1];

// 2. Comercio suspendido no se ve
await m.goto(`${BASE}/vencido-demo`);
ok(await vis(m.getByText('temporalmente no disponible')), 'tienda vencida muestra "temporalmente no disponible"');

// 3. Panel del comercio: el pedido aparece en tiempo real
await page.goto(`${BASE}/login`);
await page.getByRole('button', { name: 'Entrar como comercio (Tienda Demo)' }).click();
await page.getByRole('heading', { name: /Hola, Tienda Demo/ }).waitFor();
ok(await vis(page.getByText('Abierta ahora')), 'el inicio del comercio muestra si la tienda está abierta');
await shot('04b-inicio-comercio');
await page.locator('.bo-nav').getByRole('link', { name: /Pedidos/ }).click();
await page.getByRole('heading', { name: 'Pedidos' }).waitFor();
ok(await vis(page.getByText(`#${orderNum}`)), `el pedido #${orderNum} aparece en el panel`);
await shot('05-panel-pedidos');
const card = page.locator('.kcard', { hasText: `#${orderNum}` });
await card.getByRole('button', { name: /Aceptado/ }).click();
await page.locator('.notify-card').waitFor();
ok(await vis(page.locator('.notify-card').getByText(/Cliente/)), 'al aceptar aparece el aviso de WhatsApp para el cliente');
await page.locator('.notify-card').getByRole('button', { name: 'Cerrar' }).click();
// Arrastrar la tarjeta a "En preparación"
await card.dragTo(page.locator('.kcol').filter({ has: page.locator('header', { hasText: 'En preparación' }) }));
ok(await vis(page.locator('.kcol').filter({ has: page.locator('header', { hasText: 'En preparación' }) }).locator('.kcard', { hasText: `#${orderNum}` })), 'arrastrar una tarjeta la mueve de columna');
await page.locator('.notify-card').getByRole('button', { name: 'Cerrar' }).click();
const card2 = page.locator('.kcard', { hasText: `#${orderNum}` });
await card2.getByRole('button', { name: /Ver pedido/ }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Aceptado', exact: true }).click();
await page.keyboard.press('Escape');
await page.getByRole('dialog').waitFor({ state: 'detached' });
await page.locator('.notify-card').getByRole('button', { name: 'Cerrar' }).click();
await card2.getByRole('button', { name: /Ver pedido/ }).click();
await page.getByRole('dialog').getByText('Av. Siempreviva 742').waitFor();
ok(true, 'el detalle del pedido se abre con todos los datos');
await shot('06b-detalle-pedido');
await page.keyboard.press('Escape');
await page.getByRole('dialog').waitFor({ state: 'detached' });
await shot('06-aviso');

// Seguimiento público
const token = await page.evaluate((n) => JSON.parse(localStorage.getItem('pp_demo_db_v5')).orders.find((o) => String(o.number) === n && o.customerName === 'Cliente Prueba').trackingToken, orderNum);
await m.goto(`${BASE}/demo/pedido/${token}`);
ok(await vis(m.locator('.tp-step.current').getByText('Aceptado')), 'la página de seguimiento muestra "Aceptado"');
await shot('07-seguimiento', m);

// Cambiar precio desde el panel
await page.getByRole('link', { name: /Menú y precios/ }).click();
const priceInput = page.locator('tr', { hasText: 'Producto de ejemplo' }).getByLabel('Precio');
await priceInput.fill('12345');
await priceInput.press('Enter');
await page.waitForTimeout(300);
await shot('08-productos');
await m.goto(`${BASE}/demo`);
await m.getByRole('button', { name: 'Volver a la tienda' }).click(); // la confirmación del pedido queda visible un rato
ok(await vis(m.getByText(/12\.345/)), 'el precio editado se ve en la tienda');

await page.getByRole('link', { name: /Horarios y datos/ }).click();
await shot('09-mi-tienda');
await page.getByRole('link', { name: /Apariencia/ }).click();
await page.waitForTimeout(500);
await shot('10-apariencia');
await page.getByRole('button', { name: 'Salir' }).click();

// 4. Administrador
await page.getByRole('button', { name: 'Entrar como administrador' }).click();
await page.getByRole('heading', { name: 'Para vos hoy' }).waitFor();
await shot('11-admin-resumen');
await page.locator('.bo-nav').getByRole('link', { name: 'Clientes' }).click();
await page.getByRole('heading', { name: 'Clientes' }).waitFor();
await shot('12-admin-clientes');

// Registrar pago al suspendido → se reactiva
await page.getByRole('row', { name: /Comercio Vencido/ }).click();
await page.getByRole('button', { name: 'Registrar pago' }).click();
await page.getByRole('dialog').getByRole('button', { name: /Registrar \$/ }).click();
await page.waitForTimeout(300);
ok(await vis(page.locator('.bo-head .badge', { hasText: 'Activo' })), 'al registrar el pago el comercio pasa a Activo');
await shot('13-admin-detalle');
await m.goto(`${BASE}/vencido-demo`);
ok(await vis(m.getByRole('heading', { name: 'Comercio Vencido' })), 'la tienda vuelve a verse sola');

// Alta de cliente nuevo desde plantilla
await page.goto(`${BASE}/admin/comercios/nuevo`);
await page.getByText('Gastronomía', { exact: true }).click();
await page.getByLabel('Nombre').fill('Rotisería Don Pepe');
await page.getByLabel('WhatsApp que recibe pedidos').fill('5491122223333');
await page.getByLabel('Email').fill('pepe@test.com');
await shot('14-admin-nuevo');
await page.getByRole('button', { name: 'Crear cliente' }).click();
await page.getByRole('heading', { name: 'Rotisería Don Pepe' }).waitFor();
ok(await vis(page.getByText('Cliente creado')), 'cliente nuevo creado desde plantilla');
await page.getByRole('button', { name: 'Catálogo' }).click();
await page.locator('textarea').fill('Categoría\tProducto\tDescripción\tPrecio\nPollos\tPollo entero\tCon papas\t$ 14.500\nPollos\tMedio pollo\t\t8.000');
await page.getByRole('button', { name: /Importar 2 productos/ }).click();
await page.waitForTimeout(300);
await m.goto(`${BASE}/rotiseria-don-pepe`);
ok(await vis(m.getByText('Pollo entero')) && (await vis(m.getByText(/14\.500/))), 'la tienda nueva muestra el catálogo importado');
await shot('15-tienda-nueva', m);

// Entrar al panel del cliente como admin
await page.getByRole('link', { name: 'Entrar a su panel' }).click();
ok(await vis(page.getByText('como administrador')), 'el admin entra al panel del cliente para dar soporte');

await shot('16-admin-panel-cliente');

// 5. Plan Básico: el tablero muestra la invitación a Premium
await page.getByRole('button', { name: 'Salir' }).click();
await page.goto(`${BASE}/login`);
await page.getByLabel('Email').fill('ropa@demo.com');
await page.getByLabel('Contraseña').fill('demo1234');
await page.getByRole('button', { name: /^Ingresar/ }).click();
await page.waitForURL(/\/panel/);
await page.locator('.bo-nav').getByRole('link', { name: /Pedidos/ }).click();
ok(await vis(page.getByText('es parte de Premium')), 'un comercio Básico ve la invitación a Premium en vez del tablero');
await page.getByRole('link', { name: /Plan y pago/ }).click();
ok(await vis(page.getByText('Plan actual')), 'la página de membresía del comercio carga');
await shot('17-membresia-comercio');

// 6. Sin desbordes horizontales en celular
const phonePage = await ctx.newPage();
await phonePage.setViewportSize({ width: 390, height: 844 });
phonePage.on('pageerror', (e) => errors.push(e.message));
for (const path of ['/', '/demo', '/pizzeria-demo', '/login', '/panel', '/panel/productos', '/panel/plan', '/admin', '/admin/comercios']) {
  await phonePage.goto(`${BASE}${path}`);
  await phonePage.waitForTimeout(700);
  const w = await phonePage.evaluate(() => document.documentElement.scrollWidth);
  ok(w <= 390, `sin scroll horizontal en ${path} (ancho ${w})`);
}
await phonePage.goto(`${BASE}/admin`);
await phonePage.waitForTimeout(600);
await shot('18-admin-movil', phonePage);

ok(errors.length === 0, `sin errores en la consola${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close();
console.log('\nTODAS LAS PRUEBAS E2E PASARON');
