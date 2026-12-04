// Tipos del dominio. Son los mismos para el modo demo (localStorage) y para Supabase.

export type PlanCode = 'basic' | 'premium';

/** Estado que fija el administrador a mano. */
export type BusinessStatus = 'active' | 'suspended' | 'cancelled';

/** Estado efectivo, calculado a partir de la fecha "pagado hasta". */
export type AccessState = 'active' | 'courtesy' | 'grace' | 'suspended' | 'cancelled';

export type FontKey = 'moderna' | 'clasica' | 'redondeada' | 'condensada' | 'geometrica' | 'elegante' | 'editorial' | 'tecnica' | 'manuscrita';
/** grid: tarjetas · list: lista con foto · magazine: foto grande · compact: grilla densa · menu: carta sin fotos */
export type CardStyle = 'grid' | 'list' | 'magazine' | 'compact' | 'menu';
export type Radius = 'none' | 'sm' | 'md' | 'lg';
export type ImageSize = 's' | 'm' | 'l';
export type Motion = 'none' | 'subtle' | 'full';
export type Surface = 'light' | 'cream' | 'dark';
export type HeroStyle = 'cover' | 'compact' | 'centered';
export type ButtonShape = 'square' | 'rounded' | 'pill';

export interface Theme {
  primary: string;
  secondary: string;
  font: FontKey;
  cardStyle: CardStyle;
  radius?: Radius;
  imageSize?: ImageSize;
  motion?: Motion;
  surface?: Surface;
  hero?: HeroStyle;
  buttons?: ButtonShape;
  /** Estilo del que partió (solo informativo). */
  presetId?: string;
}

export interface TimeRange {
  from: string; // "HH:MM"
  to: string; // "HH:MM" (si es menor que from, cruza la medianoche)
}

export interface DayHours {
  open: boolean;
  ranges: TimeRange[];
}

/** Turnos (barberías, uñas, tatuajes, masajes…): el cliente reserva día y horario en vez de pedir. */
export interface BookingSettings {
  enabled: boolean;
  /** Cada cuántos minutos arranca un turno (15, 20, 30, 60). */
  stepMin: number;
  /** Cuántos clientes se atienden a la vez (sillas, camillas, profesionales). */
  capacity: number;
  /** Hasta cuántos días adelante se puede reservar. */
  daysAhead: number;
  /** Anticipación mínima en minutos (ej. 60 = no se puede reservar para dentro de menos de una hora). */
  minNoticeMin: number;
}

export interface Closure {
  id: string;
  date: string; // YYYY-MM-DD
  reason: string;
}

/**
 * percent: % de descuento en productos · nxm: lleva N paga M (2x1, 3x2) · second: 2da unidad al X %
 * order: % sobre todo el pedido (con mínimo y/o medio de pago, ej. 10 % pagando en efectivo).
 */
export type PromoKind = 'percent' | 'nxm' | 'second' | 'order';

export interface Promotion {
  id: string;
  name: string;
  kind: PromoKind;
  active: boolean;
  percent: number;
  buy: number;
  pay: number;
  /** Si los dos están vacíos, aplica a todos los productos. */
  productIds: string[];
  categoryIds: string[];
  minSubtotal: number;
  /** Solo con este medio de pago ('' = cualquiera). */
  payment: '' | PaymentMethodKey;
  /** Días de la semana (0 = domingo). Vacío = todos los días. */
  days: number[];
  /** Último día de la promo (YYYY-MM-DD) o ''. */
  until: string;
}

export interface AppliedPromo {
  id: string;
  name: string;
  amount: number;
}

export interface DeliveryZone {
  id: string;
  name: string;
  fee: number;
}

export type FieldMode = 'off' | 'optional' | 'required';

export type HeaderInfoKey = 'whatsapp' | 'address' | 'alias' | 'hours' | 'delivery' | 'pickup' | 'instagram';

export type PaymentMethodKey = 'cash' | 'transfer' | 'mercadopago' | 'card';

export type OrderStatus = 'new' | 'accepted' | 'preparing' | 'on_the_way' | 'delivered' | 'cancelled';

export interface BusinessSettings {
  /** Textos que cambian según el rubro. */
  labels: {
    catalog: string; // "Menú", "Catálogo", "Productos"
    cta: string; // "Hacer pedido", "Comprar"
  };
  /** Horarios por día. Clave "0" = domingo ... "6" = sábado. */
  hours: Record<string, DayHours>;
  /** Fecha (YYYY-MM-DD) en la que el comercio cerró la tienda "por hoy". */
  closedOn: string | null;
  /** Motivo de "cerrar hoy" (se le muestra al cliente). */
  closedReason?: string;
  /** Fecha (YYYY-MM-DD) en la que el comercio abrió "fuera de horario": ese día la tienda toma pedidos. */
  openOn?: string | null;
  /** Promociones (Premium). */
  promotions?: Promotion[];
  /** Minutos que el comercio considera aceptables desde que entra un pedido hasta entregarlo (tablero Premium). */
  targetMinutes?: number;
  /** Datos que se muestran arriba en la tienda (por defecto, todos). */
  header?: Partial<Record<HeaderInfoKey, boolean>>;
  /** Turnos: si está activo, la tienda reserva turnos en lugar de tomar pedidos. */
  booking?: BookingSettings;
  /** Último día (YYYY-MM-DD) en que el comercio descargó el Excel de ventas. */
  lastExport?: string;
  /** Feriados y días sin atención, con el motivo que ve el cliente. */
  closures?: Closure[];
  /** Qué puede cambiar el comercio desde su panel (lo decide el administrador). */
  permissions?: { appearance?: boolean };
  /** Si es false, la tienda acepta pedidos fuera de horario (para rubros sin horario). */
  useHours: boolean;
  delivery: {
    enabled: boolean;
    pickup: boolean;
    fee: number; // costo fijo si no hay zonas
    zones: DeliveryZone[];
    minOrder: number;
  };
  paymentMethods: Record<PaymentMethodKey, boolean>;
  transferAlias: string;
  /** Link de pago del comercio (Mercado Pago, MODO, Ualá, etc.). Opcional. */
  paymentLink?: string;
  timeSlots: string[];
  orderFields: {
    notes: FieldMode;
    timeSlot: FieldMode;
  };
  /** Mensajes de WhatsApp por estado (Premium). Variables: {nombre} {numero} {comercio} {seguimiento} {total} */
  messages: Partial<Record<OrderStatus, string>>;
}

export interface Business {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  template: string;
  plan: PlanCode;
  status: BusinessStatus;
  paidUntil: string; // YYYY-MM-DD
  /** Prueba de Premium: hasta esta fecha tiene todas las funciones aunque su plan sea Básico. */
  premiumUntil: string | null;
  courtesy: boolean;
  graceDays: number;
  whatsapp: string;
  address: string;
  instagram: string;
  logoUrl: string;
  coverUrl: string;
  theme: Theme;
  settings: BusinessSettings;
  ownerEmail: string;
  adminNotes: string;
  createdAt: string;
}

export interface OptionChoice {
  id: string;
  name: string;
  price: number;
}

export interface OptionGroup {
  id: string;
  name: string;
  type: 'single' | 'multi';
  required: boolean;
  max: number; // 0 = sin límite (solo multi)
  choices: OptionChoice[];
}

export interface Category {
  id: string;
  businessId: string;
  name: string;
  position: number;
  active: boolean;
}

export interface Product {
  id: string;
  businessId: string;
  categoryId: string | null;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  active: boolean;
  inStock: boolean;
  /** Control de stock por cantidad (Premium). */
  trackStock?: boolean;
  stock?: number;
  /** Duración del servicio en minutos (solo para turnos). */
  durationMin?: number;
  position: number;
  options: OptionGroup[];
}

export interface OrderItemInput {
  productId: string;
  quantity: number;
  choices: string[]; // ids de OptionChoice
  note?: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  choices: { group: string; name: string; price: number }[];
  lineTotal: number;
  note: string;
  /** Se descontó del stock al crear el pedido (se devuelve si se cancela). */
  stocked?: boolean;
}

export interface OrderInput {
  customerName: string;
  phone: string;
  fulfillment: 'delivery' | 'pickup';
  address: string;
  zoneId: string;
  timeSlot: string;
  paymentMethod: PaymentMethodKey;
  notes: string;
  items: OrderItemInput[];
  /** Turno elegido (solo si el comercio usa turnos). */
  appointment?: { date: string; time: string };
}

export interface Order {
  id: string;
  businessId: string;
  number: number;
  trackingToken: string;
  customerName: string;
  phone: string;
  fulfillment: 'delivery' | 'pickup';
  address: string;
  zoneName: string;
  timeSlot: string;
  paymentMethod: PaymentMethodKey;
  notes: string;
  items: OrderItem[];
  subtotal: number;
  /** Descuento de promociones (ya restado del total). */
  discount: number;
  promotions: AppliedPromo[];
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  /** Orden manual dentro de cada columna del tablero (mayor = más arriba). */
  priority: number;
  paid: boolean;
  /** Turno reservado: fecha y hora de inicio (ISO) y duración en minutos. */
  appointmentAt?: string | null;
  appointmentMin?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Plan {
  code: PlanCode;
  name: string;
  priceMonthly: number;
  description: string;
  features: string[];
}

export interface StylePreset {
  id: string;
  name: string;
  category: string; // clave de plantilla (gastronomia, indumentaria, servicios, generico)
  description: string;
  theme: Theme;
  custom?: boolean;
}

/** Estilos guardados por el administrador y nombres cambiados de los estilos de fábrica. */
export interface StyleLibrary {
  custom: StylePreset[];
  names: Record<string, string>;
}

export interface PlatformSettings {
  brandName: string;
  setupFee: number;
  defaultGraceDays: number;
  periodDays: number;
  adminWhatsapp: string;
  transferAlias: string;
  contactEmail: string;
  styles: StyleLibrary;
  /** Cobro de cuotas con Mercado Pago activado (requiere la credencial en Supabase). */
  mpEnabled: boolean;
  /** Descuento (%) por pagar varios meses juntos. Claves "3", "6", "12". */
  prepayDiscounts: Record<string, number>;
  /** Días de prueba de Premium para los clientes nuevos del plan Básico. */
  premiumTrialDays: number;
}

export type ReportStatus = 'pending' | 'approved' | 'rejected';

/** Pago que informa un comercio (transferencia desde cualquier app o banco). */
export interface PaymentReport {
  id: string;
  businessId: string;
  amount: number;
  months: number;
  app: string;
  reference: string;
  receiptPath: string;
  note: string;
  status: ReportStatus;
  reviewNote: string;
  createdAt: string;
  reviewedAt: string | null;
}

export type MembershipMethod = 'transfer' | 'mercadopago' | 'cash' | 'other';

export interface MembershipPayment {
  id: string;
  businessId: string;
  amount: number;
  method: MembershipMethod;
  days: number;
  externalId: string | null;
  note: string;
  periodFrom: string;
  periodTo: string;
  createdAt: string;
}

export interface BusinessEvent {
  id: string;
  businessId: string;
  type: string;
  detail: string;
  createdAt: string;
}

export interface BusinessSummary {
  business: Business;
  state: AccessState;
  daysLeft: number;
  ordersThisMonth: number;
  lastPayment: MembershipPayment | null;
}

export interface Session {
  userId: string;
  email: string;
  role: 'superadmin' | 'owner';
  businessId: string | null;
}

export interface PublicStore {
  business: Business;
  state: AccessState;
  categories: Category[];
  products: Product[];
  premium: boolean;
}

export interface TrackedOrder {
  order: Order;
  businessName: string;
  businessSlug: string;
  whatsapp: string;
  theme: Theme;
  /** Dirección del local y alias para transferir (para mostrarlos en el seguimiento). */
  address?: string;
  transferAlias?: string;
}

export interface NewBusinessInput {
  template: string;
  name: string;
  slug: string;
  plan: PlanCode;
  whatsapp: string;
  theme?: Partial<Theme>;
  trialDays: number;
  ownerEmail: string;
  ownerPassword: string;
  withSampleData: boolean;
}

export interface CatalogImportRow {
  category: string;
  name: string;
  description: string;
  price: number;
}
