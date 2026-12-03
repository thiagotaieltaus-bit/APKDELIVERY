import { AlertTriangle, CalendarDays, CalendarOff, Check, CheckCircle2, ChevronRight, ClipboardList, Copy, ExternalLink, Info, Package } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import { Help } from '../../components/Help';
import { PageHead } from '../../components/Layout';
import { WithPreview } from '../../components/LivePreview';
import { formatDate, useAsync, useToast } from '../../components/ui';
import { DAY_NAMES, PAYMENT_LABEL, closureToday, diffDays, formatDayMonth, hoursSummary, isOpenNow, openedToday, money, nextOpenLabel, todayISO, upcomingClosures } from '../../lib/domain';
import { waReady } from '../../lib/checklist';
import type { PaymentMethodKey } from '../../lib/types';
import { CloseTodayButton } from './CloseToday';
import { usePanel } from './Panel';
import { isBooking } from '../../lib/booking';

const NO_CHANGES = {};

/** Inicio del panel del comercio: estado, datos clave y pendientes, con la tienda real al costado. */
export default function Home() {
  const { business: b, setBusiness, issues, premium } = usePanel();
  const [params] = useSearchParams();
  const toast = useToast();
  const orders = useAsync(() => (premium ? api.listOrders(b.id, { from: new Date(Date.now() - 24 * 3600 * 1000).toISOString() }) : Promise.resolve([])), [b.id, premium]);
  const open = isOpenNow(b.settings);
  const closure = closureToday(b.settings);
  const next = open ? null : nextOpenLabel(b.settings);
  const s = b.settings;
  const url = `${location.origin}/${b.slug}`;
  const link = (pathname: string) => ({ pathname, search: params.toString() });
  const today = new Date().getDay();
  const payments = (Object.keys(PAYMENT_LABEL) as PaymentMethodKey[]).filter((k) => s.paymentMethods[k]).map((k) => PAYMENT_LABEL[k]);
  const daysLeft = diffDays(b.paidUntil, todayISO());
  const critical = issues.filter((i) => i.critical);
  const pendingOrders = (orders.data ?? []).filter((o) => o.status === 'new').length;

  const rows: { label: string; value: React.ReactNode; to: string; bad?: boolean }[] = [
    {
      label: 'Link de tu tienda',
      value: (
        <span className="row nowrap" style={{ gap: 6, minWidth: 0 }}>
          <span className="truncate">{url.replace(/^https?:\/\//, '')}</span>
          <button
            className="btn ghost icon sm"
            aria-label="Copiar link"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                toast('Link copiado');
              } catch {
                toast('No se pudo copiar', 'bad');
              }
            }}
          >
            <Copy />
          </button>
        </span>
      ),
      to: '/panel/compartir',
    },
    { label: 'WhatsApp que recibe pedidos', value: waReady(b.whatsapp) ? `+${b.whatsapp.replace(/\D/g, '')}` : 'Falta cargarlo', to: '/panel/tienda', bad: !waReady(b.whatsapp) },
    { label: 'Alias para transferencias', value: s.paymentMethods.transfer ? s.transferAlias || 'Sin alias' : 'Transferencia desactivada', to: '/panel/tienda', bad: s.paymentMethods.transfer && !s.transferAlias },
    { label: 'Dirección del local', value: b.address || '—', to: '/panel/tienda' },
    { label: `Horario de hoy (${DAY_NAMES[today].toLowerCase()})`, value: s.useHours ? hoursSummary(s, today) : 'Abierto siempre (sin horarios)', to: '/panel/tienda' },
    {
      label: 'Entrega',
      value: [
        s.delivery.enabled ? `Envío ${s.delivery.zones.length ? `por zonas (${s.delivery.zones.length})` : s.delivery.fee ? money(s.delivery.fee) : 'sin cargo'}${s.delivery.minOrder ? ` · mínimo ${money(s.delivery.minOrder)}` : ''}` : null,
        s.delivery.pickup ? 'Retiro en el local' : null,
      ]
        .filter(Boolean)
        .join(' · ') || 'Ninguna',
      to: '/panel/tienda',
      bad: !s.delivery.enabled && !s.delivery.pickup,
    },
    { label: 'Medios de pago', value: payments.join(' · ') || 'Ninguno', to: '/panel/tienda', bad: payments.length === 0 },
    { label: 'Plan', value: `${premium ? 'Premium' : 'Básico'} · ${daysLeft >= 0 ? `vence el ${formatDate(b.paidUntil)}` : `venció el ${formatDate(b.paidUntil)}`}`, to: '/panel/plan', bad: daysLeft < 0 },
  ];

  return (
    <>
      <PageHead title={`Hola, ${b.name}`} sub="Así está tu tienda ahora. A la derecha la ves tal como la ven tus clientes." />
      <WithPreview slug={b.slug} patch={NO_CHANGES}>
        <div className="stack-lg">
          <section className={`status-hero ${open ? 'is-open' : 'is-closed'}`}>
            <div className="grow" style={{ minWidth: 220 }}>
              <div className="status-big">
                <span className="dot" /> {open ? 'Abierta ahora' : 'Cerrada ahora'}
              </div>
              <div className="muted small" style={{ marginTop: 4 }}>
                {open
                  ? openedToday(b.settings)
                    ? 'Abriste fuera de tu horario: recibís pedidos hasta las 23:59 de hoy o hasta que la cierres.'
                    : 'Tus clientes pueden hacer pedidos.'
                  : closure
                    ? `Hoy no atendés${closure.reason ? `: ${closure.reason}` : ''}.${next ? ` ${next}.` : ''}`
                    : `Fuera de horario.${next ? ` ${next}.` : ''}`}
              </div>
            </div>
            <div className="row">
              <CloseTodayButton business={b} onChange={setBusiness} />
              <Link className="btn" to={link('/panel/productos')}>
                <Package /> Menú y precios
              </Link>
              <a className="btn" href={`/${b.slug}`} target="_blank" rel="noreferrer">
                <ExternalLink /> Ver mi tienda
              </a>
            </div>
          </section>

          {isBooking(b.settings) ? (
            <Link to={link('/panel/agenda')} className="card hover row nowrap" style={{ color: 'inherit', textDecoration: 'none', padding: '0.9rem 1.1rem' }}>
              <div className="icon-tile tone-blue">
                <CalendarDays />
              </div>
              <div className="grow">
                <strong>Agenda de turnos</strong>
                <div className="muted xs">Los turnos reservados para hoy y los próximos días</div>
              </div>
              <ChevronRight size={18} className="muted" />
            </Link>
          ) : premium && (
            <Link to={link('/panel/pedidos')} className="card hover row nowrap" style={{ color: 'inherit', textDecoration: 'none', padding: '0.9rem 1.1rem' }}>
              <div className="icon-tile tone-blue">
                <ClipboardList />
              </div>
              <div className="grow">
                <strong>{pendingOrders ? `${pendingOrders} ${pendingOrders === 1 ? 'pedido nuevo' : 'pedidos nuevos'} sin aceptar` : 'No hay pedidos nuevos'}</strong>
                <div className="muted xs">{(orders.data ?? []).length} pedidos en las últimas 24 horas</div>
              </div>
              <ChevronRight size={18} className="muted" />
            </Link>
          )}

          <section className="card">
            <div className="card-head">
              <h3 className="row" style={{ margin: 0 }}>
                {critical.length ? <AlertTriangle size={18} color="var(--red)" /> : <CheckCircle2 size={18} color="var(--green)" />}
                {issues.length === 0 ? 'Tu tienda está completa' : `Pendientes (${issues.length})`}
                <Help>Podés guardar todo a medias. Acá te recordamos lo que falta. Los críticos (en rojo) impiden que la tienda funcione bien.</Help>
              </h3>
            </div>
            {issues.length === 0 ? (
              <div className="muted small row">
                <Check size={16} color="var(--green)" /> No falta nada importante.
              </div>
            ) : (
              <div className="issue-list">
                {issues.map((i) => (
                  <Link key={i.id} to={link(i.to)} className={`issue ${i.critical ? 'critical' : ''}`}>
                    {i.critical ? <AlertTriangle size={16} /> : <Info size={16} />}
                    <span className="grow" style={{ minWidth: 0 }}>
                      <strong>{i.label}</strong>
                      <span className="muted xs">{i.detail}</span>
                    </span>
                    <span className="badge">{i.critical ? 'Crítico' : 'Sugerido'}</span>
                    <ChevronRight size={16} className="muted" />
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <h3 style={{ margin: 0 }}>Datos de tu tienda</h3>
              <Link to={link('/panel/tienda')} className="link-btn small">
                Editar <ChevronRight />
              </Link>
            </div>
            <dl className="facts">
              {rows.map((r) => (
                <div key={r.label} className={r.bad ? 'bad' : ''}>
                  <dt>{r.label}</dt>
                  <dd>
                    <span className="grow" style={{ minWidth: 0 }}>
                      {r.value}
                    </span>
                    <Link to={link(r.to)} className="facts-edit" aria-label={`Editar ${r.label}`}>
                      <ChevronRight size={16} />
                    </Link>
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="card">
            <div className="card-head">
              <h3 className="row" style={{ margin: 0 }}>
                <CalendarOff size={18} /> Próximos días cerrados
              </h3>
              <Link to={link('/panel/tienda')} className="link-btn small">
                Agregar <ChevronRight />
              </Link>
            </div>
            {upcomingClosures(s).length === 0 ? (
              <div className="muted small">No cargaste feriados ni días sin atención.</div>
            ) : (
              <div className="stack" style={{ gap: 6 }}>
                {upcomingClosures(s)
                  .slice(0, 6)
                  .map((c) => (
                    <div key={c.id} className="spread nowrap small">
                      <strong style={{ textTransform: 'capitalize' }}>{formatDayMonth(c.date)}</strong>
                      <span className="muted truncate">{c.reason || 'Sin motivo'}</span>
                    </div>
                  ))}
              </div>
            )}
          </section>
          {s.paymentMethods.mercadopago && !s.paymentLink && (
            <div className="muted small row">
              <Info size={15} /> Tenés “Mercado Pago / link” activo sin link cargado: al cliente le decimos que se lo mandás por WhatsApp.
              <Link className="btn sm ghost" to={link('/panel/tienda')}>
                Cargar link
              </Link>
            </div>
          )}
        </div>
      </WithPreview>
    </>
  );
}
