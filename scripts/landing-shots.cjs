// Genera las capturas del carrusel de la página principal (public/landing/m/*.webp) desde el modo demo.
// Uso: npm run build:demo && (npx vite preview --port 4173 &) && node scripts/landing-shots.cjs
// Necesita Python con Pillow para pasar las capturas a WebP.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, '..', 'public', 'landing', 'm');
const TMP = path.join(require('os').tmpdir(), 'geskko-shots');
const BASE = process.env.BASE ?? 'http://localhost:4173';
const HIDE = '.demo-banner, .help-note, .help, .wp-fab, .toasts, .bo-tour { display: none !important; } * { scroll-behavior: auto !important; }';
const only = process.argv.slice(2);

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 720 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => localStorage.setItem('geskko_help', '0'));
  const p = await ctx.newPage();
  const go = async (url) => {
    await p.goto(BASE + url);
    await p.addStyleTag({ content: HIDE });
    await p.waitForTimeout(1200);
  };
  const shots = [];
  const top = async (sel) => {
    const el = p.locator(sel).first();
    if (await el.count()) await el.evaluate((n) => window.scrollTo(0, n.getBoundingClientRect().top + window.scrollY - 66));
  };
  const snap = async (name) => {
    if (only.length && !only.includes(name)) return;
    await p.addStyleTag({ content: HIDE });
    // El link de la tienda con el dominio real, no el de prueba
    await p.evaluate((host) => {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue.includes(location.host)) n.nodeValue = n.nodeValue.replaceAll(location.host, host);
    }, 'apkdelivery.geskko.workers.dev');
    await p.waitForTimeout(500);
    const file = path.join(TMP, `${name}.png`);
    await p.screenshot({ path: file });
    shots.push(name);
  };

  // ---------- Tienda (lo que ve el cliente) ----------
  await go('/pizzeria-demo');
  await snap('tienda');

  await p.locator('.p-card, .product-card, [data-product]').filter({ hasText: 'Muzzarella' }).first().click();
  await p.waitForTimeout(800);
  await snap('producto');
  // Agregar 2 Muzzarella (2x1) y una Napolitana
  const plus = p.getByRole('button', { name: /Sumar|Más|\+/ }).last();
  if (await plus.count()) await plus.click().catch(() => {});
  await p.getByRole('button', { name: /Agregar/ }).last().click();
  await p.waitForTimeout(500);
  await p.locator('.p-card, .product-card, [data-product]').filter({ hasText: 'Empanadas' }).first().click();
  await p.waitForTimeout(600);
  await p.getByRole('button', { name: /Agregar/ }).last().click();
  await p.waitForTimeout(500);
  await p.locator('.cart-bar, .cartbar, [data-cart]').first().click();
  await p.waitForTimeout(900);
  await snap('carrito');

  // ---------- Turnos (barbería de ejemplo) ----------
  await go('/barberia-demo');
  await p.evaluate(() => window.scrollTo(0, 250));
  await snap('turnos-tienda');
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.getByText('Corte y barba').first().click();
  await p.waitForTimeout(600);
  await p.getByRole('button', { name: /Agregar/ }).last().click();
  await p.waitForTimeout(400);
  await p.locator('.cart-bar button').first().click();
  await p.waitForTimeout(600);
  await p.getByRole('button', { name: /Finalizar pedido|Elegir día y horario/ }).click();
  await p.waitForTimeout(900);
  await p.locator('.day-pick button').nth(1).click();
  await p.waitForTimeout(700);
  await p.locator('.slot-chips button').nth(2).click();
  await p.waitForTimeout(300);
  await snap('turnos');
  await p.keyboard.press('Escape');

  // Agenda de la barbería
  await go('/login');
  await p.locator('input[type=email]').fill('barberia@demo.com');
  await p.locator('input[type=password]').fill('demo1234');
  await p.getByRole('button', { name: /Ingresar/ }).click();
  await p.waitForURL(/\/panel/);
  await go('/panel/agenda');
  await snap('turnos-agenda');
  await p.evaluate(() => localStorage.removeItem('pp_demo_session'));
  await ctx.clearCookies();

  // ---------- Panel del comercio ----------
  await go('/login');
  await p.locator('input[type=email]').fill('pizzeria@demo.com');
  await p.locator('input[type=password]').fill('demo1234');
  await p.getByRole('button', { name: /Ingresar/ }).click();
  await p.waitForURL(/\/panel/);
  await go('/panel');
  await snap('panel-inicio');
  await go('/panel/productos');
  await snap('panel-productos');
  await go('/panel/compartir');
  await snap('compartir');
  await go('/panel/promociones');
  await snap('promos');

  // Stock: editor de la gaseosa
  await go('/panel/productos');
  await p.getByText('Gaseosa 1,5 L').first().click();
  await p.waitForTimeout(800);
  const box = p.locator('.stock-box');
  if (await box.count()) await box.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(400);
  await snap('stock');
  await p.keyboard.press('Escape');

  await go('/panel/pedidos');
  await top('.ob-board');
  await snap('tablero');
  await p.getByRole('tab', { name: 'Cocina' }).click().catch(() => {});
  await p.waitForTimeout(800);
  await top('.kitchen-grid, .kitchen-card');
  await snap('cocina');
  await p.getByRole('tab', { name: 'Tablero' }).click().catch(() => {});
  await p.waitForTimeout(600);
  await p.getByRole('button', { name: /^Ver pedido/ }).first().click();
  await p.waitForTimeout(900);
  const qm = p.locator('.quick-msgs');
  if (await qm.count()) await qm.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(400);
  await snap('avisos');
  await p.keyboard.press('Escape');

  await go('/panel/ventas');
  await p.getByRole('button', { name: '30 días', exact: true }).click().catch(() => {});
  await p.waitForTimeout(800);
  await snap('ventas');

  const token = await p.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('pp_demo_db_v6'));
    const biz = d.businesses.find((x) => x.slug === 'pizzeria-demo');
    return d.orders.find((o) => o.businessId === biz.id && o.status === 'on_the_way').trackingToken;
  });
  await go(`/pizzeria-demo/pedido/${token}`);
  await snap('seguimiento');

  await b.close();

  // PNG 780x1440 → WebP 500 px de ancho
  const py = `
import sys
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB')
w = 500
im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
im.save(dst, 'WEBP', quality=82, method=6)
`;
  for (const n of shots) execFileSync('python3', ['-c', py, path.join(TMP, `${n}.png`), path.join(OUT, `${n}.webp`)]);
  console.log('Capturas:', shots.join(', '));
})();
