import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api';
import { Spinner, formatTime, useAsync } from '../../components/ui';
import { ORDER_FLOW, PAYMENT_LABEL, money, orderStatusLabel, waLink } from '../../lib/domain';
import { themeStyle } from './theme';
import './store.css';

/** Página pública de seguimiento (Premium). Se actualiza sola cada 15 segundos. */
export default function TrackingPage() {
  const { token = '', slug = '' } = useParams();
  const { data, loading, reload } = useAsync(() => api.trackOrder(token), [token]);

  useEffect(() => {
    const t = setInterval(reload, 15000);
    return () => clearInterval(t);
  }, [reload]);

  if (loading) return <Spinner />;
  if (!data)
    return (
      <div className="unavailable">
        <h1>Pedido no encontrado</h1>
        <Link to={`/${slug}`}>Volver a la tienda</Link>
      </div>
    );
  const o = data.order;
  const idx = ORDER_FLOW.indexOf(o.status);
  return (
    <div className="store" style={themeStyle(data.theme)}>
      <div className="store-wrap" style={{ maxWidth: 520, paddingTop: 24 }}>
        <div className="card">
          <p className="muted small" style={{ margin: 0 }}>
            {data.businessName}
          </p>
          <h1>Pedido #{o.number}</h1>
          <p className="muted small">Hecho a las {formatTime(o.createdAt)} · se actualiza solo</p>
          {o.status === 'cancelled' ? (
            <div className="alert bad">Este pedido fue cancelado.</div>
          ) : (
            <div className="track-steps">
              {ORDER_FLOW.map((s, i) => (
                <div key={s} className={`track-step ${i <= idx ? 'done' : ''} ${i === idx ? 'current' : ''}`}>
                  <div className="dot">{i <= idx ? '✓' : ''}</div>
                  <div className="lbl">{orderStatusLabel(s, o.fulfillment)}</div>
                </div>
              ))}
            </div>
          )}
          <div className="stack small">
            {o.items.map((it, i) => (
              <div key={i} className="spread">
                <span>
                  {it.quantity} x {it.name}
                  {it.choices.length > 0 && <span className="muted"> ({it.choices.map((c) => c.name).join(', ')})</span>}
                </span>
                <span>{money(it.lineTotal)}</span>
              </div>
            ))}
            {o.deliveryFee > 0 && (
              <div className="spread">
                <span>Envío</span>
                <span>{money(o.deliveryFee)}</span>
              </div>
            )}
            <div className="spread" style={{ fontWeight: 800 }}>
              <span>Total</span>
              <span>{money(o.total)}</span>
            </div>
            <div className="muted">
              {o.fulfillment === 'delivery' ? `Entrega en ${o.address}` : 'Retiro en el local'} · {PAYMENT_LABEL[o.paymentMethod]} {o.paid ? '· Pagado' : ''}
            </div>
          </div>
          <a className="btn wa block" style={{ marginTop: 16 }} href={waLink(data.whatsapp, `Hola, consulto por mi pedido #${o.number}`)} target="_blank" rel="noreferrer">
            Consultar por WhatsApp
          </a>
          <Link className="btn ghost block" to={`/${data.businessSlug}`} style={{ marginTop: 8 }}>
            Volver a la tienda
          </Link>
        </div>
      </div>
    </div>
  );
}
