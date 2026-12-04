import { Bike, CalendarDays, Check, ClipboardCheck, Copy, MapPin, MessageCircle, PackageCheck, PackageSearch, Store as StoreIcon, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api';
import { ScooterArt } from '../../components/Illustrations';
import { formatTime, timeAgo, useAsync, useNow } from '../../components/ui';
import { ORDER_FLOW, PAYMENT_LABEL, flowStatus, money, orderStatusLabel, turnoLabel, waLink } from '../../lib/domain';
import type { OrderStatus } from '../../lib/types';
import { themeClass, themeStyle } from './theme';
import './store.css';

const HEADLINE: Record<OrderStatus, string> = {
  new: 'Recibimos tu pedido',
  accepted: 'Tu pedido fue aceptado',
  preparing: 'Estamos preparando tu pedido',
  on_the_way: '¡Tu pedido va en camino!',
  delivered: '¡Pedido entregado! Que lo disfrutes',
  cancelled: 'El pedido fue cancelado',
};

/** Página pública de seguimiento (Premium). Se actualiza sola cada 10 segundos. */
export default function TrackingPage() {
  const { token = '', slug = '' } = useParams();
  const { data, loading, reload } = useAsync(() => api.trackOrder(token), [token]);
  const now = useNow(10000);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    reload();
  }, [now, reload]);

  if (loading)
    return (
      <div className="store">
        <div className="track-head skeleton" style={{ height: 170, borderRadius: 0 }} />
      </div>
    );
  if (!data)
    return (
      <div className="unavailable anim-in">
        <div className="icon-tile tone-slate" style={{ margin: '0 auto 1rem', width: 56, height: 56 }}>
          <PackageSearch />
        </div>
        <h1>Pedido no encontrado</h1>
        <Link className="btn" to={`/${slug}`}>
          Volver a la tienda
        </Link>
      </div>
    );
  const o = data.order;
  const idx = ORDER_FLOW.indexOf(flowStatus(o.status));
  const icons = [ClipboardCheck, Check, o.fulfillment === 'pickup' ? StoreIcon : Bike, PackageCheck];
  const stepLabel = (st: typeof o.status) => (st === 'new' ? 'Recibido' : orderStatusLabel(st, o.fulfillment));
  const turno = o.appointmentAt ? turnoLabel(o.appointmentAt, o.appointmentMin ?? 0) : '';
  const headline = turno
    ? o.status === 'cancelled'
      ? 'Tu turno fue cancelado'
      : o.status === 'delivered'
        ? '¡Gracias por venir!'
        : o.status === 'new'
          ? 'Tu turno está reservado'
          : '¡Tu turno está confirmado!'
    : o.status === 'on_the_way' && o.fulfillment === 'pickup'
      ? '¡Tu pedido está listo para retirar!'
      : HEADLINE[o.status];

  return (
    <div className={themeClass(data.theme)} style={themeStyle(data.theme)}>
      <div className="track-head">
        <div className="store-wrap" style={{ maxWidth: 560, padding: 0 }}>
          <div className="small" style={{ opacity: 0.85, fontFamily: 'var(--font)' }}>
            {data.businessName} · {turno ? 'Turno' : 'Pedido'} #{o.number}
          </div>
          <h1 style={{ color: '#fff', margin: '0.3rem 0 0', animation: 'fade-up .4s both' }} key={o.status}>
            {headline}
          </h1>
          <div className="small row" style={{ opacity: 0.85, marginTop: 6, fontFamily: 'var(--font)' }}>
            <span className="badge" style={{ background: 'rgb(255 255 255 / .18)', color: '#fff' }}>
              <span className="dot live" /> En vivo
            </span>
            Actualizado {timeAgo(o.updatedAt, now)}
          </div>
        </div>
      </div>
      <div className="store-wrap" style={{ maxWidth: 560 }}>
        <div className="card track-card anim-pop">
          {o.status === 'cancelled' ? (
            <div className="alert bad">
              <XCircle /> {turno ? 'Este turno fue cancelado y el horario quedó libre.' : 'Este pedido fue cancelado.'} Si tenés dudas, escribile al comercio.
            </div>
          ) : turno ? (
            <div className="track-turno">
              <CalendarDays />
              <div>
                <div className="muted xs">Tu turno</div>
                <strong>{turno}</strong>
              </div>
            </div>
          ) : (
            <>
              {o.status === 'on_the_way' && o.fulfillment === 'delivery' && (
                <div style={{ display: 'grid', placeItems: 'center' }}>
                  <ScooterArt />
                </div>
              )}
              <div className="track-progress">
                <div className="rail">
                  <i style={{ '--w': `${(Math.max(0, idx) / (ORDER_FLOW.length - 1)) * 100}%` } as React.CSSProperties} />
                </div>
                {ORDER_FLOW.map((s, i) => {
                  const Ico = icons[i];
                  return (
                    <div key={s} className={`tp-step ${i <= idx ? 'is-done' : ''} ${i === idx ? 'current' : ''}`}>
                      <div className="ic">
                        <Ico />
                      </div>
                      {stepLabel(s)}
                    </div>
                  );
                })}
              </div>
            </>
          )}
          {o.status !== 'cancelled' && (
            <div className="track-info">
              {!turno && o.fulfillment === 'delivery' ? (
                <div className="ti-row">
                  <MapPin />
                  <span>
                    <small>Lo llevamos a</small>
                    <strong>{o.address}</strong>
                  </span>
                </div>
              ) : (
                data.address && (
                  <a className="ti-row" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(data.address)}`} target="_blank" rel="noreferrer">
                    <StoreIcon />
                    <span>
                      <small>{turno ? 'Te esperamos en' : 'Lo retirás en'}</small>
                      <strong>{data.address}</strong>
                    </span>
                    <em>Cómo llegar</em>
                  </a>
                )
              )}
              {o.paymentMethod === 'transfer' && !o.paid && data.transferAlias && (
                <button
                  type="button"
                  className="ti-row"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(data.transferAlias!);
                    } catch {
                      /* sin portapapeles */
                    }
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                >
                  <Copy />
                  <span>
                    <small>Transferí {money(o.total)} al alias</small>
                    <strong>{data.transferAlias}</strong>
                  </span>
                  <em>{copied ? 'Copiado ✓' : 'Copiar'}</em>
                </button>
              )}
            </div>
          )}
          <div className="divider" style={{ margin: '1rem 0' }} />
          <div className="stack small" style={{ gap: 6, fontFamily: 'var(--font)' }}>
            {o.items.map((it, i) => (
              <div key={i} className="spread nowrap">
                <span className="truncate">
                  <strong>{it.quantity}×</strong> {it.name}
                  {it.choices.length > 0 && <span className="muted"> · {it.choices.map((c) => c.name).join(', ')}</span>}
                </span>
                <span className="tabular">{money(it.lineTotal)}</span>
              </div>
            ))}
            {(o.promotions ?? []).map((x) => (
              <div key={x.id} className="spread" style={{ color: '#15803d' }}>
                <span>{x.name}</span>
                <span className="tabular">−{money(x.amount)}</span>
              </div>
            ))}
            {o.deliveryFee > 0 && (
              <div className="spread">
                <span>Envío</span>
                <span className="tabular">{money(o.deliveryFee)}</span>
              </div>
            )}
            <div className="spread strong" style={{ fontSize: '1.05rem', marginTop: 4 }}>
              <span>Total</span>
              <span className="tabular">{money(o.total)}</span>
            </div>
            <div className="row muted" style={{ marginTop: 6 }}>
              <span className="chip">{turno ? 'En el local' : o.fulfillment === 'delivery' ? 'Envío a domicilio' : 'Retiro en el local'}</span>
              <span className="chip">{PAYMENT_LABEL[o.paymentMethod]}</span>
              {o.paid && <span className="badge ok">Pagado</span>}
              <span className="chip">Pedido a las {formatTime(o.createdAt)}</span>
            </div>
          </div>
          <a className="btn wa block lg" style={{ marginTop: 18 }} href={waLink(data.whatsapp, turno ? `Hola, consulto por mi turno #${o.number} (${turno})` : `Hola, consulto por mi pedido #${o.number}`)} target="_blank" rel="noreferrer">
            <MessageCircle className="i-pop" /> Consultar por WhatsApp
          </a>
          <Link className="btn ghost block" to={`/${data.businessSlug}`} style={{ marginTop: 8 }}>
            Volver a la tienda
          </Link>
        </div>
      </div>
    </div>
  );
}
