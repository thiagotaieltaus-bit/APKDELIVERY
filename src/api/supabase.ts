// Implementación de producción sobre Supabase.

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { OwnerSetupError, type Api } from './api';
import { DEFAULT_PREPAY } from '../lib/domain';
import { getTemplate, optionsFromTemplate, settingsFromTemplate, BASE_THEME } from '../lib/templates';
import type {
  Business,
  BusinessEvent,
  Category,
  MembershipPayment,
  Order,
  PaymentReport,
  Plan,
  PlatformSettings,
  Product,
  Session,
} from '../lib/types';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const toBusiness = (r: Row): Business => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  tagline: r.tagline ?? '',
  template: r.template,
  plan: r.plan,
  status: r.status,
  paidUntil: r.paid_until,
  premiumUntil: r.premium_until ?? null,
  courtesy: !!r.courtesy,
  graceDays: r.grace_days,
  whatsapp: r.whatsapp ?? '',
  address: r.address ?? '',
  instagram: r.instagram ?? '',
  logoUrl: r.logo_url ?? '',
  coverUrl: r.cover_url ?? '',
  theme: { ...BASE_THEME, ...r.theme },
  settings: { ...settingsFromTemplate('generico'), ...r.settings },
  ownerEmail: r.owner_email ?? '',
  adminNotes: r.admin_notes ?? '',
  createdAt: r.created_at,
});

const toCategory = (r: Row): Category => ({ id: r.id, businessId: r.business_id, name: r.name, position: r.position, active: r.active });
const fromCategory = (c: Category) => ({ id: c.id, business_id: c.businessId, name: c.name, position: c.position, active: c.active });

const toProduct = (r: Row): Product => ({
  id: r.id,
  businessId: r.business_id,
  categoryId: r.category_id,
  name: r.name,
  description: r.description ?? '',
  price: r.price,
  imageUrl: r.image_url ?? '',
  active: r.active,
  inStock: r.in_stock,
  trackStock: !!r.track_stock,
  stock: r.stock ?? 0,
  // undefined si la base todavía no tiene la columna (migración de turnos sin correr)
  durationMin: r.duration_min ?? undefined,
  position: r.position,
  options: r.options ?? [],
});
const fromProduct = (p: Product) => ({
  id: p.id,
  business_id: p.businessId,
  category_id: p.categoryId,
  name: p.name,
  description: p.description,
  price: Math.round(p.price),
  image_url: p.imageUrl,
  active: p.active,
  in_stock: p.inStock,
  track_stock: !!p.trackStock,
  stock: Math.max(0, Math.floor(p.stock ?? 0)),
  ...(p.durationMin !== undefined ? { duration_min: Math.max(0, Math.floor(p.durationMin)) } : {}),
  position: p.position,
  options: p.options,
});

const toOrder = (r: Row): Order => ({
  id: r.id,
  businessId: r.business_id,
  number: r.number,
  trackingToken: r.tracking_token,
  customerName: r.customer_name,
  phone: r.phone,
  fulfillment: r.fulfillment,
  address: r.address,
  zoneName: r.zone_name,
  timeSlot: r.time_slot,
  paymentMethod: r.payment_method,
  notes: r.notes,
  items: r.items,
  subtotal: r.subtotal,
  discount: r.discount ?? 0,
  promotions: r.promotions ?? [],
  deliveryFee: r.delivery_fee,
  total: r.total,
  status: r.status,
  priority: r.priority ?? 0,
  paid: r.paid,
  appointmentAt: r.appointment_at ?? null,
  appointmentMin: r.appointment_min ?? 0,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const toPayment = (r: Row): MembershipPayment => ({
  id: r.id,
  businessId: r.business_id,
  amount: r.amount,
  method: r.method,
  days: r.days,
  externalId: r.external_id,
  note: r.note,
  periodFrom: r.period_from,
  periodTo: r.period_to,
  createdAt: r.created_at,
});

const toReport = (r: Row): PaymentReport => ({
  id: r.id,
  businessId: r.business_id,
  amount: r.amount,
  months: r.months,
  app: r.app ?? '',
  reference: r.reference ?? '',
  receiptPath: r.receipt_path ?? '',
  note: r.note ?? '',
  status: r.status,
  reviewNote: r.review_note ?? '',
  createdAt: r.created_at,
  reviewedAt: r.reviewed_at,
});

const toPlan = (r: Row): Plan => ({ code: r.code, name: r.name, priceMonthly: r.price_monthly, description: r.description, features: r.features ?? [] });
const toPlatform = (r: Row): PlatformSettings => ({
  brandName: r.brand_name,
  setupFee: r.setup_fee,
  defaultGraceDays: r.default_grace_days,
  periodDays: r.period_days,
  adminWhatsapp: r.admin_whatsapp,
  transferAlias: r.transfer_alias,
  contactEmail: r.contact_email ?? '',
  styles: { custom: r.style_presets?.custom ?? [], names: r.style_presets?.names ?? {} },
  mpEnabled: !!r.mp_enabled,
  prepayDiscounts: r.prepay_discounts ?? { ...DEFAULT_PREPAY },
  premiumTrialDays: r.premium_trial_days ?? 7,
});

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

/** Comprime en el navegador a WebP (máx. 1200 px, ~100 KB) antes de subir. */
export async function compressImage(file: Blob, maxSide = 1200, quality = 0.8): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo comprimir.'))), 'image/webp', quality));
}

export function createSupabaseApi(url: string, anonKey: string): Api {
  const sb: SupabaseClient = createClient(url, anonKey);

  async function session(): Promise<Session | null> {
    const { data } = await sb.auth.getSession();
    const user = data.session?.user;
    if (!user) return null;
    const prof = check(await sb.from('profiles').select('*').eq('user_id', user.id).maybeSingle()) as Row | null;
    if (!prof) return null;
    return { userId: user.id, email: user.email ?? '', role: prof.role, businessId: prof.business_id };
  }

  async function callAdminUsers(body: Record<string, unknown>) {
    return callFn('admin-users', body);
  }

  async function callFn(name: string, body: Record<string, unknown>) {
    const { data, error } = await sb.functions.invoke(name, { body });
    if (error) {
      const res = (error as any).context as Response | undefined;
      if (!res || res.status === 404) throw new Error(`Falta publicar la función "${name}" en Supabase (Edge Functions). Ver docs/PUESTA-EN-PRODUCCION.md.`);
      let msg = error.message;
      try {
        msg = (await res.json()).error ?? msg;
      } catch {
        /* sin cuerpo */
      }
      throw new Error(msg);
    }
    return data;
  }

  return {
    mode: 'supabase',

    getSession: session,
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw new Error('Email o contraseña incorrectos.');
      const s = await session();
      if (!s) throw new Error('Tu usuario no tiene un comercio asignado.');
      return s;
    },
    async signOut() {
      await sb.auth.signOut();
    },

    async getPlatform() {
      return toPlatform(check(await sb.from('platform_settings').select('*').eq('id', 1).single()));
    },
    async listPlans() {
      return check(await sb.from('plans').select('*').order('price_monthly')).map(toPlan);
    },
    async getStore(slug) {
      const data = check(await sb.rpc('get_public_store', { p_slug: slug })) as Row | null;
      if (!data) return null;
      const business = toBusiness(data.business);
      return {
        business,
        state: data.state,
        premium: data.premium,
        categories: (data.categories as Row[]).map(toCategory),
        products: (data.products as Row[]).map(toProduct),
      };
    },
    async createOrder(slug, input) {
      const data = check(await sb.rpc('create_order', { p_slug: slug, p_input: input })) as Row;
      return { order: toOrder(data.order), premium: data.premium };
    },
    async bookingBusy(slug, from, to) {
      const data = check(await sb.rpc('booking_busy', { p_slug: slug, p_from: from, p_to: to })) as Row[] | null;
      return (data ?? []).map((x) => ({ at: x.at, min: x.min }));
    },
    async trackOrder(token) {
      const data = check(await sb.rpc('track_order', { p_token: token })) as Row | null;
      if (!data) return null;
      return { order: toOrder(data.order), businessName: data.business_name, businessSlug: data.business_slug, whatsapp: data.whatsapp, theme: { ...BASE_THEME, ...data.theme }, address: data.address ?? '', transferAlias: data.transfer_alias ?? '' };
    },

    async getBusiness(id) {
      return toBusiness(check(await sb.from('businesses').select('*').eq('id', id).single()));
    },
    async updateBusiness(id, patch) {
      const row: Row = {};
      const map: Record<string, string> = { logoUrl: 'logo_url', coverUrl: 'cover_url' };
      for (const [k, v] of Object.entries(patch)) row[map[k] ?? k] = v;
      return toBusiness(check(await sb.from('businesses').update(row).eq('id', id).select('*').single()));
    },
    async listCategories(businessId) {
      return check(await sb.from('categories').select('*').eq('business_id', businessId).order('position')).map(toCategory);
    },
    async saveCategory(c) {
      return toCategory(check(await sb.from('categories').upsert(fromCategory(c)).select('*').single()));
    },
    async deleteCategory(id) {
      check(await sb.from('categories').delete().eq('id', id));
    },
    async listProducts(businessId) {
      return check(await sb.from('products').select('*').eq('business_id', businessId).order('position')).map(toProduct);
    },
    async saveProduct(p) {
      return toProduct(check(await sb.from('products').upsert(fromProduct(p)).select('*').single()));
    },
    async deleteProduct(id) {
      check(await sb.from('products').delete().eq('id', id));
    },
    async uploadImage(businessId, file) {
      const path = `${businessId}/${crypto.randomUUID()}.webp`;
      check(await sb.storage.from('images').upload(path, file, { contentType: 'image/webp', cacheControl: '31536000' }));
      return sb.storage.from('images').getPublicUrl(path).data.publicUrl;
    },
    async listOrders(businessId, opts) {
      // Supabase devuelve como máximo 1000 filas por consulta: se pide por páginas.
      const limit = opts?.limit ?? 500;
      const out: Order[] = [];
      for (let start = 0; start < limit; start += 1000) {
        let q = sb
          .from('orders')
          .select('*')
          .eq('business_id', businessId)
          .order('created_at', { ascending: false })
          .range(start, Math.min(limit, start + 1000) - 1);
        if (opts?.from) q = q.gte('created_at', opts.from);
        if (opts?.to) q = q.lt('created_at', opts.to);
        const rows = check(await q).map(toOrder);
        out.push(...rows);
        if (rows.length < 1000) break;
      }
      return out;
    },
    async updateOrder(id, patch) {
      // Ordenar a mano no cuenta como "actualizado" (no cambia los tiempos del pedido).
      const touch = patch.status !== undefined || patch.paid !== undefined ? { updated_at: new Date().toISOString() } : {};
      return toOrder(check(await sb.from('orders').update({ ...patch, ...touch }).eq('id', id).select('*').single()));
    },
    async deleteOrder(id) {
      check(await sb.from('orders').delete().eq('id', id));
    },
    subscribeOrders(businessId, onChange) {
      const ch = sb
        .channel(`orders-${businessId}-${Math.random().toString(36).slice(2, 10)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `business_id=eq.${businessId}` }, () => onChange())
        .subscribe();
      // Respaldo por si se corta la conexión en tiempo real.
      const t = setInterval(onChange, 30000);
      return () => {
        clearInterval(t);
        sb.removeChannel(ch);
      };
    },
    async createCheckout(businessId, months) {
      const data = (await callFn('mp-checkout', { businessId, months, returnUrl: location.origin })) as { url: string };
      if (!data?.url) throw new Error('Mercado Pago no devolvió el link de pago.');
      return { url: data.url };
    },
    async reportPayment(businessId, r) {
      let path = '';
      if (r.receipt) {
        const ext = r.receipt.type === 'application/pdf' ? 'pdf' : r.receipt.type === 'image/png' ? 'png' : r.receipt.type === 'image/webp' ? 'webp' : 'jpg';
        path = `${businessId}/${crypto.randomUUID()}.${ext}`;
        check(await sb.storage.from('comprobantes').upload(path, r.receipt, { contentType: r.receipt.type || 'image/jpeg' }));
      }
      const row = check(
        await sb.rpc('report_payment', { p_business: businessId, p_amount: Math.round(r.amount), p_months: r.months, p_app: r.app, p_reference: r.reference, p_receipt_path: path, p_note: r.note }),
      ) as Row;
      return toReport(row);
    },
    async listPaymentReports(businessId) {
      let q = sb.from('payment_reports').select('*').order('created_at', { ascending: false }).limit(300);
      if (businessId) q = q.eq('business_id', businessId);
      const res = await q;
      // Si todavía no se corrió la migración de cobros, no rompe la pantalla.
      if (res.error && /payment_reports/.test(res.error.message)) return [];
      return check(res).map(toReport);
    },
    async receiptUrl(path) {
      const { data, error } = await sb.storage.from('comprobantes').createSignedUrl(path, 600);
      if (error || !data) throw new Error(error?.message ?? 'No se pudo abrir el comprobante.');
      return data.signedUrl;
    },
    async reviewPaymentReport(id, approve, note) {
      return toReport(check(await sb.rpc('admin_review_report', { p_id: id, p_approve: approve, p_note: note })) as Row);
    },
    async listMyPayments(businessId) {
      return check(await sb.from('membership_payments').select('*').eq('business_id', businessId).order('created_at', { ascending: false })).map(toPayment);
    },

    async listBusinesses() {
      const data = check(await sb.rpc('admin_list_businesses')) as Row[];
      return data.map((r) => ({
        business: toBusiness(r.business),
        state: r.state,
        daysLeft: r.days_left,
        ordersThisMonth: r.orders_this_month,
        lastPayment: r.last_payment ? toPayment(r.last_payment) : null,
      }));
    },
    async createBusiness(input) {
      const t = getTemplate(input.template);
      const catalog = input.withSampleData
        ? t.catalog.map((c) => ({ category: c.category, products: c.products.map((p) => ({ name: p.name, description: p.description, price: p.price, image_url: p.image ?? '', options: optionsFromTemplate(p.options) })) }))
        : [];
      const row = check(
        await sb.rpc('admin_create_business', {
          p: {
            slug: input.slug,
            name: input.name,
            tagline: t.tagline,
            template: t.key,
            plan: input.plan,
            whatsapp: input.whatsapp,
            cover_url: input.withSampleData ? t.cover : '',
            theme: { ...BASE_THEME, ...t.theme, ...input.theme },
            settings: settingsFromTemplate(t.key),
            owner_email: input.ownerEmail,
            trial_days: input.trialDays,
            catalog,
          },
        }),
      ) as Row;
      // Duración de los servicios de ejemplo (plantilla de turnos)
      if (input.withSampleData)
        for (const p of t.catalog.flatMap((c) => c.products).filter((x) => x.durationMin))
          await sb.from('products').update({ duration_min: p.durationMin }).eq('business_id', row.id).eq('name', p.name);
      try {
        if (input.ownerEmail.trim()) await callAdminUsers({ action: 'create_owner', businessId: row.id, email: input.ownerEmail, password: input.ownerPassword });
      } catch (e) {
        throw new OwnerSetupError((e as Error).message, row.id);
      }
      return toBusiness(row);
    },
    async duplicateBusiness(sourceId, name, slug, ownerEmail, ownerPassword) {
      const row = check(await sb.rpc('admin_duplicate_business', { p_source: sourceId, p_name: name, p_slug: slug, p_owner_email: ownerEmail })) as Row;
      try {
        if (ownerEmail.trim()) await callAdminUsers({ action: 'create_owner', businessId: row.id, email: ownerEmail, password: ownerPassword });
      } catch (e) {
        throw new OwnerSetupError((e as Error).message, row.id);
      }
      return toBusiness(row);
    },
    async importCatalog(businessId, rows, replace) {
      return check(await sb.rpc('admin_import_catalog', { p_business: businessId, p_rows: rows, p_replace: replace })) as number;
    },
    async adminUpdateBusiness(id, patch) {
      return toBusiness(check(await sb.rpc('admin_update_business', { p_id: id, p_patch: patch })) as Row);
    },
    async setStatus(id, status) {
      return toBusiness(check(await sb.rpc('admin_set_status', { p_id: id, p_status: status })) as Row);
    },
    async giveDays(id, days, note) {
      return toBusiness(check(await sb.rpc('admin_give_days', { p_id: id, p_days: days, p_note: note })) as Row);
    },
    async registerPayment(id, p) {
      return toPayment(check(await sb.rpc('admin_register_payment', { p_id: id, p_amount: p.amount, p_method: p.method, p_days: p.days, p_note: p.note })) as Row);
    },
    async listPayments(businessId) {
      let q = sb.from('membership_payments').select('*').order('created_at', { ascending: false }).limit(500);
      if (businessId) q = q.eq('business_id', businessId);
      return check(await q).map(toPayment);
    },
    async listEvents(businessId) {
      return check(await sb.from('business_events').select('*').eq('business_id', businessId).order('created_at', { ascending: false })).map(
        (r: Row): BusinessEvent => ({ id: r.id, businessId: r.business_id, type: r.type, detail: r.detail, createdAt: r.created_at }),
      );
    },
    async createOwner(businessId, email, password) {
      await callAdminUsers({ action: 'create_owner', businessId, email: email.trim(), password });
    },
    async setOwnerEmail(businessId, email) {
      await callAdminUsers({ action: 'set_email', businessId, email: email.trim() });
      return toBusiness(check(await sb.from('businesses').select('*').eq('id', businessId).single()));
    },
    async setOwnerPassword(businessId, password) {
      await callAdminUsers({ action: 'set_password', businessId, password });
    },
    async updatePlan(plan) {
      return toPlan(
        check(await sb.from('plans').update({ name: plan.name, price_monthly: plan.priceMonthly, description: plan.description, features: plan.features }).eq('code', plan.code).select('*').single()),
      );
    },
    async updatePlatform(s) {
      return toPlatform(
        check(
          await sb
            .from('platform_settings')
            .update({ brand_name: s.brandName, setup_fee: s.setupFee, default_grace_days: s.defaultGraceDays, period_days: s.periodDays, admin_whatsapp: s.adminWhatsapp, transfer_alias: s.transferAlias, contact_email: s.contactEmail, style_presets: s.styles, mp_enabled: s.mpEnabled, prepay_discounts: s.prepayDiscounts, premium_trial_days: s.premiumTrialDays })
            .eq('id', 1)
            .select('*')
            .single(),
        ),
      );
    },
  };
}
