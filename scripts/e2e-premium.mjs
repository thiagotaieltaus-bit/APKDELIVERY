// Pruebas de las funciones Premium (modo demo): promociones, stock, tablero (reloj, colores, reordenar, borrar),
// cocina, Excel de ventas, abrir fuera de horario, Instagram en la tienda y prueba de Premium de 7 días.
// Uso: npm run build:demo && (npx vite preview --port 4173 &) && node scripts/e2e-premium.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.BASE ?? 'http://localhost:4173';
const SHOTS = process.env.SHOTS ?? '';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
const watch = (p) => {
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  p.on('popup', (x) => x.close().catch(() => {}));
};
watch(page);
const shot = async (name, p = page) => SHOTS && (await p.waitForTimeout(700), await p.screenshot({ path: `${SHOTS}/${name}.png` }));
const vis = (loc, timeout = 7000) => loc.first().waitFor({ timeout }).then(() => true, () => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error('FALLÓ: ' + msg);
  console.log('✓', msg);
};
const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('pp_demo_db_v6')));
const setDb = (fn) => page.evaluate((src) => {
  const d = JSON.parse(localStorage.getItem('pp_demo_db_v6'));
  new Function('d', src)(d);
  localStorage.setItem('pp_demo_db_v6', JSON.stringify(d));
}, fn);
const pizza = async () => (await db()).businesses.find((b) => b.slug === 'pizzeria-demo');

await page.goto(`${BASE}/`);
await page.evaluate(() => localStorage.clear());

// ---------- Tienda: promociones e Instagram ----------
const m = await ctx.newPage();
watch(m);
await m.setViewportSize({ width: 390, height: 844 });
await m.goto(`${BASE}/pizzeria-demo`);
await m.getByRole('heading', { name: 'Fuego Pizzería' }).waitFor();
ok(await vis(m.locator('.promo-pill', { hasText: '2x1 en Muzzarella' })), 'la tienda muestra las promociones activas');
const ig = await m.locator('a.store-chip.ig').getAttribute('href');
ok(ig === 'https://instagram.com/fuegopizzeria' || ig === 'https://www.instagram.com/fuegopizzeria/', `el Instagram de la cabecera lleva al perfil (${ig})`);
await m.locator('.p-card').filter({ has: m.getByText('Muzzarella', { exact: true }) }).click();
await m.getByRole('button', { name: 'Más' }).click();
await m.getByRole('button', { name: /Agregar/ }).click();
await m.getByRole('button', { name: /Ver mi pedido/ }).click();
ok(await vis(m.getByText('2x1 en Muzzarella').last()), 'el carrito aplica el 2x1');
await shot('x1-carrito-2x1', m);
await m.getByRole('button', { name: /Finalizar pedido|Elegir día y horario/ }).click();
await m.getByLabel('Nombre').fill('Prueba Promo');
await m.getByLabel('Dirección').fill('Mitre 100').catch(() => {});
await m.getByRole('button', { name: /Hacer pedido/ }).click();
await m.getByRole('heading', { name: /Pedido #\d+ listo/ }).waitFor();
const href = await m.getByRole('link', { name: 'Enviar pedido por WhatsApp' }).getAttribute('href');
const msg = decodeURIComponent(href.split('text=')[1]).replace(/ /g, ' ');
ok(/Promo 2x1 en Muzzarella: -\$ 9\.500/.test(msg), 'el mensaje de WhatsApp detalla el descuento del 2x1');
const promoOrder = (await db()).orders.find((o) => o.customerName === 'Prueba Promo');
ok(promoOrder.discount === 9500 && promoOrder.subtotal === 19000, 'el pedido guarda el descuento (19.000 − 9.500)');

// ---------- Panel de la pizzería ----------
await page.goto(`${BASE}/login`);
await page.locator('input[type=email]').fill('pizzeria@demo.com');
await page.locator('input[type=password]').fill('demo1234');
await page.getByRole('button', { name: /Ingresar/ }).click();
await page.getByRole('heading', { name: /Hola, Fuego Pizzería/ }).waitFor();

// Promoción nueva desde el panel: 20 % en bebidas
await page.goto(`${BASE}/panel/promociones`);
await page.getByRole('button', { name: /Nueva promoción/ }).first().click();
await page.locator('.kind-card', { hasText: '% en productos' }).click();
await page.getByLabel('Nombre (lo ve el cliente)').fill('20 % en bebidas');
await page.getByRole('tab', { name: 'Elegir productos o categorías' }).click();
await page.locator('label.pick.cat', { hasText: 'Bebidas' }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Guardar cambios' }).click();
ok(await vis(page.locator('.promo-card', { hasText: '20 % en bebidas' })), 'se crea una promoción de % en una categoría');
await shot('x2-promociones');
await m.goto(`${BASE}/pizzeria-demo`);
await m.getByRole('button', { name: 'Volver a la tienda' }).click();
ok(await vis(m.locator('.p-card', { hasText: 'Cerveza 1 L' }).locator('s, .promo-tag, .p-promo')), 'la tienda marca el descuento en el producto');

// Stock por unidades: Gaseosa a 0 → Agotado
await page.goto(`${BASE}/panel/productos`);
const stock = page.locator('tr', { hasText: 'Gaseosa 1,5 L' }).getByLabel('Unidades en stock');
await stock.fill('0');
await stock.blur();
await page.waitForTimeout(600);
ok((await pizza()) && (await db()).products.find((p) => p.name === 'Gaseosa 1,5 L').stock === 0, 'el stock se guarda desde la lista');
await m.goto(`${BASE}/pizzeria-demo`);
ok(await vis(m.locator('.p-card', { hasText: 'Gaseosa 1,5 L' }).getByText('Agotado')), 'sin unidades, la tienda muestra "Agotado"');
await stock.fill('2');
await stock.blur();
await page.waitForTimeout(600);
await m.goto(`${BASE}/pizzeria-demo`);
ok(await vis(m.locator('.p-card', { hasText: 'Gaseosa 1,5 L' }).getByText(/Quedan 2/)), 'con pocas unidades muestra "¡Quedan 2!"');

// Tablero: reloj, colores, reordenar, borrar
await page.goto(`${BASE}/panel/pedidos`);
ok(await vis(page.locator('.live-clock')), 'el tablero muestra un reloj');
ok(await vis(page.locator('.oc-wait').first()), 'cada pedido muestra el tiempo que lleva esperando');
ok((await page.locator('.ob-head').count()) === 4, 'el tablero tiene los 4 pasos: nuevo, aceptado, en camino y entregado');
ok(!(await page.getByText('Demora objetivo').count()), 'sin "demora objetivo"');
const dbNow = await db();
const pzId = dbNow.businesses.find((b) => b.slug === 'pizzeria-demo').id;
const news = dbNow.orders.filter((o) => o.businessId === pzId && o.status === 'new').sort((a, c) => a.createdAt.localeCompare(c.createdAt));
const firstCard = await page.locator('[data-col="new"] .oc').first().getByRole('button', { name: /^Ver pedido/ }).getAttribute('aria-label');
ok(firstCard === `Ver pedido ${news[0].number}`, 'los pedidos que llegan primero quedan arriba (los nuevos se suman abajo)');
const paid0 = await page.locator('.paid-toggle').first().getAttribute('aria-pressed');
await page.locator('.paid-toggle').first().click();
await page.waitForTimeout(400);
ok((await page.locator('.paid-toggle').first().getAttribute('aria-pressed')) !== paid0, 'la casilla "Cobrado" se tilda con un toque');
await shot('x3-tablero');

const count0 = (await db()).orders.length;
await page.getByRole('button', { name: /^Ver pedido/ }).first().click();
ok(await vis(page.getByText('Mensajes rápidos por WhatsApp')), 'el detalle trae mensajes rápidos de WhatsApp');
await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
await page.getByRole('alertdialog').or(page.getByRole('dialog').last()).getByRole('button', { name: /Eliminar/ }).last().click();
await page.waitForTimeout(600);
ok((await db()).orders.length === count0 - 1, 'se puede eliminar un pedido');

await page.getByRole('tab', { name: 'Cocina' }).click();
ok(await vis(page.locator('.kitchen-card').first()), 'la vista Cocina suma lo que hay que preparar');
await shot('x4-cocina');

// Ventas: Excel
await page.goto(`${BASE}/panel/ventas`);
await page.getByRole('button', { name: '30 días', exact: true }).click();
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Descargar Excel/ }).click()]);
const file = await dl.path();
const bytes = readFileSync(file);
ok(dl.suggestedFilename().endsWith('.xlsx') && bytes[0] === 0x50 && bytes[1] === 0x4b, `se descarga un Excel (${dl.suggestedFilename()})`);
const txt = bytes.toString('latin1');
ok(['Resumen', 'Pedidos', 'Productos', 'Medios de pago'].every((s) => txt.includes(s)), 'el Excel trae las hojas de resumen, pedidos, productos y medios de pago');
await page.getByRole('button', { name: 'Elegir fechas' }).click();
ok(await vis(page.locator('.range-dates input[type=date]')), 'se pueden elegir fechas desde y hasta');
await shot('x5-ventas');

// Abrir fuera de horario
await setDb(`const b = d.businesses.find((x) => x.slug === 'pizzeria-demo'); b.settings.useHours = true; for (const k of Object.keys(b.settings.hours)) b.settings.hours[k] = { open: false, ranges: [] };`);
await page.goto(`${BASE}/panel`);
await page.getByRole('button', { name: 'Abrir ahora' }).first().click();
await page.getByRole('dialog').getByRole('button', { name: 'Abrir ahora' }).click();
ok(await vis(page.getByText('Abierta ahora')), 'el comercio puede abrir la tienda fuera de horario');
await m.goto(`${BASE}/pizzeria-demo`);
ok(await vis(m.getByText('Abierto', { exact: true })), 'la tienda queda abierta para los clientes');

// ---------- Prueba de Premium de 7 días ----------
await page.getByRole('button', { name: 'Salir' }).click();
await page.waitForURL(/\/login/);
await page.getByRole('button', { name: /administrador/ }).click();
await page.getByRole('heading', { name: 'Para vos hoy' }).waitFor();
await page.goto(`${BASE}/admin/comercios/nuevo`);
await page.getByLabel('Nombre').fill('Kiosco Prueba');
await page.locator('select').filter({ hasText: 'Básico' }).first().selectOption({ label: /Básico/ }).catch(() => {});
await page.getByRole('button', { name: 'Crear cliente' }).click();
await page.waitForURL(/\/admin\/comercios\/[^/]+$/);
const kiosco = (await db()).businesses.find((b) => b.name === 'Kiosco Prueba');
ok(kiosco.plan === 'premium' || (kiosco.premiumUntil && kiosco.premiumUntil >= new Date().toISOString().slice(0, 10)), `el cliente Básico nuevo arranca con la prueba Premium (hasta ${kiosco.premiumUntil})`);
if (kiosco.plan === 'basic') {
  ok(await vis(page.getByText(/Prueba de Premium/)), 'la ficha del cliente muestra la prueba');
  await page.getByRole('button', { name: 'Terminar prueba' }).click();
  await page.waitForTimeout(500);
  const k2 = (await db()).businesses.find((b) => b.name === 'Kiosco Prueba');
  ok(k2.premiumUntil < new Date().toISOString().slice(0, 10), 'el administrador puede terminar la prueba');
}

ok(errors.length === 0, `sin errores en la consola${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close();
console.log('\nPRUEBAS PREMIUM PASARON');
