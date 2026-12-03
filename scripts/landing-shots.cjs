// Genera las capturas de la página de venta desde el modo demo.
// Uso: npm run build:demo && npx vite preview --port 4173 & node scripts/landing-shots.cjs
const { chromium } = require('playwright');
const path = require('path');
const OUT = path.join(__dirname, '..', 'public', 'landing');
const BASE = process.env.BASE ?? 'http://localhost:4173';
const HIDE = '.demo-banner, .help-note, .help, .wp-fab, .toasts { display: none !important; }';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 820 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => localStorage.setItem('geskko_help', '0'));
  const p = await ctx.newPage();
  const go = async (pg, url) => {
    await pg.goto(BASE + url);
    await pg.addStyleTag({ content: HIDE });
    await pg.waitForTimeout(1400);
  };
  const m = await ctx.newPage();
  await m.setViewportSize({ width: 390, height: 780 });

  // Tienda en el celular
  await go(m, '/pizzeria-demo');
  await m.screenshot({ path: `${OUT}/tienda.png` });

  // Ficha de producto
  await m.getByRole('button', { name: /^Muzzarella/ }).click();
  await m.waitForTimeout(700);
  await m.screenshot({ path: `${OUT}/producto.png` });
  await m.keyboard.press('Escape');

  // Panel del comercio (demo Premium)
  await go(p, '/login');
  await p.getByRole('button', { name: /comercio/ }).click();
  await p.waitForURL(/\/panel/);
  await go(p, '/panel/pedidos');
  await p.getByRole('heading', { name: 'Pedidos' }).waitFor();
  await p.addStyleTag({ content: HIDE });
  await p.waitForTimeout(1500);
  await p.locator('.kanban').screenshot({ path: `${OUT}/tablero.png` });

  // Aviso por WhatsApp al cambiar de estado
  const card = p.locator('.kcard').first();
  await card.getByRole('button', { name: /Aceptado/ }).click();
  await p.locator('.notify-card').waitFor();
  await p.locator('.notify-card .msg').evaluate((el) => (el.textContent = el.textContent.replace(/https?:\/\/[^/]+/, 'https://geskko.com.ar')));
  await p.waitForTimeout(700);
  await p.locator('.notify-card').screenshot({ path: `${OUT}/aviso.png` });

  // Seguimiento del cliente
  const token = await p.evaluate(() => JSON.parse(localStorage.getItem('pp_demo_db_v3')).orders.find((o) => o.status === 'accepted').trackingToken);
  await go(m, `/demo/pedido/${token}`);
  await m.screenshot({ path: `${OUT}/seguimiento.png` });

  // Productos (editar desde el celular o la compu)
  await go(p, '/panel/productos');
  await p.locator('.wp-main').screenshot({ path: `${OUT}/productos.png`, clip: undefined });

  // Ventas
  await go(p, '/panel/ventas');
  await p.locator('.kpis').screenshot({ path: `${OUT}/ventas.png` });

  await b.close();
})();
