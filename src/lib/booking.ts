// Turnos: qué días y horarios se pueden reservar. La misma regla está en la base de datos
// (public.booking_check), que es la que decide al confirmar el turno.
import { addDays, closureOn, todayISO } from './domain';
import type { BookingSettings, BusinessSettings, OrderItemInput, Product } from './types';

export const DEFAULT_BOOKING: BookingSettings = { enabled: false, stepMin: 30, capacity: 1, daysAhead: 14, minNoticeMin: 60 };

export function bookingOf(s: BusinessSettings): BookingSettings {
  return { ...DEFAULT_BOOKING, ...s.booking };
}

export function isBooking(s: BusinessSettings): boolean {
  return !!s.booking?.enabled;
}

/** Turno ya tomado (solo el horario, sin datos del cliente). */
export interface Busy {
  at: string; // ISO
  min: number;
}

/** Argentina no tiene horario de verano: UTC-3 fijo. */
export function localToISO(date: string, time: string): string {
  return new Date(`${date}T${time}:00-03:00`).toISOString();
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const toHHMM = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

/** Duración total del turno: suma de los servicios elegidos (mínimo un intervalo). */
export function serviceMinutes(items: OrderItemInput[], products: Product[], step: number): number {
  const total = items.reduce((s, it) => s + Math.max(0, products.find((p) => p.id === it.productId)?.durationMin ?? 0) * it.quantity, 0);
  return total > 0 ? total : step;
}

/** Franjas del día [desde, hasta) en minutos. Sin horarios cargados: de 9 a 20. */
function dayRanges(s: BusinessSettings, date: string): [number, number][] {
  if (closureOn(s, date)) return [];
  if (!s.useHours) return [[9 * 60, 20 * 60]];
  const d = s.hours[String(weekdayOf(date))];
  if (!d?.open) return [];
  return d.ranges.map((r) => {
    const f = toMin(r.from);
    const t = toMin(r.to);
    return [f, t > f ? t : 24 * 60] as [number, number];
  });
}

/** Días (desde hoy) en los que se puede reservar. */
export function bookingDays(s: BusinessSettings, now: Date = new Date()): string[] {
  const b = bookingOf(s);
  const today = todayISO(now);
  const out: string[] = [];
  for (let i = 0; i <= b.daysAhead; i++) {
    const d = addDays(today, i);
    if (dayRanges(s, d).length) out.push(d);
  }
  return out;
}

/** Horarios libres de un día para un turno de `duration` minutos. */
export function freeSlots(s: BusinessSettings, date: string, duration: number, busy: Busy[], now: Date = new Date()): string[] {
  const b = bookingOf(s);
  const step = Math.max(5, b.stepMin);
  const earliest = now.getTime() + b.minNoticeMin * 60000;
  const out: string[] = [];
  for (const [f, t] of dayRanges(s, date)) {
    for (let m = f; m + duration <= t; m += step) {
      const time = toHHMM(m);
      const start = Date.parse(localToISO(date, time));
      if (start < earliest) continue;
      const end = start + duration * 60000;
      const taken = busy.filter((x) => {
        const bs = Date.parse(x.at);
        return bs < end && bs + x.min * 60000 > start;
      }).length;
      if (taken < Math.max(1, b.capacity)) out.push(time);
    }
  }
  return out;
}

export function durationLabel(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

