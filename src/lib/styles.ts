// Estilos de fábrica: 5 por rubro. Cada uno es solo una combinación de opciones
// del tema, así que el comercio puede partir de uno y ajustar lo que quiera.
// Referencias generales: menús digitales con la foto como protagonista y botón
// de pedido muy visible (gastronomía), tiendas editoriales de foto grande
// (indumentaria) y listas densas con botón de agregar (almacenes).

import type { StyleLibrary, StylePreset, Theme } from './types';

const P = (id: string, category: string, name: string, description: string, theme: Theme): StylePreset => ({ id, category, name, description, theme: { ...theme, presetId: id } });

export const STYLE_CATEGORIES: { key: string; label: string }[] = [
  { key: 'gastronomia', label: 'Gastronomía' },
  { key: 'indumentaria', label: 'Indumentaria' },
  { key: 'servicios', label: 'Comercio general' },
  { key: 'turnos', label: 'Turnos y servicios' },
  { key: 'generico', label: 'Genérico' },
];

export const BUILTIN_STYLES: StylePreset[] = [
  // Gastronomía
  P('gas-clasico', 'gastronomia', 'Pizzería clásica', 'Rojo intenso, fotos grandes y tarjetas suaves. Ideal para pizzerías y rotiserías.', {
    primary: '#dc2626', secondary: '#1c1917', font: 'redondeada', cardStyle: 'grid', radius: 'md', imageSize: 'm', motion: 'subtle', surface: 'light', hero: 'cover', buttons: 'rounded',
  }),
  P('gas-bodegon', 'gastronomia', 'Bodegón', 'Carta sin fotos sobre papel crema, letra clásica y bordes rectos.', {
    primary: '#9a3412', secondary: '#292524', font: 'clasica', cardStyle: 'menu', radius: 'none', imageSize: 's', motion: 'none', surface: 'cream', hero: 'centered', buttons: 'square',
  }),
  P('gas-street', 'gastronomia', 'Street food', 'Fondo oscuro, amarillo fuerte y letra condensada. Para hamburgueserías y food trucks.', {
    primary: '#facc15', secondary: '#0a0a0a', font: 'condensada', cardStyle: 'grid', radius: 'sm', imageSize: 'l', motion: 'subtle', surface: 'dark', hero: 'cover', buttons: 'square',
  }),
  P('gas-cafe', 'gastronomia', 'Café de especialidad', 'Tonos tierra, letra elegante y fotos protagonistas en una columna.', {
    primary: '#7c5a3a', secondary: '#2b2118', font: 'elegante', cardStyle: 'magazine', radius: 'sm', imageSize: 'l', motion: 'subtle', surface: 'cream', hero: 'centered', buttons: 'pill',
  }),
  P('gas-saludable', 'gastronomia', 'Fresco y saludable', 'Verde, blanco y aire. Para ensaladas, bowls y viandas.', {
    primary: '#16a34a', secondary: '#14532d', font: 'geometrica', cardStyle: 'list', radius: 'lg', imageSize: 'm', motion: 'subtle', surface: 'light', hero: 'compact', buttons: 'pill',
  }),
  // Indumentaria
  P('ind-minimal', 'indumentaria', 'Minimal blanco', 'Blanco y negro, bordes rectos y fotos grandes. Que hable la ropa.', {
    primary: '#111111', secondary: '#111111', font: 'geometrica', cardStyle: 'grid', radius: 'none', imageSize: 'l', motion: 'none', surface: 'light', hero: 'compact', buttons: 'square',
  }),
  P('ind-boutique', 'indumentaria', 'Boutique elegante', 'Crema y dorado con letra editorial. Para tiendas de diseño.', {
    primary: '#a16207', secondary: '#1c1917', font: 'editorial', cardStyle: 'magazine', radius: 'none', imageSize: 'l', motion: 'subtle', surface: 'cream', hero: 'centered', buttons: 'square',
  }),
  P('ind-urbano', 'indumentaria', 'Urbano', 'Oscuro, letra condensada y acento fucsia. Streetwear y sneakers.', {
    primary: '#ec4899', secondary: '#000000', font: 'condensada', cardStyle: 'grid', radius: 'sm', imageSize: 'l', motion: 'subtle', surface: 'dark', hero: 'cover', buttons: 'square',
  }),
  P('ind-pastel', 'indumentaria', 'Pastel', 'Rosa suave, letra redondeada y bordes muy curvos. Ropa infantil y lencería.', {
    primary: '#db2777', secondary: '#831843', font: 'redondeada', cardStyle: 'grid', radius: 'lg', imageSize: 'm', motion: 'full', surface: 'light', hero: 'cover', buttons: 'pill',
  }),
  P('ind-deportivo', 'indumentaria', 'Deportivo', 'Azul eléctrico y naranja, letra técnica. Ropa deportiva y suplementos.', {
    primary: '#2563eb', secondary: '#0f172a', font: 'tecnica', cardStyle: 'compact', radius: 'sm', imageSize: 'm', motion: 'subtle', surface: 'light', hero: 'cover', buttons: 'rounded',
  }),
  // Comercio general
  P('com-almacen', 'servicios', 'Almacén de barrio', 'Lista compacta para muchos productos, verde y simple.', {
    primary: '#15803d', secondary: '#14532d', font: 'moderna', cardStyle: 'list', radius: 'sm', imageSize: 's', motion: 'none', surface: 'light', hero: 'compact', buttons: 'rounded',
  }),
  P('com-dietetica', 'servicios', 'Dietética natural', 'Papel crema, tonos tierra y letra serif. Granel, frutos secos y hierbas.', {
    primary: '#65a30d', secondary: '#3f2d1c', font: 'elegante', cardStyle: 'list', radius: 'md', imageSize: 'm', motion: 'subtle', surface: 'cream', hero: 'cover', buttons: 'pill',
  }),
  P('com-kiosco', 'servicios', 'Kiosco express', 'Amarillo y negro, grilla densa para pedir rápido.', {
    primary: '#eab308', secondary: '#111827', font: 'condensada', cardStyle: 'compact', radius: 'sm', imageSize: 's', motion: 'none', surface: 'light', hero: 'compact', buttons: 'square',
  }),
  P('com-regaleria', 'servicios', 'Regalería', 'Violeta suave, fotos grandes y detalles redondeados.', {
    primary: '#7c3aed', secondary: '#3b0764', font: 'redondeada', cardStyle: 'magazine', radius: 'lg', imageSize: 'm', motion: 'full', surface: 'light', hero: 'cover', buttons: 'pill',
  }),
  P('com-ferreteria', 'servicios', 'Ferretería', 'Naranja de trabajo, bordes rectos y lista clara con precios grandes.', {
    primary: '#ea580c', secondary: '#1f2937', font: 'tecnica', cardStyle: 'list', radius: 'none', imageSize: 's', motion: 'none', surface: 'light', hero: 'compact', buttons: 'square',
  }),
  // Genérico
  P('gen-clasico', 'generico', 'Clásico azul', 'El estilo base de Geskko: claro, prolijo y equilibrado.', {
    primary: '#2563eb', secondary: '#0f172a', font: 'moderna', cardStyle: 'grid', radius: 'md', imageSize: 'm', motion: 'subtle', surface: 'light', hero: 'cover', buttons: 'rounded',
  }),
  P('gen-oscuro', 'generico', 'Moderno oscuro', 'Fondo oscuro con acento violeta. Llamativo de noche.', {
    primary: '#8b5cf6', secondary: '#0b0b12', font: 'tecnica', cardStyle: 'grid', radius: 'md', imageSize: 'm', motion: 'subtle', surface: 'dark', hero: 'cover', buttons: 'rounded',
  }),
  P('gen-minimal', 'generico', 'Minimal gris', 'Sin adornos: gris, bordes rectos y sin animaciones.', {
    primary: '#374151', secondary: '#111827', font: 'moderna', cardStyle: 'list', radius: 'none', imageSize: 'm', motion: 'none', surface: 'light', hero: 'compact', buttons: 'square',
  }),
  P('gen-vibrante', 'generico', 'Vibrante', 'Naranja y fucsia, curvas y movimiento. Para marcas jóvenes.', {
    primary: '#f97316', secondary: '#be185d', font: 'geometrica', cardStyle: 'grid', radius: 'lg', imageSize: 'l', motion: 'full', surface: 'light', hero: 'cover', buttons: 'pill',
  }),
  P('gen-elegante', 'generico', 'Elegante', 'Verde profundo sobre crema con letra editorial.', {
    primary: '#166534', secondary: '#1c1917', font: 'editorial', cardStyle: 'magazine', radius: 'sm', imageSize: 'l', motion: 'subtle', surface: 'cream', hero: 'centered', buttons: 'square',
  }),
];

/** Estilos de fábrica (con los nombres que haya cambiado el administrador) + los guardados. */
export function allStyles(lib?: StyleLibrary): StylePreset[] {
  const names = lib?.names ?? {};
  return [...BUILTIN_STYLES.map((s) => ({ ...s, name: names[s.id] ?? s.name })), ...(lib?.custom ?? []).map((s) => ({ ...s, custom: true }))];
}

/** Compara dos temas ignorando el estilo de origen. */
export function sameTheme(a: Theme, b: Theme): boolean {
  const keys: (keyof Theme)[] = ['primary', 'secondary', 'font', 'cardStyle', 'radius', 'imageSize', 'motion', 'surface', 'hero', 'buttons'];
  return keys.every((k) => (a[k] ?? '') === (b[k] ?? ''));
}
