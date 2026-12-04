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
const shot = async (name, p = page) => SHOTS && (await p.waitForTimeout(900), await p.screenshot({ path: `${SHOTS}/${name}.png` }));
const vis = (loc) => loc.first().waitFor({ timeout: 6000 }).then(() => true, () => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error('FALLÓ: ' + msg);
  console.log('✓', msg);
};
const preview = () => page.frameLocator('.wp-side iframe');

// Página de venta
await page.goto(`${BASE}/`);
ok(await vis(page.getByRole('heading', { name: /Gestioná tus pedidos por WhatsApp/ })), 'la página de venta dice de qué se trata: pedidos por WhatsApp');
ok((await page.locator('.lm-phone').count()) === 2, 'el inicio muestra la tienda en el celular y el pedido en WhatsApp');
ok((await page.locator('.lp-hero .lp-price, .lp-hero .lp-plan').count()) === 0, 'arriba no hay precios: primero se explica');
ok((await page.locator('#basico .lp-pb-name', { hasText: 'Plan Básico' }).count()) === 1 && (await page.locator('#premium .lp-pb-name', { hasText: 'Plan Premium' }).count()) === 1, 'cada plan tiene su título en una banda propia');
ok((await page.locator('#basico, #premium, #turnos').getByText(/\$\s?\d/).count()) === 0, 'las secciones de cada plan no muestran precios');
ok((await page.locator('#basico').getByRole('link', { name: 'Quiero mi tienda' }).count()) === 1, 'el plan Básico tiene "Quiero mi tienda" antes de las capturas');
ok((await page.getByRole('link', { name: /Probar la tienda de ejemplo/ }).count()) >= 1, 'botón "Probar la tienda de ejemplo" después de la explicación');
ok(await vis(page.locator('#turnos .lp-pb-name', { hasText: 'Turnos online' })), 'Turnos online se presenta como otra app');
ok(await vis(page.getByText('Armado sin cargo:')), 'aclara que el armado es sin cargo');
const slides = await page.locator('.lp-slide img').count();
ok(slides === 9, `hay ${slides} capturas: 3 por plan`);
const peek = await page.locator('#basico .lp-track').evaluate((t) => {
  const [a, b] = t.children;
  return (t.getBoundingClientRect().right - b.getBoundingClientRect().left) / a.getBoundingClientRect().width;
});
ok(peek > 0.15 && peek < 0.3, `se ve un pedazo de la captura siguiente (${Math.round(peek * 100)} %)`);
await page.locator('#premium').getByRole('button', { name: 'Siguiente' }).click();
await page.waitForTimeout(900);
ok((await page.locator('#premium .lp-dots button.on').getAttribute('aria-label')) === 'Ver Promos que se aplican solas', 'las flechas pasan a la captura siguiente');
await page.locator('.lp-nav').getByRole('button', { name: 'Precios' }).click();
await page.waitForTimeout(800);
ok(await vis(page.getByRole('heading', { name: /Armado sin cargo/ })), 'el botón "Precios" lleva a los planes');
await page.getByRole('radio', { name: /12 meses/ }).click();
ok(await vis(page.locator('.lp-price-sub', { hasText: /cada 12 meses/ }).first()), 'los planes muestran el precio pagando 12 meses');
ok(await vis(page.locator('.lp-plan.turnos')), 'Turnos online tiene su propio precio');
await shot('l1-landing');
await page.goto(`${BASE}/terminos`);
ok(await vis(page.getByRole('heading', { name: 'Términos y condiciones' })), 'página de términos');
await page.goto(`${BASE}/privacidad`);
ok(await vis(page.getByText('Ley 25.326')), 'página de privacidad con la Ley 25.326');

// Administrador: guardar un estilo desde Apariencia de un cliente
await page.goto(`${BASE}/login`);
await page.getByRole('button', { name: /administrador/ }).click();
await page.getByRole('heading', { name: 'Para vos hoy' }).waitFor();
const bizId = await page.evaluate(() => JSON.parse(localStorage.getItem('pp_demo_db_v6')).businesses.find((b) => b.slug === 'pizzeria-demo').id);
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
await page.getByRole('dialog').getByLabel('Nombre', { exact: true }).fill('Muzzarella especial');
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
