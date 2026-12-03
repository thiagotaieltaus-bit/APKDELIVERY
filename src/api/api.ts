// Contrato único de acceso a datos. Hay dos implementaciones:
//  - local.ts: modo demo, todo en el navegador (localStorage). Sirve para probar sin cuentas.
//  - supabase.ts: producción. Las reglas críticas (precios, vencimientos,
//    permisos) corren en la base de datos.

import type { Busy } from '../lib/booking';
import type {
  Business,
  BusinessEvent,
  BusinessSummary,
  CatalogImportRow,
  Category,
  MembershipMethod,
  MembershipPayment,
  NewBusinessInput,
  Order,
  OrderInput,
  OrderStatus,
  PaymentReport,
  Plan,
  PlatformSettings,
  Product,
  PublicStore,
  Session,
  TrackedOrder,
} from '../lib/types';

/** La tienda se creó pero no se pudo crear el usuario del dueño. */
export class OwnerSetupError extends Error {
  businessId: string;
  constructor(message: string, businessId: string) {
    super(message);
    this.businessId = businessId;
  }
}

export interface CreatedOrder {
  order: Order;
  premium: boolean;
}

export interface Api {
  mode: 'demo' | 'supabase';

  // Sesión
  getSession(): Promise<Session | null>;
  signIn(email: string, password: string): Promise<Session>;
  signOut(): Promise<void>;

  // Público
  getPlatform(): Promise<PlatformSettings>;
  listPlans(): Promise<Plan[]>;
  getStore(slug: string): Promise<PublicStore | null>;
  createOrder(slug: string, input: OrderInput): Promise<CreatedOrder>;
  /** Turnos ya tomados entre dos instantes (ISO), sin datos de clientes. */
  bookingBusy(slug: string, from: string, to: string): Promise<Busy[]>;
  trackOrder(token: string): Promise<TrackedOrder | null>;

  // Comercio (dueño o superadmin)
  getBusiness(id: string): Promise<Business>;
  updateBusiness(id: string, patch: Partial<Pick<Business, 'name' | 'tagline' | 'whatsapp' | 'address' | 'instagram' | 'logoUrl' | 'coverUrl' | 'theme' | 'settings'>>): Promise<Business>;
  listCategories(businessId: string): Promise<Category[]>;
  saveCategory(c: Category): Promise<Category>;
  deleteCategory(id: string): Promise<void>;
  listProducts(businessId: string): Promise<Product[]>;
  saveProduct(p: Product): Promise<Product>;
  deleteProduct(id: string): Promise<void>;
  uploadImage(businessId: string, file: Blob): Promise<string>;
  listOrders(businessId: string, opts?: { from?: string; to?: string; limit?: number }): Promise<Order[]>;
  updateOrder(id: string, patch: { status?: OrderStatus; paid?: boolean; priority?: number }): Promise<Order>;
  /** Borra un pedido (si no estaba entregado ni cancelado, devuelve el stock). */
  deleteOrder(id: string): Promise<void>;
  subscribeOrders(businessId: string, onChange: () => void): () => void;
  listMyPayments(businessId: string): Promise<MembershipPayment[]>;
  /** Link de pago de Mercado Pago para la cuota (meses por adelantado). */
  createCheckout(businessId: string, months: number): Promise<{ url: string }>;
  reportPayment(businessId: string, r: { amount: number; months: number; app: string; reference: string; note: string; receipt?: Blob | null }): Promise<PaymentReport>;
  listPaymentReports(businessId?: string): Promise<PaymentReport[]>;
  receiptUrl(path: string): Promise<string>;

  // Superadmin
  listBusinesses(): Promise<BusinessSummary[]>;
  createBusiness(input: NewBusinessInput): Promise<Business>;
  duplicateBusiness(sourceId: string, name: string, slug: string, ownerEmail: string, ownerPassword: string): Promise<Business>;
  importCatalog(businessId: string, rows: CatalogImportRow[], replace: boolean): Promise<number>;
  adminUpdateBusiness(id: string, patch: Partial<Pick<Business, 'slug' | 'plan' | 'graceDays' | 'adminNotes' | 'template' | 'premiumUntil'>>): Promise<Business>;
  setStatus(id: string, status: Business['status']): Promise<Business>;
  giveDays(id: string, days: number, note: string): Promise<Business>;
  registerPayment(id: string, p: { amount: number; method: MembershipMethod; days: number; note: string }): Promise<MembershipPayment>;
  listPayments(businessId?: string): Promise<MembershipPayment[]>;
  listEvents(businessId: string): Promise<BusinessEvent[]>;
  setOwnerPassword(businessId: string, password: string): Promise<void>;
  createOwner(businessId: string, email: string, password: string): Promise<void>;
  setOwnerEmail(businessId: string, email: string): Promise<Business>;
  updatePlan(plan: Plan): Promise<Plan>;
  updatePlatform(s: PlatformSettings): Promise<PlatformSettings>;
  reviewPaymentReport(id: string, approve: boolean, note: string): Promise<PaymentReport>;
}
