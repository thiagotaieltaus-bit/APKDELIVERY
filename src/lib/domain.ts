// Reglas de negocio puras. El SQL de Supabase (supabase/migrations) replica
// las mismas reglas del lado del servidor; si cambiás algo acá, cambialo allá.

import type {
  AccessState,
  AppliedPromo,
  Business,
  BusinessSettings,
  HeaderInfoKey,
  Order,
  OrderInput,
  OrderItem,
  OrderStatus,
  PaymentMethodKey,
  Product,
  Promotion,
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

/** Tiene las funciones Premium: por plan o porque está dentro de la prueba gratis. */
export function hasPremium(b: Pick<Business, 'plan' | 'premiumUntil'>, today = todayISO()): boolean {
  return b.plan === 'premium' || (!!b.premiumUntil && b.premiumUntil >= today);
}

/** Días que le quedan de prueba Premium (0 si no está en prueba). */
export function trialDaysLeft(b: Pick<Business, 'plan' | 'premiumUntil'>, today = todayISO()): number {
  if (b.plan === 'premium' || !b.premiumUntil || b.premiumUntil < today) return 0;
  return diffDays(b.premiumUntil, today) + 1;
}

/** Precio de varios meses juntos con el descuento por pago adelantado. */
export function prepayPrice(monthly: number, months: number, discounts: Record<string, number> | undefined): { total: number; percent: number; full: number } {
  const percent = Math.max(0, Math.min(50, Number(discounts?.[String(months)] ?? 0) || 0));
  const full = monthly * months;
  return { total: Math.floor((full * (100 - percent)) / 100), percent, full };
}

export const DEFAULT_PREPAY: Record<string, number> = { '3': 5, '6': 10, '12': 15 };
/** Días de pedidos que se guardan (el servidor borra los más viejos todos los días). */
export const ORDER_RETENTION_DAYS = 30;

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

/** Estados de un pedido, en orden. "En preparación" ya no se usa: cuenta como Aceptado. */
export const ORDER_FLOW: OrderStatus[] = ['new', 'accepted', 'on_the_way', 'delivered'];
export const flowStatus = (s: OrderStatus): OrderStatus => (s === 'preparing' ? 'accepted' : s);

export function orderStatusLabel(s: OrderStatus, fulfillment: 'delivery' | 'pickup' = 'delivery'): string {
  switch (s) {
    case 'new':
      return 'Nuevo';
    case 'accepted':
      return 'Aceptado';
    case 'preparing':
      return 'Aceptado';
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

/** Abrió "fuera de horario" hoy. */
export function openedToday(settings: BusinessSettings, now: Date = new Date()): boolean {
  return !!settings.openOn && settings.openOn === todayISO(now) && settings.closedOn !== settings.openOn;
}

export function isOpenNow(settings: BusinessSettings, now: Date = new Date()): boolean {
  if (settings.closedOn === todayISO(now)) return false;
  if (openedToday(settings, now)) return true;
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

/** Datos de la cabecera de la tienda que se ven si el comercio no los apagó. */
export const HEADER_DEFAULTS: Record<HeaderInfoKey, boolean> = { whatsapp: false, address: true, alias: false, hours: true, delivery: true, pickup: true, instagram: true };

export function hoursSummary(settings: BusinessSettings, weekday: number): string {
  const d = settings.hours[String(weekday)];
  if (!d?.open || d.ranges.length === 0) return 'Cerrado';
  return d.ranges.map((r) => `${r.from} a ${r.to}`).join(' y ');
}

export class OrderError extends Error {}

export interface PricedOrder {
  items: OrderItem[];
  subtotal: number;
  discount: number;
  promotions: AppliedPromo[];
  deliveryFee: number;
  total: number;
  zoneName: string;
}

export const PROMO_KIND_LABEL: Record<Promotion['kind'], string> = {
  percent: '% de descuento en productos',
  nxm: 'Lleva N y paga M (2x1, 3x2)',
  second: '2da unidad con descuento',
  order: '% sobre todo el pedido',
};

/** Promoción vigente hoy (activa, día de la semana y fecha límite). */
export function promoLive(p: Promotion, now: Date = new Date()): boolean {
  if (!p.active) return false;
  if (p.until && p.until < todayISO(now)) return false;
  if (p.days?.length && !p.days.includes(nowParts(now).weekday)) return false;
  if (p.kind === 'nxm' && !(p.buy >= 2 && p.pay >= 1 && p.pay < p.buy)) return false;
  if (p.kind !== 'nxm' && !(p.percent > 0 && p.percent <= 100)) return false;
  return true;
}

export function promoAppliesTo(p: Promotion, product: Pick<Product, 'id' | 'categoryId'>): boolean {
  if (p.kind === 'order') return false;
  const ids = p.productIds ?? [];
  const cats = p.categoryIds ?? [];
  if (!ids.length && !cats.length) return true;
  return ids.includes(product.id) || (!!product.categoryId && cats.includes(product.categoryId));
}

/** Etiqueta corta para la tienda: "2x1", "-20 %", "2da al 50 %". */
export function promoBadge(p: Promotion): string {
  if (p.kind === 'nxm') return `${p.buy}x${p.pay}`;
  if (p.kind === 'second') return p.percent === 100 ? '2da gratis' : `2da al ${100 - p.percent} %`;
  return `-${p.percent} %`;
}

/** Descripción completa de la condición para el cliente. */
export function promoText(p: Promotion): string {
  const parts: string[] = [];
  if (p.kind === 'order') {
    parts.push(`${p.percent} % de descuento en tu pedido`);
    if (p.minSubtotal > 0) parts.push(`comprando ${money(p.minSubtotal)} o más`);
    if (p.payment) parts.push(`pagando con ${PAYMENT_LABEL[p.payment].toLowerCase()}`);
  } else if (p.kind === 'nxm') parts.push(`Llevás ${p.buy} y pagás ${p.pay}`);
  else if (p.kind === 'second') parts.push(p.percent === 100 ? 'La segunda unidad es gratis' : `La segunda unidad tiene ${p.percent} % de descuento`);
  else parts.push(`${p.percent} % de descuento`);
  if (p.days?.length && p.days.length < 7) parts.push(`los ${p.days.map((d) => DAY_NAMES[d].toLowerCase()).join(', ')}`);
  if (p.until) parts.push(`hasta el ${formatDayMonth(p.until)}`);
  return parts.join(' ');
}

/**
 * Aplica las promociones. Cada producto recibe la mejor promo de producto que le corresponda;
 * después se aplica la mejor promo de pedido sobre lo que queda. Siempre redondea hacia abajo.
 * Igual que public.apply_promotions en SQL.
 */
export function applyPromotions(
  items: OrderItem[],
  products: Pick<Product, 'id' | 'categoryId'>[],
  promos: Promotion[],
  paymentMethod: PaymentMethodKey,
  now: Date = new Date(),
): { discount: number; promotions: AppliedPromo[] } {
  const live = promos.filter((p) => promoLive(p, now));
  const byId = new Map(products.map((p) => [p.id, p]));
  const applied = new Map<string, AppliedPromo>();
  const add = (p: Promotion, amount: number) => {
    const prev = applied.get(p.id);
    if (prev) prev.amount += amount;
    else applied.set(p.id, { id: p.id, name: p.name, amount });
  };
  let itemDiscount = 0;
  const seen: string[] = [];
  for (const it of items) if (!seen.includes(it.productId)) seen.push(it.productId);
  for (const pid of seen) {
    const product = byId.get(pid);
    if (!product) continue;
    const lines = items.filter((i) => i.productId === pid);
    const units = lines.reduce((s, i) => s + i.quantity, 0);
    const sum = lines.reduce((s, i) => s + i.lineTotal, 0);
    const minUnit = Math.min(...lines.map((i) => i.unitPrice));
    let best: Promotion | null = null;
    let bestAmount = 0;
    for (const p of live) {
      if (!promoAppliesTo(p, product)) continue;
      let d = 0;
      if (p.kind === 'percent') d = Math.floor((sum * p.percent) / 100);
      else if (p.kind === 'nxm') d = Math.floor(units / p.buy) * (p.buy - p.pay) * minUnit;
      else if (p.kind === 'second') d = Math.floor((Math.floor(units / 2) * minUnit * p.percent) / 100);
      if (d > bestAmount) {
        best = p;
        bestAmount = d;
      }
    }
    if (best && bestAmount > 0) {
      itemDiscount += bestAmount;
      add(best, bestAmount);
    }
  }
  const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
  const base = subtotal - itemDiscount;
  let best: Promotion | null = null;
  let bestAmount = 0;
  for (const p of live) {
    if (p.kind !== 'order') continue;
    if (base < (p.minSubtotal || 0)) continue;
    if (p.payment && p.payment !== paymentMethod) continue;
    const d = Math.floor((base * p.percent) / 100);
    if (d > bestAmount) {
      best = p;
      bestAmount = d;
    }
  }
  if (best && bestAmount > 0) add(best, bestAmount);
  const discount = Math.min(subtotal, itemDiscount + bestAmount);
  return { discount, promotions: [...applied.values()] };
}

/** Unidades disponibles de un producto con control de stock (null = sin control). */
export function stockLeft(p: Pick<Product, 'trackStock' | 'stock'>, premium: boolean): number | null {
  return premium && p.trackStock ? Math.max(0, Math.floor(p.stock ?? 0)) : null;
}

/** Disponible para pedir: activo, con stock (y con unidades si lleva control). */
export function available(p: Pick<Product, 'inStock' | 'trackStock' | 'stock'>, premium: boolean): boolean {
  const left = stockLeft(p, premium);
  return p.inStock && (left === null || left > 0);
}

/**
 * Calcula el pedido con los precios guardados. Nunca confía en precios del navegador.
 * Con Premium (o en la prueba) aplica promociones y control de stock.
 */
export function priceOrder(products: Product[], settings: BusinessSettings, input: OrderInput, premium = false, now: Date = new Date()): PricedOrder {
  if (!input.items.length) throw new OrderError('El carrito está vacío.');
  if (input.items.length > 100) throw new OrderError('Demasiados productos en un pedido.');
  const byId = new Map(products.map((p) => [p.id, p]));
  const items: OrderItem[] = [];
  for (const it of input.items) {
    const p = byId.get(it.productId);
    if (!p || !p.active) throw new OrderError('Un producto del carrito ya no está disponible.');
    if (!available(p, premium)) throw new OrderError(`"${p.name}" está sin stock.`);
    const qty = Math.floor(it.quantity);
    if (!(qty >= 1 && qty <= 99)) throw new OrderError('Cantidad inválida.');
    const left = stockLeft(p, premium);
    if (left !== null) {
      const already = items.filter((x) => x.productId === p.id).reduce((s, x) => s + x.quantity, 0);
      if (already + qty > left) throw new OrderError(`Quedan ${left} de "${p.name}". Cambiá la cantidad.`);
    }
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
      ...(left !== null ? { stocked: true } : {}),
    });
  }
  const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
  const promo = premium ? applyPromotions(items, products, settings.promotions ?? [], input.paymentMethod, now) : { discount: 0, promotions: [] };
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
  } else if (!settings.delivery.pickup && !settings.booking?.enabled) {
    throw new OrderError('Este comercio no tiene retiro en el local.');
  }
  return { items, subtotal, discount: promo.discount, promotions: promo.promotions, deliveryFee, total: subtotal - promo.discount + deliveryFee, zoneName };
}

/** Validación de datos del cliente (la misma corre en el servidor). */
export function validateCustomer(settings: BusinessSettings, input: OrderInput): void {
  if (input.customerName.trim().length < 2) throw new OrderError('Escribí tu nombre.');
  // Los pedidos se mandan desde el WhatsApp del cliente: el teléfono solo se pide para los turnos.
  const digits = input.phone.replace(/\D/g, '');
  if (settings.booking?.enabled ? digits.length < 8 : digits.length > 0 && digits.length < 8) throw new OrderError('Escribí un teléfono válido.');
  if (settings.booking?.enabled) {
    if (!input.appointment?.date || !input.appointment.time) throw new OrderError('Elegí el día y el horario del turno.');
  } else if (input.fulfillment === 'delivery' && input.address.trim().length < 4) throw new OrderError('Escribí la dirección de entrega.');
  if (!settings.paymentMethods[input.paymentMethod]) throw new OrderError('Elegí un medio de pago.');
  if (settings.orderFields.timeSlot === 'required' && !input.timeSlot) throw new OrderError('Elegí una franja horaria.');
  if (settings.orderFields.notes === 'required' && !input.notes.trim()) throw new OrderError('Completá las notas del pedido.');
}

export function money(n: number): string {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);
}

/** Link de Instagram a partir de "@usuario", "usuario" o el link completo. '' si no es válido. */
export function instagramUrl(v: string): string {
  const t = v.trim();
  if (!t) return '';
  const m = t.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
  const user = m ? m[1] : t.replace(/^@/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(user) ? `https://instagram.com/${user}` : '';
}

export function instagramUser(v: string): string {
  const u = instagramUrl(v);
  return u ? u.split('/').pop()! : '';
}

/**
 * Celular para WhatsApp. Acepta como lo escriba la gente: "11 2345-6789", "011 15 2345 6789",
 * "+54 9 11 2345 6789", "(0351) 15-456-7890"... y lo deja como lo necesita WhatsApp (549 + 10 dígitos).
 * Los números de otros países (con + y otro código) quedan como están.
 */
export function normalizePhone(raw: string): { digits: string; ok: boolean; error?: string } {
  const t = raw.trim();
  let d = t.replace(/\D/g, '');
  if (!d) return { digits: '', ok: false, error: 'Escribí el número.' };
  if (d.startsWith('00')) d = d.slice(2);
  const intl = /^\+|^00/.test(t);
  if (d.startsWith('54') && (intl || d.length >= 12)) {
    d = d.slice(2);
    if (d.startsWith('9')) d = d.slice(1);
  } else if (intl) {
    return d.length >= 8 && d.length <= 15 ? { digits: d, ok: true } : { digits: d, ok: false, error: 'Revisá el número: parece incompleto.' };
  }
  if (d.startsWith('0')) d = d.slice(1);
  // Con el 15 después de la característica: 11 15 2345 6789, 351 15 456 7890, 2966 15 12 3456
  if (d.length === 12) {
    const areas = d.startsWith('11') ? [2] : [3, 4, 2];
    const a = areas.find((n) => d.slice(n, n + 2) === '15');
    if (a) d = d.slice(0, a) + d.slice(a + 2);
  }
  if (d.length === 10) return { digits: `549${d}`, ok: true };
  if (d.length < 10) return { digits: d, ok: false, error: d.length <= 8 ? 'Falta la característica (por ejemplo 11 para Buenos Aires o 351 para Córdoba).' : 'Le falta un número: revisalo.' };
  return { digits: d, ok: false, error: 'Tiene números de más: revisalo.' };
}

/** "+54 9 11 2345-6789" a partir de lo que devuelve normalizePhone. */
export function prettyPhone(raw: string): string {
  const n = normalizePhone(raw);
  if (!n.ok) return raw.trim();
  if (!n.digits.startsWith('549')) return `+${n.digits}`;
  const r = n.digits.slice(3);
  const area = r.startsWith('11') ? 2 : 3;
  return `+54 9 ${r.slice(0, area)} ${r.slice(area, -4)}-${r.slice(-4)}`;
}

/** Celular o tablet (para abrir la app de WhatsApp directo). */
export function isMobile(): boolean {
  return typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

/** Abre la app de WhatsApp instalada en el celular, con el mensaje escrito (sin pasar por la web). */
export function waAppLink(phone: string, text: string): string {
  const n = normalizePhone(phone);
  const digits = n.ok ? n.digits : phone.replace(/\D/g, '');
  return `whatsapp://send?${digits ? `phone=${digits}&` : ''}text=${encodeURIComponent(text)}`;
}

/** Link de WhatsApp. Sin número abre WhatsApp para elegir el chat (el mensaje ya va escrito). */
export function waLink(phone: string, text: string): string {
  const n = normalizePhone(phone);
  const digits = n.ok ? n.digits : phone.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function trackingUrl(slug: string, token: string): string {
  return `${location.origin}/${slug}/pedido/${token}`;
}

/** Mensaje que el cliente envía al comercio al confirmar. */
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
/** "Jueves 12/12, 15:30 a 16:15" (hora de Argentina, UTC-3). */
export function turnoLabel(iso: string, min: number): string {
  const loc = (ms: number) => new Date(ms - 3 * 3600000).toISOString();
  const start = Date.parse(iso);
  const a = loc(start);
  const wd = WEEKDAYS[new Date(`${a.slice(0, 10)}T12:00:00Z`).getUTCDay()];
  const end = min ? ` a ${loc(start + min * 60000).slice(11, 16)}` : '';
  return `${wd[0].toUpperCase()}${wd.slice(1)} ${a.slice(8, 10)}/${a.slice(5, 7)}, ${a.slice(11, 16)}${end}`;
}

export function orderWhatsAppText(business: Business, order: Order, premium: boolean): string {
  const lines: string[] = [];
  const appt = order.appointmentAt ? turnoLabel(order.appointmentAt, order.appointmentMin ?? 0) : '';
  lines.push(appt ? `*Turno #${order.number}* — ${business.name}` : `*Pedido #${order.number}* — ${business.name}`);
  if (appt) lines.push(`📅 ${appt}`);
  lines.push('');
  for (const it of order.items) {
    lines.push(`• ${it.quantity} x ${it.name} — ${money(it.lineTotal)}`);
    for (const c of it.choices) lines.push(`   ${c.group}: ${c.name}${c.price ? ` (+${money(c.price)})` : ''}`);
    if (it.note) lines.push(`   Nota: ${it.note}`);
  }
  lines.push('');
  lines.push(`Subtotal: ${money(order.subtotal)}`);
  for (const p of order.promotions ?? []) lines.push(`Promo ${p.name}: -${money(p.amount)}`);
  if (order.fulfillment === 'delivery') lines.push(`Envío${order.zoneName ? ` (${order.zoneName})` : ''}: ${order.deliveryFee ? money(order.deliveryFee) : 'sin cargo'}`);
  lines.push(`*Total: ${money(order.total)}*`);
  lines.push('');
  lines.push(`Nombre: ${order.customerName}`);
  if (order.phone.trim()) lines.push(`Teléfono: ${order.phone}`);
  if (!appt) lines.push(order.fulfillment === 'delivery' ? `Entrega: ${order.address}` : 'Retiro en el local');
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
