// Prueba de punta a punta en modo demo. Uso: npm run build && npx vite preview --port 4173 & node scripts/e2e.mjs
import { createRequire } from 'node:module';
// Playwright viene instalado en el entorno; si no, instalalo con: npm i -D playwright
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.BASE ?? 'http://localhost:4173';
const SHOTS = process.env.SHOTS ?? '';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.error('ERROR DE PÁGINA:', e.message));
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
m.on('pageerror', (e) => console.error('ERROR DE PÁGINA (móvil):', e.message));
m.on('popup', (p) => p.close().catch(() => {}));
await m.goto(`${BASE}/demo`);
await m.getByRole('heading', { name: 'Tienda Demo' }).waitFor();
await shot('01-tienda-movil', m);
await m.getByRole('button', { name: /Producto con variantes/ }).click();
await m.getByText('Opción B').click();
await m.getByText('Adicional 1').click();
await shot('02-producto', m);
await m.getByRole('button', { name: /Agregar/ }).click();
await m.getByRole('button', { name: /Ver pedido/ }).click();
await m.getByLabel('Nombre').fill('Cliente Prueba');
await m.getByLabel('Teléfono (WhatsApp)').fill('11 5555 4444');
await m.getByLabel('Dirección').fill('Av. Siempreviva 742');
await shot('03-checkout', m);
await m.getByRole('button', { name: /por WhatsApp/ }).click();
await m.getByRole('heading', { name: /Pedido #\d+ registrado/ }).waitFor();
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
await page.getByRole('heading', { name: 'Pedidos' }).waitFor();
ok(await vis(page.getByText(`#${orderNum}`)), `el pedido #${orderNum} aparece en el panel`);
await shot('05-panel-pedidos');
const card = page.locator('.kcard', { hasText: `#${orderNum}` });
await card.getByRole('button', { name: /Aceptado/ }).click();
await page.locator('.notify-bar').waitFor();
ok(await vis(page.locator('.notify-bar').getByText(/Cliente/)), 'al aceptar aparece el aviso de WhatsApp para el cliente');
await shot('06-aviso');

// Seguimiento público
const token = await page.evaluate((n) => JSON.parse(localStorage.getItem('pp_demo_db_v1')).orders.find((o) => String(o.number) === n && o.customerName === 'Cliente Prueba').trackingToken, orderNum);
await m.goto(`${BASE}/demo/pedido/${token}`);
ok(await vis(m.locator('.track-step.current').getByText('Aceptado')), 'la página de seguimiento muestra "Aceptado"');
await shot('07-seguimiento', m);

// Cambiar precio desde el panel
await page.getByRole('link', { name: /Productos/ }).click();
const priceInput = page.locator('tr', { hasText: 'Producto de ejemplo' }).getByLabel('Precio');
await priceInput.fill('12345');
await priceInput.press('Enter');
await page.waitForTimeout(300);
await shot('08-productos');
await m.goto(`${BASE}/demo`);
await m.getByRole('button', { name: 'Volver a la tienda' }).click(); // la confirmación del pedido queda visible un rato
ok(await vis(m.getByText(/12\.345/)), 'el precio editado se ve en la tienda');

await page.getByRole('link', { name: /Mi tienda/ }).click();
await shot('09-mi-tienda');
await page.getByRole('link', { name: /Apariencia/ }).click();
await page.waitForTimeout(500);
await shot('10-apariencia');
await page.getByRole('button', { name: 'Salir' }).click();

// 4. Administrador
await page.getByRole('button', { name: 'Entrar como administrador' }).click();
await page.getByRole('heading', { name: 'Resumen' }).waitFor();
await shot('11-admin-resumen');
await page.getByRole('link', { name: /Clientes/ }).click();
await page.getByRole('heading', { name: 'Clientes' }).waitFor();
await shot('12-admin-clientes');

// Registrar pago al suspendido → se reactiva
await page.getByRole('row', { name: /Comercio Vencido/ }).click();
await page.getByRole('button', { name: 'Registrar pago' }).click();
await page.getByRole('button', { name: /Registrar \$/ }).click();
await page.waitForTimeout(300);
ok(await vis(page.locator('.bo-head .badge', { hasText: 'Activo' })), 'al registrar el pago el comercio pasa a Activo');
await shot('13-admin-detalle');
await m.goto(`${BASE}/vencido-demo`);
ok(await vis(m.getByRole('heading', { name: 'Comercio Vencido' })), 'la tienda vuelve a verse sola');

// Alta de cliente nuevo desde plantilla
await page.getByRole('link', { name: /Nuevo cliente/ }).first().click();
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

await browser.close();
console.log('\nTODAS LAS PRUEBAS E2E PASARON');
