// Modo demo: toda la plataforma funcionando dentro del navegador.
// Se activa cuando no hay variables de Supabase configuradas.

import type { Api, CreatedOrder } from './api';
import {
  OrderError,
  accessState,
  addDays,
  diffDays,
  extendPaidUntil,
  isOpenNow,
  priceOrder,
  storeVisible,
  todayISO,
  uid,
  validSlug,
  validateCustomer,
} from '../lib/domain';
import { BASE_THEME, getTemplate, optionsFromTemplate, settingsFromTemplate } from '../lib/templates';
import type {
  Business,
  BusinessEvent,
  Category,
  MembershipPayment,
  Order,
  OrderInput,
  Plan,
  PaymentReport,
  PlatformSettings,
  Product,
  Session,
} from '../lib/types';

interface User {
  id: string;
  email: string;
  password: string;
  role: 'superadmin' | 'owner';
  businessId: string | null;
}

interface Db {
  version: number;
  platform: PlatformSettings;
  plans: Plan[];
  users: User[];
  businesses: Business[];
  categories: Category[];
  products: Product[];
  orders: Order[];
  payments: MembershipPayment[];
  events: BusinessEvent[];
  counters: Record<string, number>;
  intents: DemoIntent[];
  reports: PaymentReport[];
}

interface DemoIntent {
  id: string;
  businessId: string;
  months: number;
  amount: number;
  days: number;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

const KEY = 'pp_demo_db_v3';
const SESSION_KEY = 'pp_demo_session';
const CHANNEL = 'pp_demo_changes';

export const DEMO_USERS = {
  admin: { email: 'admin@demo.com', password: 'admin1234' },
  owner: { email: 'demo@demo.com', password: 'demo1234' },
};

const delay = <T>(v: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), 60));

function now() {
  return new Date().toISOString();
}

let memory: Db | null = null;
let lastRaw: string | null = null;

/**
 * Lee la base del localStorage. Si otra pestaña la cambió desde la última
 * lectura, se recarga; si no, se reutiliza la copia en memoria.
 */
function db(): Db {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    raw = null;
  }
  if (memory && raw === lastRaw) return memory;
  if (raw) {
    try {
      memory = JSON.parse(raw) as Db;
      lastRaw = raw;
      return memory;
    } catch {
      /* dato corrupto: se vuelve a sembrar */
    }
  }
  if (!memory) {
    memory = seed();
    save(memory);
  }
  return memory;
}

function save(d: Db = db()) {
  memory = d;
  try {
    lastRaw = JSON.stringify(d);
    localStorage.setItem(KEY, lastRaw);
  } catch (e) {
    console.warn('No se pudo guardar en localStorage', e);
  }
  try {
    new BroadcastChannel(CHANNEL).postMessage('change');
  } catch {
    /* navegadores viejos */
  }
  window.dispatchEvent(new Event(CHANNEL));
}

export function resetDemo() {
  memory = seed();
  save(memory);
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* noop */
  }
}

function makeBusiness(input: {
  template: string;
  name: string;
  slug: string;
  plan: Business['plan'];
  whatsapp: string;
  paidUntil: string;
  courtesy?: boolean;
  status?: Business['status'];
  ownerEmail: string;
  theme?: Partial<Business['theme']>;
  graceDays: number;
}): Business {
  const t = getTemplate(input.template);
  return {
    id: uid(),
    slug: input.slug,
    name: input.name,
    tagline: t.tagline,
    template: t.key,
    plan: input.plan,
    status: input.status ?? 'active',
    paidUntil: input.paidUntil,
    courtesy: input.courtesy ?? false,
    graceDays: input.graceDays,
    whatsapp: input.whatsapp,
    address: '',
    instagram: '',
    logoUrl: '',
    coverUrl: t.cover,
    theme: { ...BASE_THEME, ...t.theme, ...input.theme },
    settings: settingsFromTemplate(t.key),
    ownerEmail: input.ownerEmail,
    adminNotes: '',
    createdAt: now(),
  };
}

function addCatalog(d: Db, b: Business) {
  const t = getTemplate(b.template);
  t.catalog.forEach((cat, ci) => {
    const c: Category = { id: uid(), businessId: b.id, name: cat.category, position: ci, active: true };
    d.categories.push(c);
    cat.products.forEach((p, pi) =>
      d.products.push({
        id: uid(),
        businessId: b.id,
        categoryId: c.id,
        name: p.name,
        description: p.description,
        price: p.price,
        imageUrl: p.image ?? '',
        active: true,
        inStock: true,
        position: pi,
        options: optionsFromTemplate(p.options),
      }),
    );
  });
}

function event(d: Db, businessId: string, type: string, detail: string) {
  d.events.push({ id: uid(), businessId, type, detail, createdAt: now() });
}

function seed(): Db {
  const today = todayISO();
  const d: Db = {
    version: 1,
    platform: {
      brandName: 'Geskko',
      setupFee: 30000,
      defaultGraceDays: 5,
      periodDays: 30,
      adminWhatsapp: '5491100000000',
      transferAlias: 'geskko.pagos',
      contactEmail: 'hola@geskko.com',
      styles: { custom: [], names: {} },
      mpEnabled: true,
    },
    plans: [
      {
        code: 'basic',
        name: 'Básico',
        priceMonthly: 13000,
        description: 'Tienda online con tu marca y pedidos por WhatsApp.',
        features: ['Tienda con tu marca', 'Pedidos armados por WhatsApp', 'Panel para editar productos y precios', 'QR y link para Instagram'],
      },
      {
        code: 'premium',
        name: 'Premium',
        priceMonthly: 29000,
        description: 'Todo lo del Básico más gestión de pedidos en tiempo real.',
        features: ['Todo lo del Básico', 'Panel de pedidos en tiempo real', 'Avisos al cliente por WhatsApp en un toque', 'Seguimiento del pedido para el cliente', 'Historial y estadísticas'],
      },
    ],
    users: [{ id: uid(), email: DEMO_USERS.admin.email, password: DEMO_USERS.admin.password, role: 'superadmin', businessId: null }],
    businesses: [],
    categories: [],
    products: [],
    orders: [],
    payments: [],
    events: [],
    counters: {},
    intents: [],
    reports: [],
  };
  const specs = [
    { template: 'generico', name: 'Tienda Demo', slug: 'demo', plan: 'premium' as const, paidUntil: addDays(today, 25), owner: DEMO_USERS.owner.email },
    { template: 'gastronomia', name: 'La Pizzería Demo', slug: 'pizzeria-demo', plan: 'premium' as const, paidUntil: addDays(today, 12), owner: 'pizzeria@demo.com' },
    { template: 'indumentaria', name: 'Ropa Demo', slug: 'ropa-demo', plan: 'basic' as const, paidUntil: addDays(today, 3), owner: 'ropa@demo.com', courtesy: true },
    { template: 'servicios', name: 'Almacén Demo', slug: 'almacen-demo', plan: 'basic' as const, paidUntil: addDays(today, -2), owner: 'almacen@demo.com' },
    { template: 'generico', name: 'Comercio Vencido', slug: 'vencido-demo', plan: 'basic' as const, paidUntil: addDays(today, -20), owner: 'vencido@demo.com' },
  ];
  for (const s of specs) {
    const b = makeBusiness({ ...s, whatsapp: '5491100000000', ownerEmail: s.owner, graceDays: 5 });
    // Las tiendas demo se pueden probar a cualquier hora.
    if (s.template === 'gastronomia') b.settings.hours = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), { open: true, ranges: [{ from: '08:00', to: '03:00' }] }]));
    else b.settings.useHours = false;
    d.businesses.push(b);
    d.users.push({ id: uid(), email: s.owner, password: s.owner === DEMO_USERS.owner.email ? DEMO_USERS.owner.password : 'demo1234', role: 'owner', businessId: b.id });
    addCatalog(d, b);
    event(d, b.id, 'alta', `Alta con plantilla ${getTemplate(s.template).name}`);
    if (!s.courtesy) {
      const from = addDays(s.paidUntil, -30);
      d.payments.push({
        id: uid(),
        businessId: b.id,
        amount: s.plan === 'premium' ? 29000 : 13000,
        method: 'transfer',
        days: 30,
        externalId: null,
        note: 'Pago de ejemplo',
        periodFrom: from,
        periodTo: s.paidUntil,
        createdAt: new Date(Date.now() - 86400000 * Math.max(0, diffDays(today, from))).toISOString(),
      });
    }
  }
  // Pedidos de ejemplo para ver el panel Premium funcionando.
  const demo = d.businesses[0];
  const prods = d.products.filter((p) => p.businessId === demo.id);
  const names = ['Lucía Gómez', 'Martín Pérez', 'Sofía Díaz'];
  const statuses: Order['status'][] = ['new', 'preparing', 'delivered'];
  names.forEach((n, i) => {
    const input: OrderInput = {
      customerName: n,
      phone: '11' + String(40000000 + i * 1111),
      fulfillment: i === 1 ? 'pickup' : 'delivery',
      address: i === 1 ? '' : `Calle Falsa ${123 + i}`,
      zoneId: '',
      timeSlot: 'Lo antes posible',
      paymentMethod: i === 0 ? 'cash' : 'transfer',
      notes: '',
      items: [{ productId: prods[0].id, quantity: i + 1, choices: [] }],
    };
    const priced = priceOrder(prods, demo.settings, input);
    d.counters[demo.id] = (d.counters[demo.id] ?? 0) + 1;
    const created = new Date(Date.now() - (3 - i) * 15 * 60000).toISOString();
    d.orders.push({
      id: uid(),
      businessId: demo.id,
      number: d.counters[demo.id],
      trackingToken: uid().replace(/-/g, '').slice(0, 16),
      customerName: n,
      phone: input.phone,
      fulfillment: input.fulfillment,
      address: input.address,
      zoneName: priced.zoneName,
      timeSlot: input.timeSlot,
      paymentMethod: input.paymentMethod,
      notes: '',
      items: priced.items,
      subtotal: priced.subtotal,
      deliveryFee: priced.deliveryFee,
      total: priced.total,
      status: statuses[i],
      paid: i === 2,
      createdAt: created,
      updatedAt: created,
    });
  });
  return d;
}

function currentUser(): User | null {
  let id: string | null = null;
  try {
    id = localStorage.getItem(SESSION_KEY);
  } catch {
    id = null;
  }
  return db().users.find((u) => u.id === id) ?? null;
}

function toSession(u: User): Session {
  return { userId: u.id, email: u.email, role: u.role, businessId: u.businessId };
}

function requireUser(): User {
  const u = currentUser();
  if (!u) throw new Error('Tenés que iniciar sesión.');
  return u;
}

function requireAdmin(): User {
  const u = requireUser();
  if (u.role !== 'superadmin') throw new Error('Solo el administrador puede hacer esto.');
  return u;
}

/** Igual que las reglas de seguridad de la base: cada dueño solo toca lo suyo. */
function requireBusinessAccess(businessId: string): User {
  const u = requireUser();
  if (u.role !== 'superadmin' && u.businessId !== businessId) throw new Error('No tenés acceso a este comercio.');
  return u;
}

function findBusiness(id: string): Business {
  const b = db().businesses.find((x) => x.id === id);
  if (!b) throw new Error('Comercio no encontrado.');
  return b;
}

const recentByPhone = new Map<string, number[]>();

/** Acredita una cuota (misma regla que apply_membership_payment en SQL, idempotente por externalId). */
function applyPayment(d: Db, b: Business, amount: number, method: MembershipPayment['method'], days: number, note: string, externalId: string | null): MembershipPayment {
  if (externalId) {
    const prev = d.payments.find((x) => x.externalId === externalId);
    if (prev) return prev;
  }
  const { from, to } = extendPaidUntil(b, days);
  b.paidUntil = to;
  b.courtesy = false;
  const pay: MembershipPayment = { id: uid(), businessId: b.id, amount, method, days, externalId, note, periodFrom: from, periodTo: to, createdAt: now() };
  d.payments.push(pay);
  event(d, b.id, 'pago', `Pago registrado: $${amount} (${method}), vence ${to}`);
  return pay;
}

/** Simula el aviso de Mercado Pago en modo demo. */
export function completeDemoCheckout(intentId: string, approve: boolean): { business: Business; intent: DemoIntent } {
  const d = db();
  const i = d.intents.find((x) => x.id === intentId);
  if (!i) throw new Error('Pago no encontrado.');
  const b = findBusiness(i.businessId);
  if (i.status === 'pending') {
    if (approve) {
      applyPayment(d, b, i.amount, 'mercadopago', i.days, `Mercado Pago · ${i.months === 1 ? '1 mes' : `${i.months} meses`}`, `mp:demo-${i.id}`);
      i.status = 'approved';
    } else i.status = 'rejected';
    save(d);
  }
  return { business: b, intent: i };
}

export function getDemoIntent(intentId: string): { intent: DemoIntent; business: Business; planName: string; brand: string } | null {
  const d = db();
  const i = d.intents.find((x) => x.id === intentId);
  if (!i) return null;
  const b = findBusiness(i.businessId);
  return { intent: i, business: b, planName: d.plans.find((p) => p.code === b.plan)?.name ?? '', brand: d.platform.brandName };
}

function createBusinessRecord(d: Db, input: { template: string; name: string; slug: string; plan: Business['plan']; whatsapp: string; theme?: Partial<Business['theme']>; trialDays: number; ownerEmail: string; ownerPassword: string }): Business {
  if (!validSlug(input.slug)) throw new Error('El link solo puede tener letras minúsculas, números y guiones (3 a 40).');
  if (d.businesses.some((b) => b.slug === input.slug)) throw new Error('Ese link ya está en uso.');
  const withOwner = !!input.ownerEmail.trim();
  if (withOwner && d.users.some((u) => u.email.toLowerCase() === input.ownerEmail.toLowerCase())) throw new Error('Ya existe un usuario con ese email.');
  if (withOwner && input.ownerPassword.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
  const b = makeBusiness({
    template: input.template,
    name: input.name,
    slug: input.slug,
    plan: input.plan,
    whatsapp: input.whatsapp,
    paidUntil: addDays(todayISO(), input.trialDays),
    courtesy: input.trialDays > 0,
    ownerEmail: input.ownerEmail,
    theme: input.theme,
    graceDays: d.platform.defaultGraceDays,
  });
  d.businesses.push(b);
  if (withOwner) d.users.push({ id: uid(), email: input.ownerEmail, password: input.ownerPassword, role: 'owner', businessId: b.id });
  return b;
}

export function createLocalApi(): Api {
  return {
    mode: 'demo',

    async getSession() {
      const u = currentUser();
      return delay(u ? toSession(u) : null);
    },
    async signIn(email, password) {
      const u = db().users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase() && x.password === password);
      if (!u) throw new Error('Email o contraseña incorrectos.');
      localStorage.setItem(SESSION_KEY, u.id);
      return delay(toSession(u));
    },
    async signOut() {
      localStorage.removeItem(SESSION_KEY);
    },

    async getPlatform() {
      return delay(db().platform);
    },
    async listPlans() {
      return delay(db().plans);
    },
    async getStore(slug) {
      const d = db();
      const b = d.businesses.find((x) => x.slug === slug);
      if (!b) return delay(null);
      const state = accessState(b);
      if (!storeVisible(state)) return delay({ business: { ...b, ownerEmail: '', adminNotes: '' }, state, categories: [], products: [], premium: false });
      return delay({
        business: { ...b, ownerEmail: '', adminNotes: '' },
        state,
        categories: d.categories.filter((c) => c.businessId === b.id && c.active).sort((a, c) => a.position - c.position),
        products: d.products.filter((p) => p.businessId === b.id && p.active).sort((a, c) => a.position - c.position),
        premium: b.plan === 'premium',
      });
    },
    async createOrder(slug, input): Promise<CreatedOrder> {
      const d = db();
      const b = d.businesses.find((x) => x.slug === slug);
      if (!b || !storeVisible(accessState(b))) throw new OrderError('La tienda no está disponible.');
      if (!isOpenNow(b.settings)) throw new OrderError('La tienda está cerrada en este momento.');
      validateCustomer(b.settings, input);
      // Límite anti-spam: 3 pedidos por teléfono cada 2 minutos.
      const key = b.id + input.phone.replace(/\D/g, '');
      const recent = (recentByPhone.get(key) ?? []).filter((t) => Date.now() - t < 120000);
      if (recent.length >= 3) throw new OrderError('Hiciste varios pedidos seguidos. Esperá un momento.');
      recentByPhone.set(key, [...recent, Date.now()]);
      const priced = priceOrder(
        d.products.filter((p) => p.businessId === b.id),
        b.settings,
        input,
      );
      d.counters[b.id] = (d.counters[b.id] ?? 0) + 1;
      const order: Order = {
        id: uid(),
        businessId: b.id,
        number: d.counters[b.id],
        trackingToken: uid().replace(/-/g, '').slice(0, 16),
        customerName: input.customerName.trim().slice(0, 80),
        phone: input.phone.trim().slice(0, 30),
        fulfillment: input.fulfillment,
        address: input.fulfillment === 'delivery' ? input.address.trim().slice(0, 200) : '',
        zoneName: priced.zoneName,
        timeSlot: input.timeSlot.slice(0, 60),
        paymentMethod: input.paymentMethod,
        notes: input.notes.trim().slice(0, 500),
        items: priced.items,
        subtotal: priced.subtotal,
        deliveryFee: priced.deliveryFee,
        total: priced.total,
        status: 'new',
        paid: false,
        createdAt: now(),
        updatedAt: now(),
      };
      d.orders.push(order);
      save(d);
      return delay({ order, premium: b.plan === 'premium' });
    },
    async trackOrder(token) {
      const d = db();
      const o = d.orders.find((x) => x.trackingToken === token);
      if (!o) return delay(null);
      const b = findBusiness(o.businessId);
      if (b.plan !== 'premium') return delay(null);
      return delay({ order: o, businessName: b.name, businessSlug: b.slug, whatsapp: b.whatsapp, theme: b.theme });
    },

    async getBusiness(id) {
      requireBusinessAccess(id);
      return delay(findBusiness(id));
    },
    async updateBusiness(id, patch) {
      requireBusinessAccess(id);
      const b = findBusiness(id);
      Object.assign(b, patch);
      save();
      return delay(b);
    },
    async listCategories(businessId) {
      requireBusinessAccess(businessId);
      return delay(db().categories.filter((c) => c.businessId === businessId).sort((a, b) => a.position - b.position));
    },
    async saveCategory(c) {
      requireBusinessAccess(c.businessId);
      const d = db();
      const i = d.categories.findIndex((x) => x.id === c.id);
      if (i >= 0) d.categories[i] = c;
      else d.categories.push(c);
      save(d);
      return delay(c);
    },
    async deleteCategory(id) {
      const d = db();
      const c = d.categories.find((x) => x.id === id);
      if (!c) return;
      requireBusinessAccess(c.businessId);
      d.categories = d.categories.filter((x) => x.id !== id);
      d.products.forEach((p) => {
        if (p.categoryId === id) p.categoryId = null;
      });
      save(d);
    },
    async listProducts(businessId) {
      requireBusinessAccess(businessId);
      return delay(db().products.filter((p) => p.businessId === businessId).sort((a, b) => a.position - b.position));
    },
    async saveProduct(p) {
      requireBusinessAccess(p.businessId);
      const d = db();
      const i = d.products.findIndex((x) => x.id === p.id);
      if (i >= 0) d.products[i] = p;
      else d.products.push(p);
      save(d);
      return delay(p);
    },
    async deleteProduct(id) {
      const d = db();
      const p = d.products.find((x) => x.id === id);
      if (!p) return;
      requireBusinessAccess(p.businessId);
      d.products = d.products.filter((x) => x.id !== id);
      save(d);
    },
    async uploadImage(businessId, file) {
      requireBusinessAccess(businessId);
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(new Error('No se pudo leer la imagen.'));
        r.readAsDataURL(file);
      });
    },
    async listOrders(businessId, opts) {
      requireBusinessAccess(businessId);
      let list = db().orders.filter((o) => o.businessId === businessId);
      if (opts?.from) list = list.filter((o) => o.createdAt >= opts.from!);
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return delay(list.slice(0, opts?.limit ?? 500));
    },
    async updateOrder(id, patch) {
      const d = db();
      const o = d.orders.find((x) => x.id === id);
      if (!o) throw new Error('Pedido no encontrado.');
      requireBusinessAccess(o.businessId);
      Object.assign(o, patch, { updatedAt: now() });
      save(d);
      return delay(o);
    },
    subscribeOrders(_businessId, onChange) {
      const handler = () => onChange();
      let bc: BroadcastChannel | null = null;
      try {
        bc = new BroadcastChannel(CHANNEL);
        bc.onmessage = handler;
      } catch {
        bc = null;
      }
      const storage = (e: StorageEvent) => e.key === KEY && handler();
      window.addEventListener('storage', storage);
      window.addEventListener(CHANNEL, onChange);
      return () => {
        bc?.close();
        window.removeEventListener('storage', storage);
        window.removeEventListener(CHANNEL, onChange);
      };
    },
    async createCheckout(businessId, months) {
      requireBusinessAccess(businessId);
      const d = db();
      if (!d.platform.mpEnabled) throw new Error('El pago con Mercado Pago todavía no está activado.');
      const m = Math.floor(months);
      if (!(m >= 1 && m <= 12)) throw new Error('Cantidad de meses inválida.');
      const b = findBusiness(businessId);
      const price = d.plans.find((p) => p.code === b.plan)?.priceMonthly ?? 0;
      const i: DemoIntent = { id: uid(), businessId, months: m, amount: price * m, days: d.platform.periodDays * m, status: 'pending', createdAt: now() };
      d.intents.push(i);
      save(d);
      return delay({ url: `/demo-mercadopago?i=${i.id}` });
    },
    async reportPayment(businessId, r) {
      requireBusinessAccess(businessId);
      const d = db();
      if (!(r.amount > 0)) throw new Error('Escribí el monto que pagaste.');
      if (d.reports.filter((x) => x.businessId === businessId && x.status === 'pending').length >= 5) throw new Error('Ya tenés varios pagos informados en revisión. Esperá a que se confirmen.');
      let receiptPath = '';
      if (r.receipt) {
        receiptPath = await new Promise<string>((res, rej) => {
          const fr = new FileReader();
          fr.onload = () => res(String(fr.result));
          fr.onerror = () => rej(new Error('No se pudo leer el comprobante.'));
          fr.readAsDataURL(r.receipt!);
        });
      }
      const rep: PaymentReport = {
        id: uid(),
        businessId,
        amount: Math.round(r.amount),
        months: r.months,
        app: r.app.slice(0, 60),
        reference: r.reference.slice(0, 80),
        receiptPath,
        note: r.note.slice(0, 300),
        status: 'pending',
        reviewNote: '',
        createdAt: now(),
        reviewedAt: null,
      };
      d.reports.push(rep);
      event(d, businessId, 'pago_informado', `Pago informado: $${rep.amount} por ${rep.app || 'transferencia'}`);
      save(d);
      return delay(rep);
    },
    async listPaymentReports(businessId) {
      const u = requireUser();
      if (businessId) requireBusinessAccess(businessId);
      else if (u.role !== 'superadmin') throw new Error('Solo el administrador puede ver todos.');
      return delay(
        db()
          .reports.filter((r) => !businessId || r.businessId === businessId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      );
    },
    async receiptUrl(path) {
      return path;
    },
    async listMyPayments(businessId) {
      requireBusinessAccess(businessId);
      return delay(db().payments.filter((p) => p.businessId === businessId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    },

    async listBusinesses() {
      requireAdmin();
      const d = db();
      const today = todayISO();
      const monthStart = today.slice(0, 8) + '01';
      return delay(
        d.businesses
          .map((b) => {
            const pays = d.payments.filter((p) => p.businessId === b.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt));
            return {
              business: b,
              state: accessState(b, today),
              daysLeft: diffDays(b.paidUntil, today),
              ordersThisMonth: d.orders.filter((o) => o.businessId === b.id && o.createdAt.slice(0, 10) >= monthStart).length,
              lastPayment: pays[0] ?? null,
            };
          })
          .sort((a, b) => a.business.name.localeCompare(b.business.name)),
      );
    },
    async createBusiness(input) {
      requireAdmin();
      const d = db();
      const b = createBusinessRecord(d, input);
      if (input.withSampleData) addCatalog(d, b);
      event(d, b.id, 'alta', `Alta con plantilla ${getTemplate(input.template).name}${input.trialDays ? ` y ${input.trialDays} días gratis` : ''}`);
      save(d);
      return delay(b);
    },
    async duplicateBusiness(sourceId, name, slug, ownerEmail, ownerPassword) {
      requireAdmin();
      const d = db();
      const src = findBusiness(sourceId);
      const b = createBusinessRecord(d, { template: src.template, name, slug, plan: src.plan, whatsapp: src.whatsapp, theme: src.theme, trialDays: 0, ownerEmail, ownerPassword });
      Object.assign(b, { settings: structuredClone(src.settings), theme: structuredClone(src.theme), tagline: src.tagline, logoUrl: src.logoUrl, coverUrl: src.coverUrl });
      const catMap = new Map<string, string>();
      d.categories
        .filter((c) => c.businessId === src.id)
        .forEach((c) => {
          const id = uid();
          catMap.set(c.id, id);
          d.categories.push({ ...c, id, businessId: b.id });
        });
      d.products
        .filter((p) => p.businessId === src.id)
        .forEach((p) => d.products.push({ ...structuredClone(p), id: uid(), businessId: b.id, categoryId: p.categoryId ? (catMap.get(p.categoryId) ?? null) : null }));
      event(d, b.id, 'alta', `Duplicado de ${src.name}`);
      save(d);
      return delay(b);
    },
    async importCatalog(businessId, rows, replace) {
      requireAdmin();
      const d = db();
      if (replace) {
        d.products = d.products.filter((p) => p.businessId !== businessId);
        d.categories = d.categories.filter((c) => c.businessId !== businessId);
      }
      const cats = d.categories.filter((c) => c.businessId === businessId);
      let pos = d.products.filter((p) => p.businessId === businessId).length;
      for (const r of rows) {
        let c = cats.find((x) => x.name.toLowerCase() === r.category.toLowerCase());
        if (!c) {
          c = { id: uid(), businessId, name: r.category, position: cats.length, active: true };
          cats.push(c);
          d.categories.push(c);
        }
        d.products.push({ id: uid(), businessId, categoryId: c.id, name: r.name, description: r.description, price: r.price, imageUrl: '', active: true, inStock: true, position: pos++, options: [] });
      }
      event(d, businessId, 'catalogo', `Importados ${rows.length} productos${replace ? ' (reemplazo)' : ''}`);
      save(d);
      return delay(rows.length);
    },
    async adminUpdateBusiness(id, patch) {
      requireAdmin();
      const d = db();
      const b = findBusiness(id);
      if (patch.slug && patch.slug !== b.slug) {
        if (!validSlug(patch.slug)) throw new Error('Link inválido.');
        if (d.businesses.some((x) => x.slug === patch.slug)) throw new Error('Ese link ya está en uso.');
      }
      if (patch.plan && patch.plan !== b.plan) event(d, id, 'plan', `Cambio de plan: ${b.plan} → ${patch.plan}`);
      Object.assign(b, patch);
      save(d);
      return delay(b);
    },
    async setStatus(id, status) {
      requireAdmin();
      const d = db();
      const b = findBusiness(id);
      b.status = status;
      event(d, id, 'estado', { active: 'Reactivado', suspended: 'Suspendido a mano', cancelled: 'Dado de baja' }[status]);
      save(d);
      return delay(b);
    },
    async giveDays(id, days, note) {
      requireAdmin();
      const d = db();
      const b = findBusiness(id);
      const { to } = extendPaidUntil(b, days);
      b.paidUntil = to;
      b.courtesy = true;
      event(d, id, 'cortesia', `Regalados ${days} días (hasta ${to})${note ? ` — ${note}` : ''}`);
      save(d);
      return delay(b);
    },
    async registerPayment(id, p) {
      requireAdmin();
      const d = db();
      const b = findBusiness(id);
      if (!(p.amount >= 0) || !(p.days > 0)) throw new Error('Monto o días inválidos.');
      const pay = applyPayment(d, b, p.amount, p.method, p.days, p.note, null);
      save(d);
      return delay(pay);
    },
    async reviewPaymentReport(id, approve, note) {
      requireAdmin();
      const d = db();
      const r = d.reports.find((x) => x.id === id);
      if (!r) throw new Error('Pago informado no encontrado.');
      if (r.status !== 'pending') throw new Error('Ese pago ya fue revisado.');
      const b = findBusiness(r.businessId);
      if (approve) {
        applyPayment(d, b, r.amount, 'transfer', d.platform.periodDays * r.months, [r.app, r.reference, note].filter(Boolean).join(' · '), `report:${r.id}`);
        r.status = 'approved';
      } else {
        r.status = 'rejected';
        event(d, b.id, 'pago_rechazado', `Pago informado rechazado${note ? `: ${note}` : ''}`);
      }
      r.reviewNote = note;
      r.reviewedAt = now();
      save(d);
      return delay(r);
    },
    async listPayments(businessId) {
      requireAdmin();
      return delay(
        db()
          .payments.filter((p) => !businessId || p.businessId === businessId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      );
    },
    async listEvents(businessId) {
      requireAdmin();
      return delay(
        db()
          .events.filter((e) => e.businessId === businessId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      );
    },
    async createOwner(businessId, email, password) {
      requireAdmin();
      const d = db();
      const b = findBusiness(businessId);
      if (password.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
      if (d.users.some((u) => u.email.toLowerCase() === email.trim().toLowerCase())) throw new Error('Ya existe un usuario con ese email.');
      d.users.push({ id: uid(), email: email.trim(), password, role: 'owner', businessId });
      b.ownerEmail = email.trim();
      save(d);
    },
    async setOwnerEmail(businessId, email) {
      requireAdmin();
      const d = db();
      const b = findBusiness(businessId);
      const e = email.trim();
      if (!/^\S+@\S+\.\S+$/.test(e)) throw new Error('Email inválido.');
      const u = d.users.find((x) => x.businessId === businessId);
      if (!u) throw new Error('El comercio no tiene usuario.');
      if (d.users.some((x) => x !== u && x.email.toLowerCase() === e.toLowerCase())) throw new Error('Ya existe un usuario con ese email.');
      u.email = e;
      b.ownerEmail = e;
      event(d, businessId, 'acceso', `Email del dueño cambiado a ${e}`);
      save(d);
      return delay(b);
    },
    async setOwnerPassword(businessId, password) {
      requireAdmin();
      if (password.length < 8) throw new Error('Mínimo 8 caracteres.');
      const u = db().users.find((x) => x.businessId === businessId);
      if (!u) throw new Error('El comercio no tiene usuario.');
      u.password = password;
      save();
    },
    async updatePlan(plan) {
      requireAdmin();
      const d = db();
      d.plans = d.plans.map((p) => (p.code === plan.code ? plan : p));
      save(d);
      return delay(plan);
    },
    async updatePlatform(s) {
      requireAdmin();
      db().platform = s;
      save();
      return delay(s);
    },
  };
}
