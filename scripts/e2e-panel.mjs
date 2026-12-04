// Pruebas del panel (modo demo): inicio del comercio, cierres con motivo, feriados, guardado parcial,
// pendientes críticos, avisos de cambios sin guardar, productos, navegación, sesión de 24 h y errores.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.BASE ?? 'http://localhost:4173';
const SHOTS = process.env.SHOTS ?? '';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const shot = async (name, p = page) => SHOTS && (await p.waitForTimeout(700), await p.screenshot({ path: `${SHOTS}/${name}.png` }));
const vis = (loc, timeout = 7000) => loc.first().waitFor({ timeout }).then(() => true, () => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error('FALLÓ: ' + msg);
  console.log('✓', msg);
};
const dialog = () => page.getByRole('dialog');
const nav = (name) => page.locator('.bo-nav').getByRole('link', { name });

ok((await (await ctx.newPage()).goto(`${BASE}/`).then((r) => r.text())).includes('content="only light"'), 'la página pide siempre el diseño claro original');

// Inicio del comercio
await page.goto(`${BASE}/login`);
await page.getByRole('button', { name: /comercio/ }).click();
await page.getByRole('heading', { name: /Hola, Tienda Demo/ }).waitFor();
ok(await vis(page.getByText('Abierta ahora')), 'el inicio muestra "Abierta ahora"');
ok(await vis(page.locator('.facts').getByText('WhatsApp que recibe pedidos')), 'el inicio resume los datos del local');
ok(await vis(page.locator('.wp-side iframe')), 'el inicio muestra el celular con la tienda');

// Cerrar hoy con motivo
await page.getByRole('button', { name: 'Cerrar la tienda hoy' }).first().click();
await dialog().getByLabel('Motivo (opcional, lo ve el cliente)').fill('Inventario');
await dialog().getByRole('button', { name: 'Cerrar por hoy' }).click();
ok(await vis(page.getByText('Cerrada ahora')), 'cerrar hoy cambia el estado a "Cerrada ahora"');
ok(await vis(page.getByText(/Hoy no atendés: Inventario/)), 'el inicio muestra el motivo');
const store = await ctx.newPage();
await store.goto(`${BASE}/demo`);
ok(await vis(store.getByText('Hoy no atendemos: Inventario.')), 'la tienda le muestra el motivo al cliente');
await shot('p1-cerrado', store);
await page.getByRole('button', { name: 'Volver a abrir hoy' }).first().click();
ok(await vis(page.getByText('Abierta ahora')), 'volver a abrir');

// Feriado cargado y cambios sin guardar
await nav('Horarios y datos').click();
await page.getByRole('button', { name: 'Agregar día cerrado' }).click();
const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });
await page.locator('.closure-row input[type=date]').fill(tomorrow);
await page.getByLabel('Motivo').fill('Feriado de prueba');
await nav('Menú y precios').click();
ok(await vis(dialog().getByText('Tenés cambios sin guardar')), 'al salir con cambios pide confirmar');
await shot('p2-sin-guardar');
await dialog().getByRole('button', { name: 'Seguir editando' }).click();
ok(await vis(page.getByRole('heading', { name: 'Horarios y datos' })), '"Seguir editando" se queda en la pantalla');
await page.getByRole('button', { name: 'Guardar cambios' }).click();
await page.getByRole('button', { name: 'Todo guardado' }).waitFor();
ok((await page.evaluate(() => JSON.parse(localStorage.getItem('pp_demo_db_v6')).businesses.find((b) => b.slug === 'demo').whatsapp)) === '5491100000000', 'y se guarda en el formato de WhatsApp (549 + número)');
await nav('Inicio').click();
ok(await vis(page.getByText('Feriado de prueba')), 'el feriado aparece en "Próximos días cerrados"');

// Guardado parcial: sin WhatsApp se guarda igual y queda como pendiente crítico
await nav('Horarios y datos').click();
await page.getByLabel('WhatsApp que recibe los pedidos').fill('');
await page.getByRole('button', { name: 'Guardar cambios' }).click();
ok(await vis(page.getByText('Guardado. Revisá el WhatsApp: sin un número válido no te llegan los pedidos')), 'se puede guardar a medias (sin WhatsApp)');
ok(await vis(page.locator('.bo-nav .count-bubble.warn')), 'el menú marca los pendientes en Inicio (sin carteles en las demás pantallas)');
ok(!(await page.locator('.alert.bad', { hasText: /pendiente crítico/ }).count()), 'los pendientes no se arrastran por las demás pantallas');
await nav('Inicio').click();
ok(await vis(page.locator('.issue.critical').getByText('Falta el WhatsApp que recibe los pedidos')), 'el inicio lista el pendiente crítico');
await shot('p3-pendientes');
await store.goto(`${BASE}/demo`);
ok(await vis(store.getByText('Esta tienda todavía no recibe pedidos.')), 'sin WhatsApp la tienda no toma pedidos (no se pierden)');
await nav('Horarios y datos').click();
await page.getByLabel('WhatsApp que recibe los pedidos').fill('011 15 0000-0000');
ok(await vis(page.getByText('+54 9 11 0000-0000')), 'el WhatsApp se acepta como lo escriba la gente (con 0 y 15) y muestra cómo queda');
await page.getByRole('button', { name: 'Guardar cambios' }).click();
await page.getByRole('button', { name: 'Todo guardado' }).waitFor();

// Productos: encabezados, $ y clic en cualquier parte de la fila
await nav('Menú y precios').click();
ok(await vis(page.locator('th', { hasText: 'Precio' })), 'la lista de productos tiene encabezados');
ok(await vis(page.locator('.money-input span', { hasText: '$' })), 'el precio muestra el signo $');
await page.locator('tr', { hasText: 'Producto de ejemplo' }).locator('td').nth(1).locator('.muted').click();
ok(await vis(dialog().getByRole('button', { name: 'Guardar cambios' })), 'tocar la descripción abre la edición y el botón dice "Guardar cambios"');
await dialog().getByLabel('Nombre', { exact: true }).fill('Producto editado');
await page.keyboard.press('Escape');
ok(await vis(page.getByText('Si cerrás ahora, se pierden los cambios de este producto.')), 'cerrar la edición con cambios pide confirmar');
await page.getByRole('button', { name: 'Seguir editando' }).click();
await page.getByRole('dialog', { name: 'Editar producto' }).getByRole('button', { name: 'Guardar cambios' }).click();
ok(await vis(page.locator('tr', { hasText: 'Producto editado' })), 'se guarda el producto');

// Navegación: volver y página principal
await nav('Ventas').click();
await page.getByRole('button', { name: 'Volver' }).click();
ok(await vis(page.getByRole('heading', { name: 'Menú y precios' })), 'el botón "Volver" regresa a la pantalla anterior');
await page.locator('.bo-user').getByRole('link', { name: /Página principal/ }).click();
ok(await vis(page.getByRole('heading', { name: /Gestioná tus pedidos/ })), 'el botón "Página principal" lleva a la página de venta');
ok(await vis(page.getByRole('link', { name: 'Mi panel' })), 'con sesión iniciada, la página principal ofrece volver al panel');

// Administrador: cliente sin usuario, permiso de apariencia
await page.goto(`${BASE}/panel`);
await page.getByRole('button', { name: 'Salir' }).click();
await page.getByRole('button', { name: /administrador/ }).click();
await page.waitForURL(/\/admin/);
await page.goto(`${BASE}/admin/comercios/nuevo`);
await page.getByLabel('Nombre').fill('Kiosco Sin Usuario');
await page.getByRole('button', { name: 'Crear cliente' }).click();
ok(await vis(page.getByText('Cliente creado sin usuario del dueño.')), 'se puede crear un cliente sin usuario y completarlo después');
await page.getByRole('button', { name: 'Acceso y datos' }).click();
await page.locator('label.switch', { hasText: 'Puede cambiar la apariencia' }).click();
ok(await vis(page.getByText('Solo vos podés cambiar la apariencia')), 'el admin puede reservar la apariencia');
const bizId = page.url().split('/').pop();
await page.getByRole('button', { name: 'Membresía' }).click();
ok(await vis(page.getByText(/Pendientes de la tienda/)), 'la ficha muestra los pendientes de la tienda');
await shot('p4-ficha');

// Página en blanco: un error de pantalla muestra salida
await page.goto(`${BASE}/panel?b=${bizId}`);
ok(await vis(page.getByRole('heading', { name: /Hola, Kiosco Sin Usuario/ })), 'el admin entra al panel del cliente nuevo');

// Sesión de 24 horas
await page.evaluate(() => localStorage.setItem('geskko_login_at', String(Date.now() - 25 * 3600 * 1000)));
await page.goto(`${BASE}/admin`);
await page.waitForURL(/\/login/, { timeout: 8000 });
ok(true, 'pasadas 24 horas la sesión se cierra y pide ingresar de nuevo');

ok(errors.length === 0, `sin errores en la consola${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close();
console.log('\nPRUEBAS DEL PANEL PASARON');
