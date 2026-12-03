// Pruebas de estilos, vista previa en vivo, ajustes y página de venta (modo demo).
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
page.on('dialog', (d) => d.accept());
const shot = async (name, p = page) => SHOTS && (await p.waitForTimeout(900), await p.screenshot({ path: `${SHOTS}/${name}.png` }));
const vis = (loc) => loc.first().waitFor({ timeout: 6000 }).then(() => true, () => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error('FALLÓ: ' + msg);
  console.log('✓', msg);
};
const preview = () => page.frameLocator('.wp-side iframe');

// Página de venta
await page.goto(`${BASE}/`);
ok(await vis(page.getByText('Conectado con tu WhatsApp')), 'la página de venta muestra el vínculo con WhatsApp');
ok(await vis(page.getByRole('link', { name: /Ver tienda de ejemplo/ })), 'botón grande "Ver tienda de ejemplo"');
ok(await vis(page.getByText('Los pedidos te llegan a tu WhatsApp')), 'sección explicativa de WhatsApp');
const imgs = await page.locator('.shot img').evaluateAll((a) => a.map((i) => i.complete && i.naturalWidth > 0 || i.loading === 'lazy'));
ok(imgs.length === 7, `hay ${imgs.length} imágenes de qué lográs con cada plan`);
await page.getByRole('button', { name: 'Ver planes', exact: true }).click();
await page.waitForTimeout(800);
ok(await vis(page.getByRole('heading', { name: 'Elegí tu plan' })), 'el botón "Ver planes" lleva a los planes');
await shot('l1-landing');
await page.goto(`${BASE}/terminos`);
ok(await vis(page.getByRole('heading', { name: 'Términos y condiciones' })), 'página de términos');
await page.goto(`${BASE}/privacidad`);
ok(await vis(page.getByText('Ley 25.326')), 'página de privacidad con la Ley 25.326');

// Administrador: guardar un estilo desde Apariencia de un cliente
await page.goto(`${BASE}/login`);
await page.getByRole('button', { name: /administrador/ }).click();
await page.getByRole('heading', { name: 'Para vos hoy' }).waitFor();
const bizId = await page.evaluate(() => JSON.parse(localStorage.getItem('pp_demo_db_v3')).businesses.find((b) => b.slug === 'pizzeria-demo').id);
await page.goto(`${BASE}/panel/apariencia?b=${bizId}`);
await page.getByRole('heading', { name: 'Apariencia' }).waitFor();
await preview().locator('.store-card h1').waitFor();
await page.getByRole('button', { name: /Street food/ }).click();
await page.waitForTimeout(400);
ok((await preview().locator('.store').getAttribute('class')).includes('surface-dark'), 'vista previa en vivo: el estilo "Street food" se ve oscuro al instante');
await page.getByRole('button', { name: /Bodegón/ }).click();
await page.waitForTimeout(400);
ok(await vis(preview().locator('.p-menu')), 'vista previa en vivo: "Bodegón" muestra la carta sin fotos');
await page.getByRole('tab', { name: 'Muy redondeados' }).click();
await page.getByRole('tab', { name: 'Grande', exact: true }).first().click();
await shot('l2-apariencia');
await page.getByRole('button', { name: /Guardar como estilo/ }).click();
await page.getByLabel('Nombre del estilo').fill('Parrilla rústica');
await page.getByRole('dialog').getByRole('button', { name: 'Guardar estilo' }).click();
ok(await vis(page.getByText('Estilo “Parrilla rústica” guardado')), 'se guarda un estilo nuevo con nombre propio');
await page.getByRole('button', { name: /Guardar cambios/ }).click();
ok(await vis(page.getByText('Apariencia publicada en la tienda')), 'se publica la apariencia');
const live = await ctx.newPage();
await live.setViewportSize({ width: 390, height: 800 });
await live.goto(`${BASE}/pizzeria-demo`);
await live.locator('.p-menu').first().waitFor();
ok(true, 'la tienda publicada usa el estilo guardado');
await shot('l3-tienda-bodegon', live);

// Estilos: renombrar
await page.goto(`${BASE}/admin/estilos`);
ok(await vis(page.getByRole('heading', { name: 'Parrilla rústica' })), 'el estilo guardado aparece en la biblioteca');
const card = page.locator('.card', { has: page.getByRole('heading', { name: 'Kiosco express' }) });
await card.getByRole('button', { name: 'Cambiar nombre' }).click();
await page.locator('.card input').first().fill('Kiosco 24 h');
await page.getByRole('button', { name: 'Guardar nombre' }).click();
ok(await vis(page.getByRole('heading', { name: 'Kiosco 24 h' })), 'se renombra un estilo de fábrica');
await shot('l4-estilos');

// Ajustes con maqueta
await page.goto(`${BASE}/admin/ajustes`);
await page.getByLabel('Nombre de la plataforma').fill('Geskko Test');
ok(await vis(page.locator('.settings-mock').getByText('Geskko Test')), 'la maqueta de ajustes refleja el nombre al escribir');
await page.getByLabel('Nombre de la plataforma').fill('Geskko');
await shot('l5-ajustes');

// Cambiar el email del dueño
await page.goto(`${BASE}/admin/comercios/${bizId}`);
await page.getByRole('button', { name: 'Acceso y datos' }).click();
await page.getByLabel('Email (usuario para entrar)').fill('dueno.nuevo@demo.com');
await page.getByRole('button', { name: 'Guardar', exact: true }).click();
ok(await vis(page.getByText('Email del dueño actualizado')), 'se cambia el email del dueño');

// Vista previa al editar un producto
await page.goto(`${BASE}/panel/productos?b=${bizId}`);
await page.getByRole('button', { name: 'Muzzarella', exact: true }).click();
await page.getByRole('dialog').getByLabel('Nombre').fill('Muzzarella especial');
await page.waitForTimeout(500);
ok(await vis(page.frameLocator('.editor-preview iframe').getByText('Muzzarella especial')), 'vista previa en vivo al editar un producto');
await shot('l6-editor-producto');
await page.keyboard.press('Escape');

// Ayudas: se pueden apagar
await page.goto(`${BASE}/admin`);
ok(await vis(page.locator('.help-dot')), 'se muestran las ayudas');
await page.locator('.bo-user .switch').click();
await page.waitForTimeout(200);
ok((await page.locator('.help-dot').count()) === 0, 'el interruptor apaga las ayudas');
await page.locator('.bo-user .switch').click();

ok(errors.length === 0, `sin errores en la consola${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close();
console.log('\nPRUEBAS DE ESTILOS Y VENTA PASARON');
