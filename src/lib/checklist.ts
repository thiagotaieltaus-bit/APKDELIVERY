// Pendientes de configuración de una tienda. Se puede guardar a medias: esta
// lista muestra lo que falta para que la tienda funcione bien.
import { hasPremium } from './domain';
import type { Business, Product } from './types';

export interface SetupIssue {
  id: string;
  label: string;
  detail: string;
  critical: boolean;
  /** Pantalla del panel donde se resuelve (relativa a /panel). */
  to: string;
}

export function waReady(whatsapp: string): boolean {
  return whatsapp.replace(/\D/g, '').length >= 10;
}

export function setupIssues(b: Business, products: Product[] | null): SetupIssue[] {
  const s = b.settings;
  const out: SetupIssue[] = [];
  const add = (id: string, critical: boolean, label: string, detail: string, to: string) => out.push({ id, critical, label, detail, to });

  if (!waReady(b.whatsapp)) add('wa', true, 'Falta el WhatsApp que recibe los pedidos', 'Sin un número completo (con código de país) la tienda no puede recibir pedidos.', '/panel/tienda');
  if (products && !products.some((p) => p.active)) add('products', true, 'No hay productos visibles', 'Cargá al menos un producto para que la tienda muestre algo.', '/panel/productos');
  if (!Object.values(s.paymentMethods).some(Boolean)) add('pay', true, 'No hay medios de pago activos', 'Elegí al menos uno: efectivo, transferencia, link o tarjeta.', '/panel/tienda');
  if (!s.delivery.enabled && !s.delivery.pickup) add('delivery', true, 'No hay envío ni retiro', 'Activá envíos, retiro en el local o ambos.', '/panel/tienda');
  if (s.useHours && !Object.values(s.hours).some((d) => d.open && d.ranges.length)) add('hours', true, 'No hay ningún día con horario', 'La tienda figura siempre cerrada. Cargá horarios o desactivá “Usar horarios”.', '/panel/tienda');
  if (s.paymentMethods.transfer && !s.transferAlias.trim()) add('alias', false, 'Transferencia sin alias', 'El cliente no ve a dónde transferir; vas a tener que pasárselo por WhatsApp.', '/panel/tienda');
  if (s.delivery.pickup && !b.address.trim()) add('address', false, 'Falta la dirección del local', 'Los clientes que eligen retiro no saben a dónde ir.', '/panel/tienda');
  if (!b.logoUrl) add('logo', false, 'Sin logo', 'Con tu logo la tienda se ve más profesional.', '/panel/apariencia');
  if (products) {
    const noPrice = products.filter((p) => p.active && p.price <= 0 && !p.options.some((g) => g.choices.some((c) => c.price > 0)));
    if (noPrice.length) add('price', false, `${noPrice.length === 1 ? 'Un producto' : `${noPrice.length} productos`} con precio $0`, noPrice.slice(0, 3).map((p) => p.name || 'Sin nombre').join(', '), '/panel/productos');
    const emptyGroups = products.filter((p) => p.options.some((g) => g.choices.filter((c) => c.name.trim()).length === 0));
    if (emptyGroups.length) add('options', false, 'Opciones sin completar', `Hay grupos de opciones vacíos en: ${emptyGroups.slice(0, 3).map((p) => p.name || 'Sin nombre').join(', ')}.`, '/panel/productos');
  }
  // Respaldo de ventas: los pedidos se guardan 30 días. Se avisa si pasaron 25 días sin bajar el Excel
  // (solo a quien tiene Ventas y ya lleva ese tiempo usando Geskko).
  const ref = s.lastExport ?? b.createdAt?.slice(0, 10);
  if (hasPremium(b) && ref && Date.now() - Date.parse(ref) >= 25 * 86400000)
    add('backup', false, 'Descargá el respaldo de tus ventas', 'Guardamos solo los últimos 30 días de pedidos. Bajá el Excel desde Ventas y guardalo.', '/panel/ventas');
  return out.sort((a, c) => Number(c.critical) - Number(a.critical));
}
