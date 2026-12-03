// Plantillas de arranque. "generico" es la base de todo: cualquier rubro
// parte de ella y solo pisa lo que necesita (textos, colores, opciones de
// ejemplo). Para sumar un rubro nuevo alcanza con agregar una entrada acá.

import { DEFAULT_MESSAGES, uid } from './domain';
import type { BusinessSettings, DayHours, OptionGroup, Theme } from './types';

export interface TemplateOption {
  name: string;
  type: 'single' | 'multi';
  required: boolean;
  max?: number;
  choices: { name: string; price: number }[];
}

export interface BusinessTemplate {
  key: string;
  name: string;
  description: string;
  theme: Theme;
  settings: Partial<BusinessSettings>;
  tagline: string;
  /** Portada de ejemplo (public/demo). */
  cover: string;
  catalog: { category: string; products: { name: string; description: string; price: number; image?: string; durationMin?: number; options?: TemplateOption[] }[] }[];
}

const allDays = (ranges: DayHours['ranges'], closed: number[] = []): Record<string, DayHours> =>
  Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), { open: !closed.includes(d), ranges: closed.includes(d) ? [] : ranges }]));

export function baseSettings(): BusinessSettings {
  return {
    labels: { catalog: 'Catálogo', cta: 'Hacer pedido' },
    hours: allDays([{ from: '09:00', to: '20:00' }], [0]),
    closedOn: null,
    useHours: true,
    delivery: { enabled: true, pickup: true, fee: 0, zones: [], minOrder: 0 },
    paymentMethods: { cash: true, transfer: true, mercadopago: false, card: false },
    transferAlias: '',
    timeSlots: ['Lo antes posible'],
    orderFields: { notes: 'optional', timeSlot: 'optional' },
    messages: { ...DEFAULT_MESSAGES },
  };
}

export const BASE_THEME: Theme = { primary: '#2563eb', secondary: '#0f172a', font: 'moderna', cardStyle: 'grid', radius: 'md', imageSize: 'm', motion: 'subtle', surface: 'light', hero: 'cover', buttons: 'rounded', presetId: 'gen-clasico' };

export const TEMPLATES: BusinessTemplate[] = [
  {
    key: 'generico',
    cover: '/demo/portada-generica.svg',
    name: 'Genérico',
    description: 'Base neutra para cualquier rubro. Se adapta con textos, colores y opciones.',
    theme: BASE_THEME,
    tagline: 'Hacé tu pedido online y te respondemos por WhatsApp',
    settings: {},
    catalog: [
      {
        category: 'Destacados',
        products: [
          { name: 'Producto de ejemplo',
            image: '/demo/producto-caja.svg', description: 'Descripción breve del producto.', price: 10000 },
          {
            name: 'Producto con variantes',
            image: '/demo/producto-bolsa.svg',
            description: 'Muestra cómo funcionan las variantes y los adicionales.',
            price: 15000,
            options: [
              { name: 'Variante', type: 'single', required: true, choices: [{ name: 'Opción A', price: 0 }, { name: 'Opción B', price: 2000 }] },
              { name: 'Adicionales', type: 'multi', required: false, max: 3, choices: [{ name: 'Adicional 1', price: 500 }, { name: 'Adicional 2', price: 800 }] },
            ],
          },
        ],
      },
      { category: 'Otros', products: [{ name: 'Otro producto',
            image: '/demo/producto-regalo.svg', description: '', price: 5000 }] },
    ],
  },
  {
    key: 'gastronomia',
    cover: '/demo/portada-gastronomia.svg',
    name: 'Gastronomía',
    description: 'Pizzerías, hamburgueserías, rotiserías, cafeterías. Tamaños, extras, delivery por zonas.',
    theme: { primary: '#dc2626', secondary: '#1c1917', font: 'redondeada', cardStyle: 'grid', radius: 'md', imageSize: 'm', motion: 'subtle', surface: 'light', hero: 'cover', buttons: 'rounded', presetId: 'gas-clasico' },
    tagline: 'Pedí online, te lo llevamos caliente',
    settings: {
      labels: { catalog: 'Menú', cta: 'Hacer pedido' },
      hours: allDays([{ from: '19:30', to: '23:59' }], [1]),
      delivery: {
        enabled: true,
        pickup: true,
        fee: 0,
        zones: [
          { id: uid(), name: 'Centro', fee: 1500 },
          { id: uid(), name: 'Barrios cercanos', fee: 2500 },
        ],
        minOrder: 0,
      },
      timeSlots: ['Lo antes posible', '20:30 a 21:00', '21:00 a 21:30', '21:30 a 22:00', '22:00 a 22:30'],
    },
    catalog: [
      {
        category: 'Pizzas',
        products: [
          {
            name: 'Muzzarella',
            image: '/landing/food/muzzarella.svg',
            description: 'Salsa de tomate, muzzarella y aceitunas.',
            price: 9500,
            options: [
              { name: 'Tamaño', type: 'single', required: true, choices: [{ name: 'Grande', price: 0 }, { name: 'Chica', price: -2500 }] },
              { name: 'Extras', type: 'multi', required: false, max: 4, choices: [{ name: 'Doble muzzarella', price: 2000 }, { name: 'Jamón', price: 1500 }, { name: 'Huevo', price: 800 }] },
            ],
          },
          {
            name: 'Napolitana',
            image: '/landing/food/napolitana.svg',
            description: 'Muzzarella, tomate en rodajas, ajo y albahaca fresca.',
            price: 11000,
            options: [{ name: 'Tamaño', type: 'single', required: true, choices: [{ name: 'Grande', price: 0 }, { name: 'Chica', price: -2500 }] }],
          },
          {
            name: 'Especial',
            image: '/landing/food/especial.svg',
            description: 'Muzzarella, jamón cocido, morrones asados y aceitunas.',
            price: 12500,
            options: [{ name: 'Tamaño', type: 'single', required: true, choices: [{ name: 'Grande', price: 0 }, { name: 'Chica', price: -2500 }] }],
          },
        ],
      },
      {
        category: 'Empanadas',
        products: [
          {
            name: 'Empanadas',
            image: '/landing/food/empanadas.svg',
            description: 'Al horno. Elegí la cantidad y los gustos.',
            price: 7200,
            options: [
              { name: 'Cantidad', type: 'single', required: true, choices: [{ name: 'Media docena', price: 0 }, { name: 'Docena', price: 6000 }] },
              { name: 'Gustos', type: 'multi', required: false, max: 0, choices: [{ name: 'Carne', price: 0 }, { name: 'Jamón y queso', price: 0 }, { name: 'Pollo', price: 0 }, { name: 'Humita', price: 0 }] },
            ],
          },
        ],
      },
      {
        category: 'Bebidas',
        products: [
          { name: 'Gaseosa 1,5 L',
            image: '/landing/food/cola.svg', description: 'Cola, lima-limón o naranja.', price: 3500 },
          { name: 'Cerveza 1 L',
            image: '/landing/food/cerveza.svg', description: 'Rubia bien fría.', price: 4500 },
        ],
      },
    ],
  },
  {
    key: 'indumentaria',
    cover: '/demo/portada-indumentaria.svg',
    name: 'Indumentaria',
    description: 'Ropa, calzado y accesorios. Talles y colores, envío a domicilio o retiro.',
    theme: { primary: '#111111', secondary: '#111111', font: 'geometrica', cardStyle: 'grid', radius: 'none', imageSize: 'l', motion: 'none', surface: 'light', hero: 'compact', buttons: 'square', presetId: 'ind-minimal' },
    tagline: 'Elegí, pedí y coordinamos el envío por WhatsApp',
    settings: {
      labels: { catalog: 'Catálogo', cta: 'Comprar' },
      hours: allDays([{ from: '10:00', to: '19:00' }], [0]),
      useHours: false,
      delivery: { enabled: true, pickup: true, fee: 3000, zones: [], minOrder: 0 },
      timeSlots: [],
      orderFields: { notes: 'optional', timeSlot: 'off' },
      paymentMethods: { cash: true, transfer: true, mercadopago: true, card: false },
    },
    catalog: [
      {
        category: 'Remeras',
        products: [
          {
            name: 'Remera básica',
            image: '/demo/remera.svg',
            description: 'Algodón peinado 24/1.',
            price: 14000,
            options: [
              { name: 'Talle', type: 'single', required: true, choices: ['S', 'M', 'L', 'XL'].map((t) => ({ name: t, price: 0 })) },
              { name: 'Color', type: 'single', required: true, choices: ['Negro', 'Blanco', 'Gris'].map((t) => ({ name: t, price: 0 })) },
            ],
          },
        ],
      },
      {
        category: 'Buzos',
        products: [
          {
            name: 'Buzo canguro',
            image: '/demo/buzo.svg',
            description: 'Frisa invisible, capucha y bolsillo.',
            price: 32000,
            options: [{ name: 'Talle', type: 'single', required: true, choices: ['S', 'M', 'L', 'XL', 'XXL'].map((t) => ({ name: t, price: 0 })) }],
          },
        ],
      },
    ],
  },
  {
    key: 'servicios',
    cover: '/demo/portada-comercio.svg',
    name: 'Comercio general',
    description: 'Almacenes, dietéticas, kioscos, regalerías. Lista compacta y pedido mínimo.',
    theme: { primary: '#15803d', secondary: '#14532d', font: 'moderna', cardStyle: 'list', radius: 'sm', imageSize: 's', motion: 'none', surface: 'light', hero: 'compact', buttons: 'rounded', presetId: 'com-almacen' },
    tagline: 'Armá tu pedido y te lo preparamos',
    settings: {
      labels: { catalog: 'Productos', cta: 'Hacer pedido' },
      delivery: { enabled: true, pickup: true, fee: 1500, zones: [], minOrder: 8000 },
      timeSlots: ['Mañana (9 a 13)', 'Tarde (16 a 20)'],
    },
    catalog: [
      {
        category: 'Almacén',
        products: [
          { name: 'Yerba 1 kg',
            image: '/demo/yerba.svg', description: '', price: 4800 },
          { name: 'Aceite girasol 1,5 L',
            image: '/demo/aceite.svg', description: '', price: 3900 },
        ],
      },
      {
        category: 'Frutos secos',
        products: [
          {
            name: 'Mix de frutos secos',
            image: '/demo/frutos-secos.svg',
            description: 'Nueces, almendras, pasas.',
            price: 3500,
            options: [{ name: 'Peso', type: 'single', required: true, choices: [{ name: '250 g', price: 0 }, { name: '500 g', price: 3200 }, { name: '1 kg', price: 9500 }] }],
          },
        ],
      },
    ],
  },
  {
    key: 'turnos',
    cover: '/demo/portada-turnos.svg',
    name: 'Turnos y servicios',
    description: 'Barberías, uñas, tatuajes, masajes, estética, peluquerías. El cliente reserva día y horario.',
    theme: { primary: '#b45309', secondary: '#1f2937', font: 'elegante', cardStyle: 'list', radius: 'md', imageSize: 's', motion: 'subtle', surface: 'light', hero: 'cover', buttons: 'rounded' },
    tagline: 'Reservá tu turno en un minuto',
    settings: {
      labels: { catalog: 'Servicios', cta: 'Reservar turno' },
      hours: allDays([{ from: '10:00', to: '20:00' }], [0]),
      delivery: { enabled: false, pickup: true, fee: 0, zones: [], minOrder: 0 },
      timeSlots: [],
      booking: { enabled: true, stepMin: 30, capacity: 1, daysAhead: 14, minNoticeMin: 60 },
    },
    catalog: [
      {
        category: 'Servicios',
        products: [
          { name: 'Corte', description: 'Corte a máquina y tijera, con lavado.', price: 9000, durationMin: 30 },
          { name: 'Corte y barba', description: 'Corte completo y perfilado de barba con toalla caliente.', price: 13000, durationMin: 60 },
          { name: 'Barba', description: 'Perfilado y arreglo de barba.', price: 6000, durationMin: 30 },
        ],
      },
      {
        category: 'Extras',
        products: [{ name: 'Lavado y peinado', description: '', price: 3500, durationMin: 15 }],
      },
    ],
  },
];

export function getTemplate(key: string): BusinessTemplate {
  return TEMPLATES.find((t) => t.key === key) ?? TEMPLATES[0];
}

/** Configuración inicial de un comercio: base genérica + lo que pisa el rubro. */
export function settingsFromTemplate(key: string): BusinessSettings {
  const t = getTemplate(key);
  const base = baseSettings();
  const s = structuredClone(t.settings);
  return {
    ...base,
    ...s,
    labels: { ...base.labels, ...s.labels },
    // ids nuevos para que cada comercio tenga sus propias zonas
    delivery: { ...base.delivery, ...s.delivery, zones: (s.delivery?.zones ?? []).map((z) => ({ ...z, id: uid() })) },
    paymentMethods: { ...base.paymentMethods, ...s.paymentMethods },
    orderFields: { ...base.orderFields, ...s.orderFields },
    messages: { ...base.messages, ...s.messages },
  };
}

export function optionsFromTemplate(opts: TemplateOption[] = []): OptionGroup[] {
  return opts.map((o) => ({
    id: uid(),
    name: o.name,
    type: o.type,
    required: o.required,
    max: o.max ?? 0,
    choices: o.choices.map((c) => ({ id: uid(), name: c.name, price: c.price })),
  }));
}
