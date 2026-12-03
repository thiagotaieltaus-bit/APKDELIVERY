import {
  Ban,
  Bike,
  Bell,
  BellOff,
  CircleDollarSign,
  Clock,
  MessageCircle,
  Phone,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  ShoppingBag,
  Store as StoreIcon,
  TrendingUp,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../api';
import { useConfirm } from '../../components/Confirm';
import { Help } from '../../components/Help';
import { PageHead } from '../../components/Layout';
import { Button, Modal, PageSkeleton, Segmented, Switch, formatTime, timeAgo, useAsync, useNow, useToast } from '../../components/ui';
import { DEFAULT_MESSAGES, ORDER_FLOW, PAYMENT_LABEL, TIMEZONE, fillMessage, money, orderStatusLabel, todayISO, waLink } from '../../lib/domain';
import type { Business, Order, OrderStatus } from '../../lib/types';
import { PremiumOnly, usePanel } from './Panel';

const COL_COLOR: Record<OrderStatus, string> = {
  new: '#2563eb',
  accepted: '#7c3aed',
  preparing: '#f59e0b',
  on_the_way: '#0d9488',
  delivered: '#16a34a',
  cancelled: '#94a3b8',
};
const COLUMNS: OrderStatus[] = ['new', 'accepted', 'preparing', 'on_the_way', 'delivered'];
const LATE_MIN: Partial<Record<OrderStatus, number>> = { new: 10, accepted: 20, preparing: 45 };

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.18, 0.36].forEach((t, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = [880, 1175, 1568][i];
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.25);
    });
  } catch {
    /* sin audio */
  }
}

const localDay = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(new Date(iso));
const minutesSince = (iso: string, now: number) => (now - new Date(iso).getTime()) / 60000;

export default function Orders() {
  const { premium } = usePanel();
  if (!premium) return <PremiumOnly what="El tablero de pedidos" />;
  return <Board />;
}

function Board() {
  const { business: b } = usePanel();
  const toast = useToast();
  const now = useNow(30000);
  const since = useRef(new Date(Date.now() - 36 * 3600 * 1000).toISOString());
  const { data, loading, reload, setData } = useAsync(() => api.listOrders(b.id, { from: since.current }), [b.id]);
  const [sound, setSound] = useState(() => localStorage.getItem('pp_sound') === '1');
  const [notify, setNotify] = useState<{ order: Order; text: string } | null>(null);
  const [view, setView] = useState<'board' | 'cancelled'>('board');
  const [kind, setKind] = useState<'all' | 'delivery' | 'pickup'>('all');
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState<Order | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropCol, setDropCol] = useState<OrderStatus | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const known = useRef<Set<string> | null>(null);

  useEffect(() => api.subscribeOrders(b.id, reload), [b.id, reload]);

  // Aviso sonoro y visual cuando entra un pedido nuevo.
  useEffect(() => {
    if (!data) return;
    if (known.current) {
      const arrived = data.filter((o) => !known.current!.has(o.id) && o.status === 'new');
      if (arrived.length) {
        toast(`Nuevo pedido #${arrived[0].number} de ${arrived[0].customerName}`);
        if (sound) beep();
        setFresh((f) => new Set([...f, ...arrived.map((o) => o.id)]));
        setTimeout(() => setFresh((f) => new Set([...f].filter((id) => !arrived.some((o) => o.id === id)))), 8000);
        const prev = document.title;
        document.title = `🔔 Nuevo pedido #${arrived[0].number}`;
        setTimeout(() => (document.title = prev), 6000);
      }
    }
    known.current = new Set(data.map((o) => o.id));
  }, [data, sound, toast]);

  async function move(o: Order, status: OrderStatus) {
    if (o.status === status) return;
    const prev = data;
    setData(data?.map((x) => (x.id === o.id ? { ...x, status } : x)));
    try {
      const upd = await api.updateOrder(o.id, { status });
      setData((d) => d?.map((x) => (x.id === o.id ? upd : x)));
      if (detail?.id === o.id) setDetail(upd);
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
      setData((d) => d?.map((x) => (x.id === o.id ? upd : x)));
      if (detail?.id === o.id) setDetail(upd);
      toast(upd.paid ? `Pedido #${o.number} marcado como pagado` : `Pedido #${o.number} marcado como pendiente`);
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  }

  const orders = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data ?? []).filter(
      (o) => (kind === 'all' || o.fulfillment === kind) && (!term || `${o.number} ${o.customerName} ${o.phone} ${o.address}`.toLowerCase().includes(term)),
    );
  }, [data, kind, q]);

  if (loading && !data) return <PageSkeleton />;
  const all = data ?? [];
  const today = todayISO();
  const todays = all.filter((o) => localDay(o.createdAt) === today && o.status !== 'cancelled');
  const active = all.filter((o) => ['new', 'accepted', 'preparing', 'on_the_way'].includes(o.status));
  const unpaid = all.filter((o) => !o.paid && o.status !== 'cancelled');
  const cancelled = orders.filter((o) => o.status === 'cancelled');

  return (
    <>
      <PageHead
        title="Pedidos"
        sub={
          <span className="row">
            <span className="badge ok">
              <span className="dot live" /> En vivo
            </span>
            Últimas 36 horas · arrastrá las tarjetas o usá los botones
            <Help>Cada vez que cambiás el estado aparece un aviso para mandarle WhatsApp al cliente con el mensaje ya escrito. Las tarjetas en rojo llevan mucho tiempo esperando.</Help>
          </span>
        }
        actions={
          <Switch
            checked={sound}
            onChange={(v) => {
              setSound(v);
              localStorage.setItem('pp_sound', v ? '1' : '0');
              if (v) beep();
            }}
            label={
              <span className="row nowrap small strong" style={{ gap: 4 }}>
                {sound ? <Bell size={16} /> : <BellOff size={16} />} Sonido
              </span>
            }
          />
        }
      />
      <div className="kpis">
        <Kpi i={0} icon={<ShoppingBag />} tone="blue" label="Pedidos de hoy" value={String(todays.length)} />
        <Kpi i={1} icon={<TrendingUp />} tone="green" label="Vendido hoy" value={money(todays.reduce((s, o) => s + o.total, 0))} />
        <Kpi i={2} icon={<Clock />} tone="orange" label="En curso" value={String(active.length)} />
        <Kpi i={3} icon={<CircleDollarSign />} tone="violet" label="Sin cobrar" value={money(unpaid.reduce((s, o) => s + o.total, 0))} hint={`${unpaid.length} pedidos`} />
      </div>
      <div className="board-toolbar">
        <div className="row">
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              { value: 'all', label: 'Todos' },
              { value: 'delivery', label: <><Bike /> Envío</> },
              { value: 'pickup', label: <><StoreIcon /> Retiro</> },
            ]}
          />
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: 'board', label: 'Tablero' },
              { value: 'cancelled', label: `Cancelados (${all.filter((o) => o.status === 'cancelled').length})` },
            ]}
          />
        </div>
        <div className="input-icon" style={{ width: 'min(100%, 280px)' }}>
          <Search />
          <input className="input" placeholder="Buscar por #, cliente o teléfono" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {view === 'cancelled' ? (
        <div className="kanban" style={{ gridAutoColumns: 'minmax(272px, 360px)' }}>
          <section className="kcol" style={{ '--col': COL_COLOR.cancelled } as React.CSSProperties}>
            <header>
              <span className="dot" /> Cancelados <span className="n">{cancelled.length}</span>
            </header>
            {cancelled.length === 0 && <div className="kempty">No hay pedidos cancelados</div>}
            {cancelled.map((o) => (
              <OrderCard key={o.id} o={o} now={now} fresh={false} onOpen={() => setDetail(o)} onMove={move} onPaid={togglePaid} onDrag={() => {}} />
            ))}
          </section>
        </div>
      ) : (
        <div className="kanban">
          {COLUMNS.map((col) => {
            const list = orders
              .filter((o) => o.status === col)
              .sort((a, c) => (col === 'delivered' ? c.updatedAt.localeCompare(a.updatedAt) : a.createdAt.localeCompare(c.createdAt)));
            return (
              <section
                key={col}
                className={`kcol ${dropCol === col ? 'drop' : ''}`}
                style={{ '--col': COL_COLOR[col] } as React.CSSProperties}
                onDragOver={(e) => {
                  if (!dragId) return;
                  e.preventDefault();
                  setDropCol(col);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropCol(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const o = all.find((x) => x.id === dragId);
                  setDropCol(null);
                  setDragId(null);
                  if (o) move(o, col);
                }}
              >
                <header>
                  <span className="dot" /> {orderStatusLabel(col)} <span className="n">{list.length}</span>
                </header>
                {list.length === 0 && <div className="kempty">{col === 'new' ? 'Los pedidos nuevos aparecen acá' : 'Sin pedidos'}</div>}
                {list.map((o) => (
                  <OrderCard key={o.id} o={o} now={now} fresh={fresh.has(o.id)} dragging={dragId === o.id} onOpen={() => setDetail(o)} onMove={move} onPaid={togglePaid} onDrag={setDragId} />
                ))}
              </section>
            );
          })}
        </div>
      )}

      {detail && <OrderDetail order={detail} business={b} onClose={() => setDetail(null)} onMove={move} onPaid={togglePaid} />}

      {notify && (
        <div className="notify-card" role="region" aria-label="Avisar al cliente">
          <div className="spread nowrap">
            <div className="row nowrap">
              <div className="icon-tile sm tone-green">
                <MessageCircle />
              </div>
              <div>
                <div className="strong">Avisale a {notify.order.customerName.split(' ')[0]}</div>
                <div className="muted xs">
                  Pedido #{notify.order.number} · {orderStatusLabel(notify.order.status, notify.order.fulfillment)}
                </div>
              </div>
            </div>
            <button className="btn ghost icon sm" onClick={() => setNotify(null)} aria-label="Cerrar">
              <X />
            </button>
          </div>
          <div className="msg">{notify.text}</div>
          <a className="btn wa block" href={waLink(notify.order.phone, notify.text)} target="_blank" rel="noreferrer" onClick={() => setNotify(null)}>
            <MessageCircle className="i-pop" /> Abrir WhatsApp con el mensaje
          </a>
        </div>
      )}
    </>
  );
}

function Kpi({ icon, tone, label, value, hint, i }: { icon: React.ReactNode; tone: string; label: string; value: string; hint?: string; i: number }) {
  return (
    <div className="kpi anim-in" style={{ '--i': i } as React.CSSProperties}>
      <div className={`icon-tile tone-${tone}`}>{icon}</div>
      <div style={{ minWidth: 0 }}>
        <div className="label">{label}</div>
        <div className="value truncate">{value}</div>
        {hint && <div className="hint">{hint}</div>}
      </div>
    </div>
  );
}

function OrderCard({
  o,
  now,
  fresh,
  dragging,
  onOpen,
  onMove,
  onPaid,
  onDrag,
}: {
  o: Order;
  now: number;
  fresh: boolean;
  dragging?: boolean;
  onOpen: () => void;
  onMove: (o: Order, s: OrderStatus) => void;
  onPaid: (o: Order) => void;
  onDrag: (id: string | null) => void;
}) {
  const i = ORDER_FLOW.indexOf(o.status);
  const next = i >= 0 && i < ORDER_FLOW.length - 1 ? ORDER_FLOW[i + 1] : null;
  const waited = minutesSince(o.status === 'new' ? o.createdAt : o.updatedAt, now);
  const late = LATE_MIN[o.status] !== undefined && waited > LATE_MIN[o.status]!;
  const itemsCount = o.items.reduce((s, it) => s + it.quantity, 0);

  return (
    <article
      className={`kcard ${fresh ? 'fresh' : ''} ${late ? 'late' : ''} ${dragging ? 'dragging' : ''}`}
      style={{ '--col': COL_COLOR[o.status] } as React.CSSProperties}
      draggable={o.status !== 'cancelled'}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', o.id);
        onDrag(o.id);
      }}
      onDragEnd={() => onDrag(null)}
    >
      <button className="link-btn" style={{ color: 'inherit', textAlign: 'left', display: 'block', width: '100%' }} onClick={onOpen} aria-label={`Ver pedido ${o.number}`}>
        <div className="spread nowrap">
          <span className="num">#{o.number}</span>
          {fresh ? <span className="badge info">Nuevo</span> : late ? <span className="badge bad"><Clock /> {Math.round(waited)} min</span> : <span className="muted xs">{timeAgo(o.createdAt, now)}</span>}
        </div>
        <div className="strong" style={{ marginTop: 2 }}>
          {o.customerName}
        </div>
      </button>
      <ul className="kitems">
        {o.items.slice(0, 4).map((it, k) => (
          <li key={k}>
            <span className="q">{it.quantity}×</span>
            <span className="grow">
              {it.name}
              {it.choices.length > 0 && <span className="muted"> · {it.choices.map((c) => c.name).join(', ')}</span>}
              {it.note && <span className="muted"> · “{it.note}”</span>}
            </span>
          </li>
        ))}
        {o.items.length > 4 && <li className="muted xs">y {o.items.length - 4} productos más ({itemsCount} en total)</li>}
      </ul>
      <div className="kmeta">
        <span className="chip">
          {o.fulfillment === 'delivery' ? <Bike size={13} /> : <StoreIcon size={13} />}
          <span className="truncate" style={{ maxWidth: 150 }}>
            {o.fulfillment === 'delivery' ? o.address || 'Envío' : 'Retira'}
          </span>
        </span>
        {o.timeSlot && (
          <span className="chip">
            <Clock size={13} /> {o.timeSlot}
          </span>
        )}
      </div>
      {o.notes && <div className="small muted">📝 {o.notes}</div>}
      <div className="spread nowrap">
        <strong className="tabular" style={{ fontSize: '1rem' }}>
          {money(o.total)}
        </strong>
        <button className={`badge ${o.paid ? 'ok' : 'warn'}`} style={{ cursor: 'pointer', font: 'inherit', fontSize: '0.74rem', fontWeight: 650 }} onClick={() => onPaid(o)} title="Marcar pagado / pendiente">
          {PAYMENT_LABEL[o.paymentMethod]} · {o.paid ? 'Pagado' : 'Pendiente'}
        </button>
      </div>
      <div className="kfoot">
        {next && (
          <Button variant="primary" size="sm" className="grow" onClick={() => onMove(o, next)}>
            {orderStatusLabel(next, o.fulfillment)} →
          </Button>
        )}
        {o.status === 'delivered' && <span className="muted xs grow">Entregado {timeAgo(o.updatedAt, now)}</span>}
        {o.status === 'cancelled' && (
          <Button size="sm" className="grow" onClick={() => onMove(o, 'new')}>
            <RotateCcw /> Restaurar
          </Button>
        )}
        <a className="btn sm icon" href={waLink(o.phone, `Hola ${o.customerName.split(' ')[0]}! Te escribimos por tu pedido #${o.number}.`)} target="_blank" rel="noreferrer" title="WhatsApp del cliente" aria-label="WhatsApp del cliente">
          <MessageCircle />
        </a>
      </div>
    </article>
  );
}

function OrderDetail({ order: o, business: b, onClose, onMove, onPaid }: { order: Order; business: Business; onClose: () => void; onMove: (o: Order, s: OrderStatus) => void; onPaid: (o: Order) => void }) {
  const confirm = useConfirm();
  function printTicket() {
    const w = window.open('', '_blank', 'width=380,height=640');
    if (!w) return;
    const rows = o.items
      .map((it) => `<tr><td>${it.quantity}×</td><td>${esc(it.name)}${it.choices.length ? `<br><small>${esc(it.choices.map((c) => c.name).join(', '))}</small>` : ''}${it.note ? `<br><small>“${esc(it.note)}”</small>` : ''}</td><td style="text-align:right">${money(it.lineTotal)}</td></tr>`)
      .join('');
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Pedido ${o.number}</title><style>body{font:14px monospace;margin:16px}h1{font-size:20px;margin:0}table{width:100%;border-collapse:collapse}td{padding:4px 0;vertical-align:top}hr{border:none;border-top:1px dashed #000}</style></head><body>
<h1>${esc(b.name)}</h1><p>Pedido #${o.number} · ${formatTime(o.createdAt)}</p><hr>
<table>${rows}</table><hr>
${o.deliveryFee ? `<p>Envío: ${money(o.deliveryFee)}</p>` : ''}<p><b>TOTAL: ${money(o.total)}</b></p><hr>
<p>${esc(o.customerName)} · ${esc(o.phone)}<br>${o.fulfillment === 'delivery' ? 'Entrega: ' + esc(o.address) : 'Retira en el local'}${o.timeSlot ? '<br>Horario: ' + esc(o.timeSlot) : ''}<br>Pago: ${PAYMENT_LABEL[o.paymentMethod]} ${o.paid ? '(pagado)' : ''}${o.notes ? '<br>Notas: ' + esc(o.notes) : ''}</p>
<script>window.onload=()=>{window.print();}</script></body></html>`);
    w.document.close();
  }

  return (
    <Modal
      title={`Pedido #${o.number}`}
      icon={<div className="icon-tile sm" style={{ background: `${COL_COLOR[o.status]}1a`, color: COL_COLOR[o.status] }}><Receipt /></div>}
      onClose={onClose}
      wide
      footer={
        <div className="spread">
          <div className="row">
            <Button size="sm" onClick={printTicket}>
              <Printer /> Imprimir comanda
            </Button>
            <Button size="sm" onClick={() => onPaid(o)}>
              <CircleDollarSign /> {o.paid ? 'Marcar pendiente' : 'Marcar pagado'}
            </Button>
          </div>
          {o.status !== 'cancelled' && o.status !== 'delivered' && (
            <Button size="sm" variant="danger" onClick={async () => (await confirm({ title: `¿Cancelar el pedido #${o.number}?`, text: 'Lo podés restaurar después desde “Cancelados”.', confirmLabel: 'Cancelar pedido', cancelLabel: 'Volver', danger: true })) && onMove(o, 'cancelled')}>
              <Ban /> Cancelar pedido
            </Button>
          )}
        </div>
      }
    >
      <div className="stack">
        <div className="field">
          <span>Estado</span>
          <div className="row">
            {ORDER_FLOW.map((s) => (
              <button
                key={s}
                type="button"
                className={`btn sm ${o.status === s ? 'primary' : ''}`}
                style={o.status === s ? { background: COL_COLOR[s] } : undefined}
                onClick={() => onMove(o, s)}
              >
                {orderStatusLabel(s, o.fulfillment)}
              </button>
            ))}
          </div>
        </div>
        <div className="grid2">
          <div className="card flat" style={{ padding: '0.9rem' }}>
            <div className="muted xs">Cliente</div>
            <div className="strong">{o.customerName}</div>
            <div className="row small" style={{ marginTop: 6 }}>
              <a className="btn sm" href={`tel:${o.phone.replace(/[^\d+]/g, '')}`}>
                <Phone /> {o.phone}
              </a>
              <a className="btn sm wa" href={waLink(o.phone, '')} target="_blank" rel="noreferrer">
                <MessageCircle /> WhatsApp
              </a>
            </div>
          </div>
          <div className="card flat" style={{ padding: '0.9rem' }}>
            <div className="muted xs">{o.fulfillment === 'delivery' ? 'Envío' : 'Retiro'}</div>
            <div className="strong">{o.fulfillment === 'delivery' ? o.address : 'Retira en el local'}</div>
            <div className="muted small">
              {[o.zoneName, o.timeSlot, `Pedido a las ${formatTime(o.createdAt)}`].filter(Boolean).join(' · ')}
            </div>
          </div>
        </div>
        <div className="table-wrap" style={{ boxShadow: 'none' }}>
          <table>
            <tbody>
              {o.items.map((it, i) => (
                <tr key={i}>
                  <td style={{ width: 40 }} className="strong">
                    {it.quantity}×
                  </td>
                  <td>
                    {it.name}
                    {it.choices.length > 0 && <div className="muted small">{it.choices.map((c) => `${c.group}: ${c.name}`).join(' · ')}</div>}
                    {it.note && <div className="muted small">“{it.note}”</div>}
                  </td>
                  <td className="num">{money(it.lineTotal)}</td>
                </tr>
              ))}
              {o.deliveryFee > 0 && (
                <tr>
                  <td />
                  <td className="muted">Envío</td>
                  <td className="num">{money(o.deliveryFee)}</td>
                </tr>
              )}
              <tr>
                <td />
                <td className="strong">Total</td>
                <td className="num strong">{money(o.total)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="row">
          <span className={`badge ${o.paid ? 'ok' : 'warn'}`}>
            {PAYMENT_LABEL[o.paymentMethod]} · {o.paid ? 'Pagado' : 'Pendiente de cobro'}
          </span>
          {o.notes && <span className="chip">📝 {o.notes}</span>}
        </div>
      </div>
    </Modal>
  );
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
