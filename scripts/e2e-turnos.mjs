// Turnos, carrito y promociones en la tienda, "Volver a Geskko", agenda y modo comercio (modo demo).
// Uso: npm run build:demo && (npx vite preview --port 4173 &) && node scripts/e2e-turnos.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.BASE ?? 'http://localhost:4173';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const m = await ctx.newPage();
const errors = [];
const watch = (p) => {
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (x) => x.type() === 'error' && errors.push(x.text()));
  p.on('popup', (x) => x.close().catch(() => {}));
};
watch(m);
const vis = (loc, timeout = 7000) => loc.first().waitFor({ timeout }).then(() => true, () => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error('FALLÓ: ' + msg);
  console.log('✓', msg);
};
const db = (p = m) => p.evaluate(() => JSON.parse(localStorage.getItem('pp_demo_db_v6')));

await m.goto(`${BASE}/`);
await m.evaluate(() => localStorage.clear());

// ---------- Página principal → tienda de ejemplo → volver ----------
await m.goto(`${BASE}/`);
await m.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await m.getByRole('link', { name: /Probar la tienda de ejemplo/ }).first().click();
await m.getByRole('heading', { name: 'Fuego Pizzería' }).waitFor();
ok(await m.evaluate(() => window.scrollY) === 0, 'la tienda abre arriba de todo');
ok(await vis(m.getByRole('button', { name: /Volver a Geskko/ })), 'desde la página principal aparece "Volver a Geskko"');
await m.getByRole('button', { name: /Volver a Geskko/ }).click();
ok(await vis(m.getByRole('heading', { name: /Gestioná tus pedidos/ })), '"Volver a Geskko" regresa a la página principal');
await m.goto(`${BASE}/pizzeria-demo`);
ok(!(await m.getByRole('button', { name: /Volver a Geskko/ }).count()), 'entrando directo por el link no aparece el botón');

// ---------- Datos clave arriba y barra de búsqueda/carrito ----------
ok(await vis(m.locator('a.store-chip', { hasText: 'Av. Corrientes 1234' })), 'la cabecera muestra la dirección (abre el mapa)');
ok(!(await m.locator('.store-chip', { hasText: /Alias|\+54 9/ }).count()), 'el WhatsApp y el alias no se muestran si el comercio no los prende');
const tools = await m.locator('.store-tools').boundingBox();
const tabs = await m.locator('.cat-tabs').boundingBox();
ok(tools && tabs && tools.y + tools.height <= tabs.y + 1, 'el buscador y el carrito están en otra fila, no encima de las categorías');

// ---------- Promos: tachado y subtotal al sumar cantidad ----------
await m.getByRole('button', { name: 'Carrito vacío' }).click();
ok(await vis(m.getByText(/Todavía no agregaste nada/)), 'el carrito vacío se puede abrir y lo explica');
await m.keyboard.press('Escape');
await m.locator('.p-card').filter({ has: m.getByText('Muzzarella', { exact: true }) }).click();
const add = m.getByRole('button', { name: /Agregar/ });
ok(!(await add.locator('s').count()), 'con 1 unidad no hay descuento del 2x1');
await m.getByRole('button', { name: 'Más' }).click();
ok(await vis(add.locator('s.btn-old')), 'con 2 unidades muestra el precio tachado');
const addTxt = (await add.innerText()).replace(/\s/g, ' ');
ok(/19\.000.*9\.500/.test(addTxt), `y el subtotal con descuento (${addTxt})`);
ok(await vis(m.getByText(/Ahorrás \$\s?9\.500/)), 'dice cuánto ahorra');
await add.click();
ok(await vis(m.getByRole('button', { name: /Carrito: 2 productos/ })), 'el botón de carrito muestra la cantidad');
await m.getByRole('button', { name: /Carrito: 2 productos/ }).click();
ok(await vis(m.getByRole('dialog').getByText('2x1 en Muzzarella')), 'el carrito abre con el pedido armado y la promo');
await m.keyboard.press('Escape');

// ---------- Turnos ----------
await m.goto(`${BASE}/barberia-demo`);
await m.getByRole('heading', { name: 'Barbería Navaja' }).waitFor();
ok(await vis(m.getByText('Turnos online')), 'la barbería muestra "Turnos online"');
ok(await vis(m.locator('.p-dur', { hasText: '1 h' })), 'cada servicio muestra su duración');
await m.getByText('Corte y barba').first().click();
await m.getByRole('button', { name: /Agregar/ }).click();
await m.locator('.cart-bar button').click();
await m.getByRole('button', { name: /Finalizar pedido|Elegir día y horario/ }).click();
ok(await vis(m.getByText('Elegí tu turno')), 'el paso 2 pide día y horario');
await m.locator('.day-pick button').nth(1).click();
await m.locator('.slot-chips button').first().waitFor();
const before = await m.locator('.slot-chips button').allInnerTexts();
ok(!before.includes('11:00') && !before.includes('10:30'), `los horarios ocupados no aparecen (${before.join(' ')})`);
const pick = before[0];
await m.locator('.slot-chips button').first().click();
await m.getByLabel('Nombre').fill('Cliente Turno');
await m.getByLabel('Teléfono (WhatsApp)').fill('11 4444 3333');
await m.getByRole('button', { name: /Reservar turno/ }).click();
await m.getByRole('heading', { name: /Turno #\d+ reservado/ }).waitFor();
const wa = decodeURIComponent((await m.getByRole('link', { name: /Enviar reserva por WhatsApp/ }).getAttribute('href')).split('text=')[1]);
ok(new RegExp(`Turno #\\d+.*\\n📅 .*${pick} a `).test(wa), 'el WhatsApp trae el turno con día y horario');
const booked = (await db()).orders.find((o) => o.customerName === 'Cliente Turno');
ok(booked.appointmentAt && booked.appointmentMin === 60, 'el turno se guarda con su duración (60 min)');

// El mismo horario ya no se ofrece
await m.getByRole('button', { name: 'Volver a la tienda' }).click();
await m.getByText('Corte y barba').first().click();
await m.getByRole('button', { name: /Agregar/ }).click();
await m.locator('.cart-bar button').click();
await m.getByRole('button', { name: /Finalizar pedido|Elegir día y horario/ }).click();
await m.locator('.day-pick button').nth(1).click();
await m.locator('.slot-chips button').first().waitFor();
ok(!(await m.locator('.slot-chips button').allInnerTexts()).includes(pick), 'el horario reservado desaparece para el próximo cliente');
await m.keyboard.press('Escape');

// ---------- Panel: agenda y cancelar ----------
const page = await ctx.newPage();
watch(page);
await page.setViewportSize({ width: 1280, height: 860 });
await page.goto(`${BASE}/login`);
await page.locator('input[type=email]').fill('barberia@demo.com');
await page.locator('input[type=password]').fill('demo1234');
await page.getByRole('button', { name: /Ingresar/ }).click();
await page.waitForURL(/\/panel/);
await page.locator('.bo-nav').getByRole('link', { name: 'Agenda de turnos' }).click();
const row = page.locator('.agenda-row', { hasText: 'Cliente Turno' });
ok(await vis(row), 'el turno aparece en la agenda');
await row.getByRole('button', { name: 'Cancelar turno' }).click();
await page.getByRole('button', { name: 'Cancelar turno' }).last().click();
ok(await vis(row.getByText('Cancelado')), 'se puede cancelar un turno');
ok((await db(page)).orders.find((o) => o.customerName === 'Cliente Turno').status === 'cancelled', 'queda cancelado');
await page.locator('.bo-nav').getByRole('link', { name: 'Servicios y precios' }).click();
await page.getByText('Corte y barba').first().click();
ok(await vis(page.getByText('Duración del turno')), 'cada servicio tiene su duración en el editor');
await page.keyboard.press('Escape');
await page.locator('.bo-nav').getByRole('link', { name: 'Horarios y datos' }).click();
ok(await vis(page.getByRole('heading', { name: 'Turnos' })), 'Horarios y datos tiene la sección de turnos');
ok(await vis(page.getByRole('heading', { name: 'Datos de la cabecera' })), 'y los interruptores de los datos de la cabecera');

// Interruptor abrir/cerrar en la barra de arriba
const sw = page.locator('.bo-top .open-switch');
ok(await vis(sw), 'el interruptor de abrir/cerrar está siempre arriba');

// ---------- Modo comercio (administrador) ----------
await page.getByRole('button', { name: 'Salir' }).click();
await page.waitForURL(/\/login/);
await page.getByRole('button', { name: /administrador/ }).click();
await page.getByRole('heading', { name: 'Para vos hoy' }).waitFor();
const bb = (await db(page)).businesses.find((x) => x.slug === 'barberia-demo');
await page.goto(`${BASE}/admin/comercios/${bb.id}`);
await page.getByRole('link', { name: 'Ver como el comercio' }).click();
ok(await vis(page.locator('.owner-view-chip')), 'el modo comercio muestra el aviso para salir');
ok(!(await page.getByText('como administrador').count()), 'en modo comercio no aparecen los avisos de administrador');
ok(!(await page.getByRole('link', { name: /Volver al panel de control/ }).count()), 'ni el botón del administrador');
await page.locator('.owner-view-chip').getByRole('button', { name: /Salir/ }).click();
ok(await vis(page.getByText('como administrador')), 'al salir vuelve la vista de administrador');

ok(errors.length === 0, `sin errores en la consola${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close();
console.log('\nPRUEBAS DE TURNOS Y TIENDA PASARON');
