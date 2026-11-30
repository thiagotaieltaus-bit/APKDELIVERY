import { useEffect, useRef, useState } from 'react';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { Spinner, formatTime, useAsync, useToast } from '../../components/ui';
import { DEFAULT_MESSAGES, ORDER_FLOW, PAYMENT_LABEL, fillMessage, money, orderStatusLabel, waLink } from '../../lib/domain';
import type { Order, OrderStatus } from '../../lib/types';
import { PremiumOnly, usePanel } from './Panel';

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.25].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.25, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.2);
    });
  } catch {
    /* sin audio */
  }
}

const COLUMNS: OrderStatus[] = ['new', 'accepted', 'preparing', 'on_the_way', 'delivered'];

export default function Orders() {
  const { premium } = usePanel();
  if (!premium) return <PremiumOnly what="El panel de pedidos" />;
  return <Board />;
}

function Board() {
  const { business: b } = usePanel();
  const toast = useToast();
  const since = useRef(new Date(Date.now() - 36 * 3600 * 1000).toISOString());
  const { data, loading, reload, setData } = useAsync(() => api.listOrders(b.id, { from: since.current }), [b.id]);
  const [sound, setSound] = useState(() => localStorage.getItem('pp_sound') === '1');
  const [notify, setNotify] = useState<{ order: Order; text: string } | null>(null);
  const [showCancelled, setShowCancelled] = useState(false);
  const known = useRef<Set<string> | null>(null);

  useEffect(() => api.subscribeOrders(b.id, reload), [b.id, reload]);

  // Aviso sonoro y en pantalla cuando entra un pedido nuevo.
  useEffect(() => {
    if (!data) return;
    const ids = new Set(data.map((o) => o.id));
    if (known.current) {
      const fresh = data.filter((o) => !known.current!.has(o.id) && o.status === 'new');
      if (fresh.length) {
        toast(`Nuevo pedido #${fresh[0].number} de ${fresh[0].customerName}`);
        if (sound) beep();
        document.title = `(${fresh.length}) Nuevo pedido`;
        setTimeout(() => (document.title = b.name), 8000);
      }
    }
    known.current = ids;
  }, [data, sound, toast, b.name]);

  async function move(o: Order, status: OrderStatus) {
    const prev = data;
    setData(data?.map((x) => (x.id === o.id ? { ...x, status } : x)));
    try {
      const upd = await api.updateOrder(o.id, { status });
      const tpl = b.settings.messages[status] ?? DEFAULT_MESSAGES[status];
      if (tpl) setNotify({ order: upd, text: fillMessage(tpl, b, upd) });
    } catch (e) {
      setData(prev);
      toast((e as Error).message, 'bad');
    }
  }

  async function togglePaid(o: Order) {
    try {
      const upd = await api.updateOrder(o.id, { paid: !o.paid });
      setData(data?.map((x) => (x.id === o.id ? upd : x)));
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  }

  if (loading && !data) return <Spinner />;
  const orders = data ?? [];
  const cancelled = orders.filter((o) => o.status === 'cancelled');

  return (
    <>
      <PageHead
        title="Pedidos"
        sub="Últimas 36 horas · se actualiza solo"
        actions={
          <>
            <label className="check">
              <input
                type="checkbox"
                checked={sound}
                onChange={(e) => {
                  setSound(e.target.checked);
                  localStorage.setItem('pp_sound', e.target.checked ? '1' : '0');
                  if (e.target.checked) beep();
                }}
              />
              Sonido
            </label>
            <button className="btn sm" onClick={() => setShowCancelled((v) => !v)}>
              Cancelados ({cancelled.length})
            </button>
          </>
        }
      />
      <div className="kanban">
        {(showCancelled ? (['cancelled'] as OrderStatus[]) : COLUMNS).map((col) => {
          const list = orders.filter((o) => o.status === col).sort((a, c) => (col === 'delivered' ? c.updatedAt.localeCompare(a.updatedAt) : a.createdAt.localeCompare(c.createdAt)));
          return (
            <section key={col} className="kcol">
              <header>
                {orderStatusLabel(col)} <span className="badge">{list.length}</span>
              </header>
              {list.length === 0 && <div className="muted small" style={{ padding: 8 }}>Sin pedidos</div>}
              {list.map((o) => (
                <OrderCard key={o.id} o={o} onMove={move} onPaid={togglePaid} />
              ))}
            </section>
          );
        })}
      </div>
      {notify && (
        <div className="notify-bar">
          <div className="grow">
            <strong>Avisale a {notify.order.customerName.split(' ')[0]}</strong>
            <div className="small" style={{ opacity: 0.85 }}>
              {notify.text}
            </div>
          </div>
          <a className="btn wa" href={waLink(notify.order.phone, notify.text)} target="_blank" rel="noreferrer" onClick={() => setNotify(null)}>
            Abrir WhatsApp
          </a>
          <button className="btn ghost" style={{ color: '#fff' }} onClick={() => setNotify(null)} aria-label="Cerrar">
            ✕
          </button>
        </div>
      )}
    </>
  );
}

function OrderCard({ o, onMove, onPaid }: { o: Order; onMove: (o: Order, s: OrderStatus) => void; onPaid: (o: Order) => void }) {
  const i = ORDER_FLOW.indexOf(o.status);
  const next = i >= 0 && i < ORDER_FLOW.length - 1 ? ORDER_FLOW[i + 1] : null;
  return (
    <article className={`kcard ${o.status === 'new' ? 'fresh' : ''}`}>
      <div className="spread">
        <strong>#{o.number}</strong>
        <span className="muted small">{formatTime(o.createdAt)}</span>
      </div>
      <div style={{ fontWeight: 600 }}>{o.customerName}</div>
      <ul className="kitems">
        {o.items.map((it, k) => (
          <li key={k}>
            {it.quantity}× {it.name}
            {it.choices.length > 0 && <span className="muted"> · {it.choices.map((c) => c.name).join(', ')}</span>}
            {it.note && <div className="muted small">“{it.note}”</div>}
          </li>
        ))}
      </ul>
      <div className="small muted">
        {o.fulfillment === 'delivery' ? `🛵 ${o.address}${o.zoneName ? ` (${o.zoneName})` : ''}` : '🏪 Retira'}
        {o.timeSlot && ` · ${o.timeSlot}`}
      </div>
      {o.notes && <div className="small">📝 {o.notes}</div>}
      <div className="spread">
        <strong>{money(o.total)}</strong>
        <button className={`badge ${o.paid ? 'ok' : 'warn'}`} style={{ border: 'none', cursor: 'pointer' }} onClick={() => onPaid(o)} title="Marcar pagado / pendiente">
          {PAYMENT_LABEL[o.paymentMethod]} · {o.paid ? 'Pagado' : 'Pendiente'}
        </button>
      </div>
      <div className="row">
        {next && (
          <button className="btn primary sm grow" onClick={() => onMove(o, next)}>
            → {orderStatusLabel(next, o.fulfillment)}
          </button>
        )}
        <a className="btn sm" href={waLink(o.phone, '')} target="_blank" rel="noreferrer" title="WhatsApp del cliente">
          💬
        </a>
        {o.status !== 'cancelled' && o.status !== 'delivered' && (
          <button className="btn sm danger" onClick={() => confirm(`¿Cancelar el pedido #${o.number}?`) && onMove(o, 'cancelled')} title="Cancelar">
            ✕
          </button>
        )}
        {o.status === 'cancelled' && (
          <button className="btn sm" onClick={() => onMove(o, 'new')}>
            Restaurar
          </button>
        )}
      </div>
    </article>
  );
}
