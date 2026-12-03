// Agenda de turnos: lo reservado para hoy y los próximos días, en orden de horario.
import { CalendarDays, CheckCircle2, Clock, Phone, XCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api';
import { useConfirm } from '../../components/Confirm';
import { PageHead } from '../../components/Layout';
import { EmptyState, PageSkeleton, useAsync, useToast } from '../../components/ui';
import { WhatsAppIcon } from '../../components/WhatsApp';
import { bookingOf, durationLabel } from '../../lib/booking';
import { addDays, money, todayISO, waLink } from '../../lib/domain';
import type { Order } from '../../lib/types';
import { usePanel } from './Panel';

const WD = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** Fecha y hora de Argentina (UTC-3) de un instante. */
const local = (iso: string) => new Date(Date.parse(iso) - 3 * 3600000).toISOString();

export default function Agenda() {
  const { business: b } = usePanel();
  const toast = useToast();
  const confirm = useConfirm();
  const today = todayISO();
  const [showPast, setShowPast] = useState(false);
  const { data, setData, reload } = useAsync(() => api.listOrders(b.id, { limit: 2000 }), [b.id]);
  useEffect(() => api.subscribeOrders(b.id, reload), [b.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const days = useMemo(() => {
    const from = showPast ? addDays(today, -7) : today;
    const list = (data ?? []).filter((o) => o.appointmentAt && local(o.appointmentAt).slice(0, 10) >= from).sort((x, y) => x.appointmentAt!.localeCompare(y.appointmentAt!));
    const map = new Map<string, Order[]>();
    for (const o of list) {
      const d = local(o.appointmentAt!).slice(0, 10);
      map.set(d, [...(map.get(d) ?? []), o]);
    }
    return [...map.entries()];
  }, [data, today, showPast]);

  if (!data) return <PageSkeleton />;
  const cfg = bookingOf(b.settings);
  const upcoming = days.filter(([d]) => d >= today).reduce((n, [, l]) => n + l.filter((o) => o.status !== 'cancelled').length, 0);

  async function set(o: Order, patch: { status: Order['status'] }) {
    try {
      const upd = await api.updateOrder(o.id, patch);
      setData((data ?? []).map((x) => (x.id === o.id ? upd : x)));
      toast(patch.status === 'cancelled' ? 'Turno cancelado: el horario quedó libre' : 'Turno marcado como atendido');
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  }

  const dayTitle = (d: string) => (d === today ? 'Hoy' : d === addDays(today, 1) ? 'Mañana' : WD[new Date(`${d}T12:00:00Z`).getUTCDay()]);

  return (
    <>
      <PageHead
        title="Agenda"
        sub={`${upcoming} ${upcoming === 1 ? 'turno reservado' : 'turnos reservados'} desde hoy · turnos cada ${cfg.stepMin} min · ${cfg.capacity === 1 ? '1 cliente a la vez' : `${cfg.capacity} clientes a la vez`}`}
        actions={
          <button className="btn sm" onClick={() => setShowPast((v) => !v)}>
            {showPast ? 'Ocultar días pasados' : 'Ver la semana pasada'}
          </button>
        }
      />
      {days.length === 0 ? (
        <div className="card">
          <EmptyState icon={<CalendarDays />} title="Todavía no hay turnos" text="Cuando un cliente reserve desde tu tienda, el turno aparece acá y te llega por WhatsApp." />
        </div>
      ) : (
        <div className="stack-lg">
          {days.map(([d, list]) => (
            <section key={d} className="card agenda-day">
              <div className="agenda-head">
                <h3>
                  {dayTitle(d)} <span className="muted">{Number(d.slice(8, 10))} de {MONTHS[Number(d.slice(5, 7)) - 1]}</span>
                </h3>
                <span className="muted small">{list.filter((o) => o.status !== 'cancelled').length} turnos</span>
              </div>
              <div className="agenda-list">
                {list.map((o) => {
                  const start = local(o.appointmentAt!).slice(11, 16);
                  const end = local(new Date(Date.parse(o.appointmentAt!) + (o.appointmentMin ?? 0) * 60000).toISOString()).slice(11, 16);
                  const off = o.status === 'cancelled';
                  const done = o.status === 'delivered';
                  return (
                    <div key={o.id} className={`agenda-row ${off ? 'off' : ''} ${done ? 'done' : ''}`}>
                      <div className="agenda-time">
                        <strong>{start}</strong>
                        <span>{end}</span>
                      </div>
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="row nowrap" style={{ gap: 8 }}>
                          <strong className="truncate">{o.customerName}</strong>
                          {off && <span className="badge bad">Cancelado</span>}
                          {done && <span className="badge ok">Atendido</span>}
                        </div>
                        <div className="small muted truncate">
                          {o.items.map((it) => `${it.quantity > 1 ? `${it.quantity} × ` : ''}${it.name}`).join(' + ')} · {durationLabel(o.appointmentMin ?? 0)} · {money(o.total)}
                        </div>
                      </div>
                      <div className="row nowrap agenda-actions">
                        <a className="btn sm icon" href={waLink(o.phone, `Hola ${o.customerName.split(' ')[0]}, te escribimos de ${b.name} por tu turno del ${dayTitle(d).toLowerCase()} a las ${start}.`)} target="_blank" rel="noreferrer" title="Escribirle por WhatsApp" aria-label="Escribirle por WhatsApp">
                          <WhatsAppIcon size={16} />
                        </a>
                        <a className="btn sm icon hide-xs" href={`tel:${o.phone}`} title="Llamar" aria-label="Llamar">
                          <Phone />
                        </a>
                        {!off && !done && (
                          <>
                            <button className="btn sm icon" title="Marcar como atendido" aria-label="Marcar como atendido" onClick={() => set(o, { status: 'delivered' })}>
                              <CheckCircle2 />
                            </button>
                            <button
                              className="btn sm icon"
                              title="Cancelar turno (libera el horario)"
                              aria-label="Cancelar turno"
                              onClick={async () => {
                                if (await confirm({ title: `¿Cancelar el turno de ${o.customerName}?`, text: `El horario de las ${start} vuelve a quedar libre en tu tienda. Avisale al cliente por WhatsApp.`, confirmLabel: 'Cancelar turno', cancelLabel: 'Volver', danger: true }))
                                  set(o, { status: 'cancelled' });
                              }}
                            >
                              <XCircle />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
      <p className="muted small" style={{ marginTop: 14 }}>
        <Clock size={14} style={{ verticalAlign: -2, marginRight: 4 }} />Los horarios, la duración de cada servicio y cuántos clientes atendés a la vez se cambian en <b>Horarios y datos</b> y en <b>Servicios y precios</b>.
      </p>
    </>
  );
}
