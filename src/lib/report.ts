// Cálculos contables de un período (los usa la página Ventas y el Excel).
import { PAYMENT_LABEL, TIMEZONE, addDays, orderStatusLabel } from './domain';
import type { Business, Order, PaymentMethodKey } from './types';
import type { Sheet } from './xlsx';

export const PAY_KEYS: PaymentMethodKey[] = ['cash', 'transfer', 'mercadopago', 'card'];

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE });
const hourFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TIMEZONE, hour: '2-digit', hourCycle: 'h23' });
const wdFmt = new Intl.DateTimeFormat('es-AR', { timeZone: TIMEZONE, weekday: 'long' });

export const localDay = (iso: string) => dayFmt.format(new Date(iso));
export const localHour = (iso: string) => Number(hourFmt.format(new Date(iso))) % 24;

/** Inicio de un día de Argentina (UTC−3) como instante ISO. */
export const dayStart = (day: string) => new Date(`${day}T00:00:00-03:00`).toISOString();

export interface DayRow {
  day: string;
  orders: number;
  cancelled: number;
  subtotal: number;
  discount: number;
  delivery: number;
  total: number;
  paid: number;
  unpaid: number;
  byPay: Record<PaymentMethodKey, number>;
  deliveryOrders: number;
  pickupOrders: number;
}

export interface Report {
  from: string;
  to: string;
  orders: Order[];
  valid: Order[];
  cancelled: Order[];
  total: number;
  subtotal: number;
  discount: number;
  delivery: number;
  paid: number;
  avg: number;
  days: DayRow[];
  pay: { key: PaymentMethodKey; label: string; orders: number; total: number; paid: number }[];
  products: { name: string; qty: number; amount: number; orders: number }[];
  promos: { name: string; uses: number; amount: number }[];
  hours: { hour: number; orders: number; total: number }[];
  weekdays: { name: string; orders: number; total: number }[];
  customers: { name: string; phone: string; orders: number; total: number; last: string }[];
  best: DayRow | null;
}

const emptyDay = (day: string): DayRow => ({
  day,
  orders: 0,
  cancelled: 0,
  subtotal: 0,
  discount: 0,
  delivery: 0,
  total: 0,
  paid: 0,
  unpaid: 0,
  byPay: { cash: 0, transfer: 0, mercadopago: 0, card: 0 },
  deliveryOrders: 0,
  pickupOrders: 0,
});

/** Arma el reporte de [from, to] (días YYYY-MM-DD, ambos incluidos). Los cancelados no suman plata. */
export function buildReport(orders: Order[], from: string, to: string): Report {
  const days = new Map<string, DayRow>();
  for (let d = from, n = 0; d <= to && n < 400; d = addDays(d, 1), n++) days.set(d, emptyDay(d));
  const valid = orders.filter((o) => o.status !== 'cancelled');
  const cancelled = orders.filter((o) => o.status === 'cancelled');
  const prods = new Map<string, { qty: number; amount: number; orders: Set<string> }>();
  const promos = new Map<string, { uses: number; amount: number }>();
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, orders: 0, total: 0 }));
  const wdNames = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const weekdays = wdNames.map((name) => ({ name, orders: 0, total: 0 }));
  const customers = new Map<string, { name: string; phone: string; orders: number; total: number; last: string }>();
  const pay = new Map(PAY_KEYS.map((k) => [k, { key: k, label: PAYMENT_LABEL[k], orders: 0, total: 0, paid: 0 }]));

  for (const o of orders) {
    const day = localDay(o.createdAt);
    const row = days.get(day) ?? days.set(day, emptyDay(day)).get(day)!;
    if (o.status === 'cancelled') {
      row.cancelled++;
      continue;
    }
    row.orders++;
    row.subtotal += o.subtotal;
    row.discount += o.discount ?? 0;
    row.delivery += o.deliveryFee;
    row.total += o.total;
    if (o.paid) row.paid += o.total;
    else row.unpaid += o.total;
    row.byPay[o.paymentMethod] = (row.byPay[o.paymentMethod] ?? 0) + o.total;
    if (o.fulfillment === 'delivery') row.deliveryOrders++;
    else row.pickupOrders++;

    const p = pay.get(o.paymentMethod);
    if (p) {
      p.orders++;
      p.total += o.total;
      if (o.paid) p.paid += o.total;
    }
    for (const it of o.items) {
      const t = prods.get(it.name) ?? { qty: 0, amount: 0, orders: new Set<string>() };
      t.qty += it.quantity;
      t.amount += it.lineTotal;
      t.orders.add(o.id);
      prods.set(it.name, t);
    }
    for (const pr of o.promotions ?? []) {
      const t = promos.get(pr.name) ?? { uses: 0, amount: 0 };
      t.uses++;
      t.amount += pr.amount;
      promos.set(pr.name, t);
    }
    const h = hours[localHour(o.createdAt)];
    h.orders++;
    h.total += o.total;
    const wd = new Date(`${day}T12:00:00Z`).getUTCDay();
    weekdays[wd].orders++;
    weekdays[wd].total += o.total;
    const key = o.phone.replace(/\D/g, '') || o.customerName.trim().toLowerCase();
    const c = customers.get(key) ?? { name: o.customerName, phone: o.phone, orders: 0, total: 0, last: o.createdAt };
    c.orders++;
    c.total += o.total;
    if (o.createdAt >= c.last) {
      c.last = o.createdAt;
      c.name = o.customerName;
    }
    customers.set(key, c);
  }

  const sum = (f: (o: Order) => number) => valid.reduce((s, o) => s + f(o), 0);
  const total = sum((o) => o.total);
  const dayList = [...days.values()].sort((a, c) => a.day.localeCompare(c.day));
  const best = dayList.reduce<DayRow | null>((b, d) => (d.total > 0 && (!b || d.total > b.total) ? d : b), null);
  return {
    from,
    to,
    orders,
    valid,
    cancelled,
    total,
    subtotal: sum((o) => o.subtotal),
    discount: sum((o) => o.discount ?? 0),
    delivery: sum((o) => o.deliveryFee),
    paid: sum((o) => (o.paid ? o.total : 0)),
    avg: valid.length ? Math.round(total / valid.length) : 0,
    days: dayList,
    pay: [...pay.values()],
    products: [...prods.entries()].map(([name, t]) => ({ name, qty: t.qty, amount: t.amount, orders: t.orders.size })).sort((a, c) => c.amount - a.amount),
    promos: [...promos.entries()].map(([name, t]) => ({ name, ...t })).sort((a, c) => c.amount - a.amount),
    hours,
    weekdays: [...weekdays.slice(1), weekdays[0]],
    customers: [...customers.values()].sort((a, c) => c.total - a.total),
    best,
  };
}

const fmtDay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const weekday = (d: string) => wdFmt.format(new Date(`${d}T15:00:00Z`));
const pct = (a: number, b: number) => (b ? a / b : 0);

/** Todas las hojas del Excel contable. */
export function reportSheets(r: Report, b: Business): Sheet[] {
  const money = (header: string, width = 14) => ({ header, type: 'money' as const, width });
  const int = (header: string, width = 11) => ({ header, type: 'int' as const, width });
  const statusText = (o: Order) => orderStatusLabel(o.status, o.fulfillment);

  const resumen: Sheet = {
    name: 'Resumen',
    plain: true,
    columns: [{ header: '', width: 34 }, { header: '', type: 'money', width: 20 }],
    rows: [
      [`${b.name} · Reporte de ventas`],
      [`Del ${fmtDay(r.from)} al ${fmtDay(r.to)}`],
      [`Generado el ${new Intl.DateTimeFormat('es-AR', { timeZone: TIMEZONE, dateStyle: 'short', timeStyle: 'short' }).format(new Date())}`],
      [],
      ['Total facturado', r.total],
      ['Cobrado', r.paid],
      ['Sin cobrar', r.total - r.paid],
      ['Subtotal de productos', r.subtotal],
      ['Descuentos por promociones', -r.discount],
      ['Costos de envío cobrados', r.delivery],
      ['Ticket promedio', r.avg],
      [],
      ['Pedidos válidos', `${r.valid.length}`],
      ['Pedidos cancelados', `${r.cancelled.length}`],
      ['Con envío', `${r.valid.filter((o) => o.fulfillment === 'delivery').length}`],
      ['Retiro en el local', `${r.valid.filter((o) => o.fulfillment === 'pickup').length}`],
      ['Clientes distintos', `${r.customers.length}`],
      ['Mejor día', r.best ? `${fmtDay(r.best.day)} (${weekday(r.best.day)})` : '—'],
      [],
      ['Por medio de pago'],
      ...r.pay.filter((p) => p.orders).map((p) => [p.label, p.total]),
      [],
      ['Los importes están en pesos. Los pedidos cancelados no suman en los totales.'],
    ],
  };

  const porDia: Sheet = {
    name: 'Por día',
    columns: [
      { header: 'Fecha', type: 'date', width: 12 },
      { header: 'Día', width: 11 },
      int('Pedidos'),
      int('Cancelados'),
      money('Subtotal'),
      money('Descuentos'),
      money('Envíos'),
      money('Total facturado', 16),
      money('Cobrado'),
      money('Sin cobrar'),
      ...PAY_KEYS.map((k) => money(PAYMENT_LABEL[k], 15)),
      int('Con envío'),
      int('Retiro'),
      money('Ticket promedio', 16),
    ],
    rows: [
      ...r.days.map((d) => [
        d.day,
        weekday(d.day),
        d.orders,
        d.cancelled,
        d.subtotal,
        -d.discount,
        d.delivery,
        d.total,
        d.paid,
        d.unpaid,
        ...PAY_KEYS.map((k) => d.byPay[k]),
        d.deliveryOrders,
        d.pickupOrders,
        d.orders ? Math.round(d.total / d.orders) : 0,
      ]),
      [
        'TOTAL',
        '',
        r.valid.length,
        r.cancelled.length,
        r.subtotal,
        -r.discount,
        r.delivery,
        r.total,
        r.paid,
        r.total - r.paid,
        ...PAY_KEYS.map((k) => r.pay.find((p) => p.key === k)?.total ?? 0),
        r.valid.filter((o) => o.fulfillment === 'delivery').length,
        r.valid.filter((o) => o.fulfillment === 'pickup').length,
        r.avg,
      ],
    ],
  };

  const sorted = [...r.orders].sort((a, c) => a.createdAt.localeCompare(c.createdAt));
  const pedidos: Sheet = {
    name: 'Pedidos',
    columns: [
      int('N°', 7),
      { header: 'Fecha y hora', type: 'datetime', width: 17 },
      { header: 'Estado', width: 14 },
      { header: 'Cliente', width: 20 },
      { header: 'Teléfono', width: 15 },
      { header: 'Entrega', width: 10 },
      { header: 'Dirección', width: 26 },
      { header: 'Zona', width: 14 },
      { header: 'Horario pedido', width: 14 },
      { header: 'Medio de pago', width: 15 },
      { header: 'Cobrado', width: 9 },
      int('Unidades', 9),
      { header: 'Detalle', width: 46 },
      money('Subtotal'),
      money('Descuento', 12),
      { header: 'Promociones', width: 22 },
      money('Envío', 11),
      money('Total'),
      { header: 'Notas', width: 30 },
    ],
    rows: sorted.map((o) => [
      o.number,
      o.createdAt,
      statusText(o),
      o.customerName,
      o.phone,
      o.fulfillment === 'delivery' ? 'Envío' : 'Retiro',
      o.address,
      o.zoneName,
      o.timeSlot,
      PAYMENT_LABEL[o.paymentMethod],
      o.paid,
      o.items.reduce((s, it) => s + it.quantity, 0),
      o.items.map((it) => `${it.quantity}x ${it.name}${it.choices.length ? ` (${it.choices.map((c) => c.name).join(', ')})` : ''}`).join(' · '),
      o.subtotal,
      -(o.discount ?? 0),
      (o.promotions ?? []).map((p) => p.name).join(', '),
      o.deliveryFee,
      o.total,
      o.notes,
    ]),
  };

  const items: Sheet = {
    name: 'Ítems vendidos',
    columns: [
      int('Pedido', 8),
      { header: 'Fecha y hora', type: 'datetime', width: 17 },
      { header: 'Estado', width: 14 },
      { header: 'Producto', width: 26 },
      { header: 'Opciones', width: 30 },
      int('Cantidad', 9),
      money('Precio unitario', 15),
      money('Total línea', 13),
      { header: 'Aclaración', width: 26 },
    ],
    rows: sorted.flatMap((o) =>
      o.items.map((it) => [
        o.number,
        o.createdAt,
        statusText(o),
        it.name,
        it.choices.map((c) => `${c.group}: ${c.name}${c.price ? ` (+$${c.price})` : ''}`).join(' · '),
        it.quantity,
        it.quantity ? Math.round(it.lineTotal / it.quantity) : it.unitPrice,
        it.lineTotal,
        it.note,
      ]),
    ),
  };

  const productos: Sheet = {
    name: 'Productos',
    columns: [{ header: 'Producto', width: 30 }, int('Unidades', 10), int('Pedidos', 9), money('Facturado', 15), { header: '% de ventas', type: 'percent', width: 12 }],
    rows: r.products.map((p) => [p.name, p.qty, p.orders, p.amount, pct(p.amount, r.subtotal)]),
  };

  const medios: Sheet = {
    name: 'Medios de pago',
    columns: [{ header: 'Medio de pago', width: 18 }, int('Pedidos', 9), money('Facturado', 15), money('Cobrado', 14), money('Sin cobrar', 14), { header: '% del total', type: 'percent', width: 12 }],
    rows: r.pay.map((p) => [p.label, p.orders, p.total, p.paid, p.total - p.paid, pct(p.total, r.total)]),
  };

  const horarios: Sheet = {
    name: 'Horarios y días',
    columns: [{ header: 'Franja', width: 16 }, int('Pedidos', 9), money('Facturado', 15)],
    rows: [
      ...r.hours.filter((h) => h.orders).map((h) => [`${String(h.hour).padStart(2, '0')}:00 a ${String((h.hour + 1) % 24).padStart(2, '0')}:00`, h.orders, h.total]),
      [],
      ...r.weekdays.map((w) => [w.name[0].toUpperCase() + w.name.slice(1), w.orders, w.total]),
    ],
  };

  const clientes: Sheet = {
    name: 'Clientes',
    columns: [{ header: 'Cliente', width: 22 }, { header: 'Teléfono', width: 16 }, int('Pedidos', 9), money('Gastó', 14), { header: 'Último pedido', type: 'datetime', width: 17 }],
    rows: r.customers.map((c) => [c.name, c.phone, c.orders, c.total, c.last]),
  };

  const sheets = [resumen, porDia, pedidos, items, productos, medios, horarios, clientes];
  if (r.promos.length)
    sheets.splice(6, 0, {
      name: 'Promociones',
      columns: [{ header: 'Promoción', width: 30 }, int('Veces aplicada', 15), money('Descuento total', 16)],
      rows: r.promos.map((p) => [p.name, p.uses, -p.amount]),
    });
  return sheets;
}
