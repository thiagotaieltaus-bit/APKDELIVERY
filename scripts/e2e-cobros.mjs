// Pruebas de cobros (modo demo): Mercado Pago simulado, pagos informados desde otras apps y link de pago en pedidos.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.BASE ?? 'http://localhost:4173';
const SHOTS = process.env.SHOTS ?? '';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('popup', (p) => p.close().catch(() => {}));
const shot = async (name, p = page) => SHOTS && (await p.waitForTimeout(800), await p.screenshot({ path: `${SHOTS}/${name}.png` }));
const vis = (loc, timeout = 8000) => loc.first().waitFor({ timeout }).then(() => true, () => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error('FALLÓ: ' + msg);
  console.log('✓', msg);
};
const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('pp_demo_db_v5')));
// PNG de 1x1 para simular la captura del comprobante
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

async function login(who) {
  await page.goto(`${BASE}/login`);
  await page.getByRole('button', { name: who === 'admin' ? /administrador/ : /comercio/ }).click();
  await page.waitForURL(who === 'admin' ? /\/admin/ : /\/panel/);
}
async function logout() {
  await page.getByRole('button', { name: 'Salir' }).click();
  await page.waitForURL(/\/login/);
}

// 1. Mercado Pago: 3 meses
await login('owner');
const before = (await db()).businesses.find((b) => b.slug === 'demo').paidUntil;
await page.goto(`${BASE}/panel/plan`);
ok(await vis(page.getByText('Estás al día')), 'Plan y pago muestra el estado de la membresía');
await page.getByRole('button', { name: 'Pagar por adelantado' }).click();
await page.getByRole('radio', { name: /3 meses/ }).click();
ok(await vis(page.getByRole('button', { name: /Pagar \$\s?82\.650 con Mercado Pago/ })), 'el total se calcula por meses con descuento (3 × $29.000 − 5 %)');
ok(await vis(page.getByText(/ahorrás \$\s?4\.350/)), 'muestra cuánto ahorra');
await shot('c1-plan-y-pago');
await page.getByRole('button', { name: /con Mercado Pago/ }).click();
await page.waitForURL(/demo-mercadopago/);
await page.getByRole('button', { name: 'Simular pago aprobado' }).click();
await page.waitForURL(/pago=ok/);
ok(await vis(page.getByText('¡Pago acreditado!'), 15000), 'al volver de Mercado Pago el pago se acredita solo');
const after = (await db()).businesses.find((b) => b.slug === 'demo').paidUntil;
const diff = (Date.parse(after) - Date.parse(before)) / 86400000;
ok(diff === 90, `extiende 90 días desde el vencimiento anterior (${before} → ${after})`);
await shot('c2-acreditado');

// 2. Pago rechazado en Mercado Pago no acredita
await page.goto(`${BASE}/panel/plan`);
await page.getByRole('button', { name: 'Pagar por adelantado' }).click();
await page.getByRole('button', { name: /con Mercado Pago/ }).click();
await page.waitForURL(/demo-mercadopago/);
await page.getByRole('button', { name: 'Simular pago rechazado' }).click();
await page.waitForURL(/pago=error/);
ok(await vis(page.getByText('El pago no se completó.')), 'un pago rechazado muestra el aviso y no acredita');
ok((await db()).businesses.find((b) => b.slug === 'demo').paidUntil === after, 'el vencimiento no cambió');

// 3. Informar una transferencia con comprobante
await page.getByRole('button', { name: 'Pagar por adelantado' }).click();
await page.getByRole('button', { name: /Ya transferí/ }).click();
await page.getByRole('dialog').getByLabel('N° de operación (opcional)').fill('UALA-778');
await page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: 'comprobante.png', mimeType: 'image/png', buffer: PNG });
await shot('c3-informar');
await page.getByRole('dialog').getByRole('button', { name: 'Enviar comprobante' }).click();
ok(await vis(page.getByText('Comprobante enviado. Te avisamos cuando se acredite.')), 'el comercio envía el comprobante');
ok(await vis(page.locator('.report-row').getByText('En revisión')), 'queda "En revisión" en su panel');
ok(await vis(page.getByText('Pendiente de verificación')), 'el paso 4 queda pendiente hasta que se verifique');
// y otro desde MODO, sin comprobante, que se va a rechazar
await page.getByRole('dialog').waitFor({ state: 'detached' });
await page.getByRole('button', { name: /Ya transferí/ }).click();
await page.getByRole('dialog').getByLabel('N° de operación (opcional)').fill('MODO-123');
await page.getByRole('dialog').getByRole('button', { name: 'Enviar comprobante' }).click();
await page.getByText('Comprobante enviado. Te avisamos cuando se acredite.').first().waitFor();
await logout();

// 4. El administrador confirma
await login('admin');
ok(await vis(page.getByText(/2 pagos informados para confirmar/)), '"Para vos hoy" avisa los pagos para confirmar');
await page.goto(`${BASE}/admin/pagos`);
const ualaRow = page.locator('.review-row', { hasText: 'UALA-778' });
await ualaRow.getByRole('button', { name: 'Comprobante' }).click();
ok(await vis(page.getByRole('dialog').getByRole('img', { name: 'Comprobante de pago' })), 'el administrador ve el comprobante');
await shot('c4-comprobante');
await page.keyboard.press('Escape');
await page.getByRole('dialog').waitFor({ state: 'detached' });
await ualaRow.getByRole('button', { name: 'Aprobar' }).click();
ok(await vis(page.getByText(/Pago de \$\s?29\.000 acreditado/)), 'aprobar acredita el pago');
const modoRow = page.locator('.review-row', { hasText: 'MODO-123' });
await modoRow.getByRole('button', { name: 'Rechazar' }).click();
await page.getByRole('dialog').getByLabel('Motivo (lo ve el cliente)').fill('No llegó la transferencia');
await page.getByRole('dialog').getByRole('button', { name: 'Rechazar pago' }).click();
ok(await vis(page.getByText('Pago rechazado')), 'rechazar con motivo');
await shot('c5-cobros');
const d = await db();
const demo = d.businesses.find((b) => b.slug === 'demo');
ok((Date.parse(demo.paidUntil) - Date.parse(after)) / 86400000 === 30, 'la transferencia aprobada suma 30 días más');
await logout();

// 5. El comercio ve el resultado
await login('owner');
await page.goto(`${BASE}/panel/plan`);
ok(await vis(page.locator('.report-row').getByText('Acreditado')), 'el comercio ve su pago acreditado');
ok(await vis(page.getByText('Motivo: No llegó la transferencia')), 'el comercio ve el motivo del rechazo');

// 6. Link de pago en los pedidos de la tienda
await page.goto(`${BASE}/panel/tienda`);
await page.locator('label.switch', { hasText: 'Mercado Pago / link' }).click();
await page.getByLabel('Link de pago (opcional)').fill('https://link.mercadopago.com.ar/tiendademo');
await page.getByRole('button', { name: 'Guardar cambios' }).click();
await page.getByText('Cambios guardados').waitFor();
const m = await ctx.newPage();
await m.setViewportSize({ width: 390, height: 844 });
m.on('popup', (p) => p.close().catch(() => {}));
await m.goto(`${BASE}/demo`);
await m.getByRole('button', { name: /Producto de ejemplo/ }).click();
await m.getByRole('button', { name: /Agregar/ }).click();
await m.getByRole('button', { name: /Ver mi pedido/ }).click();
await m.getByRole('button', { name: /Continuar/ }).click();
await m.getByLabel('Nombre').fill('Cliente Link');
await m.getByLabel('Teléfono (WhatsApp)').fill('11 4444 5555');
await m.getByLabel('Dirección').fill('Calle 1');
await m.getByRole('button', { name: /Mercado Pago \/ link/ }).click();
ok(await vis(m.getByText('Al confirmar te mostramos el link de pago')), 'el cliente ve que puede pagar con link');
await shot('c6-checkout-link', m);
await m.getByRole('button', { name: /Hacer pedido/ }).click();
const payBtn = m.getByRole('link', { name: /Pagar \$.* ahora/ });
ok(await vis(payBtn), 'al confirmar aparece "Pagar ahora"');
ok((await payBtn.getAttribute('href')) === 'https://link.mercadopago.com.ar/tiendademo', 'el botón lleva al link del comercio');
const wa = decodeURIComponent((await m.getByRole('link', { name: /Enviar pedido por WhatsApp/ }).getAttribute('href')).split('text=')[1]);
ok(wa.includes('Link de pago: https://link.mercadopago.com.ar/tiendademo'), 'el mensaje de WhatsApp incluye el link de pago');
await shot('c7-pagar-ahora', m);

ok(errors.length === 0, `sin errores en la consola${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close();
console.log('\nPRUEBAS DE COBROS PASARON');
