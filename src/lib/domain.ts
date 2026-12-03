// Reglas de negocio puras. El SQL de Supabase (supabase/migrations) replica
// las mismas reglas del lado del servidor; si cambiás algo acá, cambialo allá.

import type {
  AccessState,
  Business,
  BusinessSettings,
  Order,
  OrderInput,
  OrderItem,
  OrderStatus,
  PaymentMethodKey,
  Product,
} from './types';

export const TIMEZONE = 'America/Argentina/Buenos_Aires';

export function uid(): string {
  return crypto.randomUUID();
}

export function todayISO(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(now);
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function diffDays(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / 86400000);
}

export function accessState(b: Pick<Business, 'status' | 'paidUntil' | 'graceDays' | 'courtesy'>, today = todayISO()): AccessState {
  if (b.status === 'cancelled') return 'cancelled';
  if (b.status === 'suspended') return 'suspended';
  if (b.paidUntil >= today) return b.courtesy ? 'courtesy' : 'active';
  if (diffDays(today, b.paidUntil) <= b.graceDays) return 'grace';
  return 'suspended';
}

/** La tienda pública solo se muestra en estos estados. */
export function storeVisible(state: AccessState): boolean {
  return state === 'active' || state === 'courtesy' || state === 'grace';
}

/**
 * Nueva fecha "pagado hasta" al registrar un pago.
 * Si está al día o en gracia se extiende desde el vencimiento anterior (pagar
 * antes no hace perder días). Si ya estaba suspendido, se cuenta desde hoy.
 */
export function extendPaidUntil(b: Pick<Business, 'paidUntil' | 'graceDays'>, days: number, today = todayISO()): { from: string; to: string } {
  const inGraceOrActive = diffDays(today, b.paidUntil) <= b.graceDays;
  const from = inGraceOrActive ? b.paidUntil : today;
  return { from, to: addDays(from, days) };
}

export const STATE_LABEL: Record<AccessState, string> = {
  active: 'Activo',
  courtesy: 'Período gratis',
  grace: 'En gracia',
  suspended: 'Suspendido',
  cancelled: 'Baja',
};

export const ORDER_FLOW: OrderStatus[] = ['new', 'accepted', 'preparing', 'on_the_way', 'delivered'];

export function orderStatusLabel(s: OrderStatus, fulfillment: 'delivery' | 'pickup' = 'delivery'): string {
  switch (s) {
    case 'new':
      return 'Nuevo';
    case 'accepted':
      return 'Aceptado';
    case 'preparing':
      return 'En preparación';
    case 'on_the_way':
      return fulfillment === 'pickup' ? 'Listo para retirar' : 'En camino';
    case 'delivered':
      return 'Entregado';
    case 'cancelled':
      return 'Cancelado';
  }
}

export const PAYMENT_LABEL: Record<PaymentMethodKey, string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  mercadopago: 'Mercado Pago / link',
  card: 'Tarjeta (al recibir)',
};

/** Aclaración que ve el cliente debajo de cada medio de pago. */
export const PAYMENT_HINT: Record<PaymentMethodKey, string> = {
  cash: 'Pagás al recibir o al retirar',
  transfer: 'Desde cualquier app o banco',
  mercadopago: 'Tarjeta, dinero en cuenta o QR',
  card: 'Débito o crédito con posnet',
};

export const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

function nowParts(now: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return { weekday, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};

/** Si hoy no se atiende ("cerrar hoy" o un feriado cargado), devuelve el motivo ('' si no tiene). */
export function closureOn(settings: BusinessSettings, date: string): { reason: string } | null {
  if (settings.closedOn === date) return { reason: settings.closedReason ?? '' };
  const c = (settings.closures ?? []).find((x) => x.date === date);
  return c ? { reason: c.reason } : null;
}

export function closureToday(settings: BusinessSettings, now: Date = new Date()): { reason: string } | null {
  return closureOn(settings, todayISO(now));
}

/** Próximos días cerrados (desde hoy), ordenados. */
export function upcomingClosures(settings: BusinessSettings, now: Date = new Date()) {
  const today = todayISO(now);
  return (settings.closures ?? []).filter((c) => c.date >= today).sort((a, b) => a.date.localeCompare(b.date));
}

export function isOpenNow(settings: BusinessSettings, now: Date = new Date()): boolean {
  if (closureToday(settings, now)) return false;
  if (!settings.useHours) return true;
  const { weekday, minutes } = nowParts(now);
  const today = settings.hours[String(weekday)];
  if (today?.open) {
    for (const r of today.ranges) {
      const f = toMin(r.from);
      const t = toMin(r.to);
      if (t > f ? minutes >= f && minutes < t : minutes >= f) return true;
    }
  }
  // Franjas de ayer que cruzan la medianoche (ej. 20:00 a 01:00).
  const yesterday = settings.hours[String((weekday + 6) % 7)];
  if (yesterday?.open) {
    for (const r of yesterday.ranges) {
      const f = toMin(r.from);
      const t = toMin(r.to);
      if (t <= f && minutes < t) return true;
    }
  }
  return false;
}

export function hoursSummary(settings: BusinessSettings, weekday: number): string {
  const d = settings.hours[String(weekday)];
  if (!d?.open || d.ranges.length === 0) return 'Cerrado';
  return d.ranges.map((r) => `${r.from} a ${r.to}`).join(' y ');
}

export class OrderError extends Error {}

export interface PricedOrder {
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  zoneName: string;
}

/** Calcula el pedido con los precios guardados. Nunca confía en precios del navegador. */
export function priceOrder(products: Product[], settings: BusinessSettings, input: OrderInput): PricedOrder {
  if (!input.items.length) throw new OrderError('El carrito está vacío.');
  if (input.items.length > 100) throw new OrderError('Demasiados productos en un pedido.');
  const byId = new Map(products.map((p) => [p.id, p]));
  const items: OrderItem[] = [];
  for (const it of input.items) {
    const p = byId.get(it.productId);
    if (!p || !p.active) throw new OrderError('Un producto del carrito ya no está disponible.');
    if (!p.inStock) throw new OrderError(`"${p.name}" está sin stock.`);
    const qty = Math.floor(it.quantity);
    if (!(qty >= 1 && qty <= 99)) throw new OrderError('Cantidad inválida.');
    const chosen: OrderItem['choices'] = [];
    for (const g of p.options) {
      const picked = g.choices.filter((c) => it.choices.includes(c.id));
      if (g.required && g.choices.length > 0 && picked.length === 0) throw new OrderError(`Elegí ${g.name.toLowerCase()} para "${p.name}".`);
      if (g.type === 'single' && picked.length > 1) throw new OrderError(`Solo una opción de ${g.name} en "${p.name}".`);
      if (g.type === 'multi' && g.max > 0 && picked.length > g.max) throw new OrderError(`Máximo ${g.max} en ${g.name}.`);
      for (const c of picked) chosen.push({ group: g.name, name: c.name, price: c.price });
    }
    const known = new Set(p.options.flatMap((g) => g.choices.map((c) => c.id)));
    if (it.choices.some((c) => !known.has(c))) throw new OrderError('Opción inválida.');
    const unitPrice = p.price + chosen.reduce((s, c) => s + c.price, 0);
    items.push({
      productId: p.id,
      name: p.name,
      quantity: qty,
      unitPrice,
      choices: chosen,
      lineTotal: unitPrice * qty,
      note: (it.note ?? '').slice(0, 200),
    });
  }
  const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
  let deliveryFee = 0;
  let zoneName = '';
  if (input.fulfillment === 'delivery') {
    if (!settings.delivery.enabled) throw new OrderError('Este comercio no hace envíos.');
    if (settings.delivery.zones.length) {
      const z = settings.delivery.zones.find((x) => x.id === input.zoneId);
      if (!z) throw new OrderError('Elegí la zona de envío.');
      deliveryFee = z.fee;
      zoneName = z.name;
    } else {
      deliveryFee = settings.delivery.fee;
    }
    if (subtotal < settings.delivery.minOrder) throw new OrderError(`El pedido mínimo para envío es ${money(settings.delivery.minOrder)}.`);
  } else if (!settings.delivery.pickup) {
    throw new OrderError('Este comercio no tiene retiro en el local.');
  }
  return { items, subtotal, deliveryFee, total: subtotal + deliveryFee, zoneName };
}

/** Validación de datos del cliente (la misma corre en el servidor). */
export function validateCustomer(settings: BusinessSettings, input: OrderInput): void {
  if (input.customerName.trim().length < 2) throw new OrderError('Escribí tu nombre.');
  if (input.phone.replace(/\D/g, '').length < 8) throw new OrderError('Escribí un teléfono válido.');
  if (input.fulfillment === 'delivery' && input.address.trim().length < 4) throw new OrderError('Escribí la dirección de entrega.');
  if (!settings.paymentMethods[input.paymentMethod]) throw new OrderError('Elegí un medio de pago.');
  if (settings.orderFields.timeSlot === 'required' && !input.timeSlot) throw new OrderError('Elegí una franja horaria.');
  if (settings.orderFields.notes === 'required' && !input.notes.trim()) throw new OrderError('Completá las notas del pedido.');
}

export function money(n: number): string {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);
}

export function waLink(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function trackingUrl(slug: string, token: string): string {
  return `${location.origin}/${slug}/pedido/${token}`;
}

/** Mensaje que el cliente envía al comercio al confirmar. */
export function orderWhatsAppText(business: Business, order: Order, premium: boolean): string {
  const lines: string[] = [];
  lines.push(`*Pedido #${order.number}* — ${business.name}`);
  lines.push('');
  for (const it of order.items) {
    lines.push(`• ${it.quantity} x ${it.name} — ${money(it.lineTotal)}`);
    for (const c of it.choices) lines.push(`   ${c.group}: ${c.name}${c.price ? ` (+${money(c.price)})` : ''}`);
    if (it.note) lines.push(`   Nota: ${it.note}`);
  }
  lines.push('');
  lines.push(`Subtotal: ${money(order.subtotal)}`);
  if (order.fulfillment === 'delivery') lines.push(`Envío${order.zoneName ? ` (${order.zoneName})` : ''}: ${order.deliveryFee ? money(order.deliveryFee) : 'sin cargo'}`);
  lines.push(`*Total: ${money(order.total)}*`);
  lines.push('');
  lines.push(`Nombre: ${order.customerName}`);
  lines.push(`Teléfono: ${order.phone}`);
  lines.push(order.fulfillment === 'delivery' ? `Entrega: ${order.address}` : 'Retiro en el local');
  if (order.timeSlot) lines.push(`Horario: ${order.timeSlot}`);
  lines.push(`Pago: ${PAYMENT_LABEL[order.paymentMethod]}`);
  if (order.notes) lines.push(`Notas: ${order.notes}`);
  if (order.paymentMethod === 'mercadopago' && /^https:\/\//i.test(business.settings.paymentLink ?? '')) lines.push(`Link de pago: ${business.settings.paymentLink}`);
  if (premium) {
    lines.push('');
    lines.push(`Seguimiento: ${trackingUrl(business.slug, order.trackingToken)}`);
  }
  return lines.join('\n');
}

export const DEFAULT_MESSAGES: Partial<Record<OrderStatus, string>> = {
  accepted: '¡Hola {nombre}! Recibimos tu pedido #{numero} en {comercio}. Ya lo estamos preparando. Seguilo acá: {seguimiento}',
  preparing: '{nombre}, tu pedido #{numero} está en preparación.',
  on_the_way: '¡{nombre}, tu pedido #{numero} ya salió! Total a pagar: {total}.',
  delivered: '¡Gracias por tu compra en {comercio}, {nombre}! Esperamos que lo disfrutes.',
  cancelled: 'Hola {nombre}, lamentablemente tuvimos que cancelar tu pedido #{numero}. Escribinos si tenés dudas.',
};

export function fillMessage(tpl: string, business: Business, order: Order): string {
  return tpl
    .replaceAll('{nombre}', order.customerName.split(' ')[0])
    .replaceAll('{numero}', String(order.number))
    .replaceAll('{comercio}', business.name)
    .replaceAll('{total}', money(order.total))
    .replaceAll('{seguimiento}', trackingUrl(business.slug, order.trackingToken));
}

export function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export const RESERVED_SLUGS = ['admin', 'panel', 'login', 'api', 'demo-admin', 'demo-mercadopago', 'assets', 'landing', 'p', 'precios', 'terminos', 'privacidad', 'registro'];

export function validSlug(s: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(s) && !RESERVED_SLUGS.includes(s);
}

/** Importación de menú/catálogo desde planilla: columnas categoría, producto, descripción, precio (CSV o pegado desde Excel/Sheets). */
export function parseCatalog(text: string): { category: string; name: string; description: string; price: number }[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
  const rows = lines.map((l) => splitCsv(l, sep));
  const header = rows[0].map((h) => h.toLowerCase());
  const hasHeader = header.some((h) => /categor|producto|nombre|precio/.test(h));
  const body = hasHeader ? rows.slice(1) : rows;
  return body
    .map((r) => ({
      category: (r[0] ?? '').trim() || 'General',
      name: (r[1] ?? '').trim(),
      description: (r[2] ?? '').trim(),
      price: parsePrice(r[3] ?? '0'),
    }))
    .filter((r) => r.name);
}

function parsePrice(s: string): number {
  const clean = s.replace(/[^\d,.-]/g, '');
  // "12.500,50" -> 12500.5 ; "12500" -> 12500 ; "12,500" -> 12500
  let n: number;
  if (clean.includes(',') && clean.includes('.')) n = Number(clean.replace(/\./g, '').replace(',', '.'));
  else if (/,\d{1,2}$/.test(clean)) n = Number(clean.replace(',', '.'));
  else n = Number(clean.replace(/[.,]/g, ''));
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function splitCsv(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (q && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else q = !q;
    } else if (ch === sep && !q) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

/** "Abre hoy a las 19:30", "Abre mañana a las 11:00", "Abre el lunes a las 9:00" o null. */
export function nextOpenLabel(settings: BusinessSettings, now: Date = new Date()): string | null {
  const today = todayISO(now);
  if (!settings.useHours) {
    for (let d = 1; d < 15; d++) if (!closureOn(settings, addDays(today, d))) return d === 1 ? 'Vuelve a abrir mañana' : `Vuelve a abrir el ${formatDayMonth(addDays(today, d))}`;
    return null;
  }
  const { weekday, minutes } = nowParts(now);
  for (let d = 0; d < 15; d++) {
    if (closureOn(settings, addDays(today, d))) continue;
    const day = settings.hours[String((weekday + d) % 7)];
    if (!day?.open) continue;
    const starts = day.ranges.map((r) => r.from).filter((f) => d > 0 || toMin(f) > minutes).sort();
    if (!starts.length) continue;
    const when = d === 0 ? 'hoy' : d === 1 ? 'mañana' : d < 7 ? `el ${DAY_NAMES[(weekday + d) % 7].toLowerCase()}` : `el ${formatDayMonth(addDays(today, d))}`;
    return `Abre ${when} a las ${starts[0]}`;
  }
  return null;
}

/** "lunes 25/12" */
export function formatDayMonth(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${DAY_NAMES[wd].toLowerCase()} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}
