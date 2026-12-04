// Pedidos (Premium): tablero del día pensado para el personal. Cuatro pasos, como ve el cliente en el
// seguimiento: Nuevo → Aceptado → En camino (o Listo para retirar) → Entregado.
// Vistas: Tablero (todo), Reparto (para el delivery), Cocina (qué preparar) y Cancelados.
import {
  ArrowRight,
  Ban,
  Bell,
  BellOff,
  Bike,
  Check,
  ChefHat,
  ClipboardCheck,
  LayoutGrid,
  MapPin,
  PackageCheck,
  Phone,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  Store as StoreIcon,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../api';
import { useConfirm } from '../../components/Confirm';
import { Help } from '../../components/Help';
import { PageHead } from '../../components/Layout';
import { Button, EmptyState, Modal, PageSkeleton, Segmented, Switch, formatTime, useAsync, useNow, useToast } from '../../components/ui';
import { WhatsAppIcon } from '../../components/WhatsApp';
import { DEFAULT_MESSAGES, ORDER_FLOW, PAYMENT_LABEL, TIMEZONE, fillMessage, flowStatus, money, orderStatusLabel, prettyPhone, todayISO, waLink } from '../../lib/domain';
import type { Business, Order, OrderStatus } from '../../lib/types';
import { PremiumOnly, usePanel } from './Panel';

/** Color de cada paso (relleno) — el borde y las líneas son siempre oscuros, como en el seguimiento. */
const STEP_COLOR: Record<OrderStatus, string> = {
  new: '#2563eb',
  accepted: '#7c3aed',
  preparing: '#7c3aed',
  on_the_way: '#0e9f9a',
  delivered: '#16a34a',
  cancelled: '#94a3b8',
};
const STEP_ICON = { new: ClipboardCheck, accepted: Check, preparing: Check, on_the_way: Bike, delivered: PackageCheck, cancelled: Ban } as const;
const ACTIVE: OrderStatus[] = ['new', 'accepted', 'preparing', 'on_the_way'];
const COL_TITLE: Record<string, string> = { new: 'Nuevos', accepted: 'Aceptados', on_the_way: 'En camino / listos', delivered: 'Entregados' };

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
const fmtMin = (m: number) => (m < 60 ? `${Math.max(0, Math.floor(m))} min` : `${Math.floor(m / 60)} h ${String(Math.floor(m % 60)).padStart(2, '0')} min`);
const nextOf = (s: OrderStatus): OrderStatus | null => {
  const i = ORDER_FLOW.indexOf(flowStatus(s));
  return i >= 0 && i < ORDER_FLOW.length - 1 ? ORDER_FLOW[i + 1] : null;
};
/** Texto del botón para pasar al paso siguiente. */
const nextLabel = (o: Order): string => {
  const n = nextOf(o.status);
  if (n === 'accepted') return 'Aceptar';
  if (n === 'on_the_way') return o.fulfillment === 'pickup' ? 'Listo para retirar' : 'Salió · En camino';
  if (n === 'delivered') return 'Entregado';
  return '';
};
const mapsUrl = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
/** Mensaje de WhatsApp según cómo está el pedido (el de "aceptado" si todavía es nuevo). */
const statusMessage = (b: Business, o: Order) => {
  const st = flowStatus(o.status) === 'new' ? 'accepted' : flowStatus(o.status);
  const tpl = st === 'on_the_way' && o.fulfillment === 'pickup' ? '¡{nombre}, tu pedido #{numero} está listo para retirar! Total: {total}.' : (b.settings.messages[st] ?? DEFAULT_MESSAGES[st] ?? `Hola {nombre}! Te escribimos por tu pedido #{numero}.`);
  return fillMessage(tpl, b, o);
};

function useNarrow(q = '(max-width: 900px)') {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

export default function Orders() {
  const { premium } = usePanel();
  if (!premium) return <PremiumOnly what="El tablero de pedidos" />;
  return <Board />;
}

type View = 'board' | 'delivery' | 'kitchen' | 'cancelled';

function Board() {
  const { business: b } = usePanel();
  const toast = useToast();
  const confirm = useConfirm();
  const now = useNow(15000);
  const narrow = useNarrow();
  const since = useRef(new Date(Date.now() - 36 * 3600 * 1000).toISOString());
  const { data, loading, reload, setData } = useAsync(() => api.listOrders(b.id, { from: since.current }), [b.id]);
  const [sound, setSound] = useState(() => localStorage.getItem('pp_sound') === '1');
  const [view, setView] = useState<View>('board');
  const [kind, setKind] = useState<'all' | 'delivery' | 'pickup'>('all');
  const [q, setQ] = useState('');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropCol, setDropCol] = useState<OrderStatus | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [mobileCol, setMobileCol] = useState<OrderStatus | null>(null);
  const [allDelivered, setAllDelivered] = useState(false);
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
        setTimeout(() => setFresh((f) => new Set([...f].filter((id) => !arrived.some((o) => o.id === id)))), 10000);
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
    } catch (e) {
      setData(prev);
      toast((e as Error).message, 'bad');
    }
  }

  async function togglePaid(o: Order) {
    try {
      const upd = await api.updateOrder(o.id, { paid: !o.paid });
      setData((d) => d?.map((x) => (x.id === o.id ? upd : x)));
      toast(upd.paid ? `Pedido #${o.number}: cobrado` : `Pedido #${o.number}: sin cobrar`);
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  }

  async function remove(o: Order) {
    const ok = await confirm({
      title: `¿Eliminar el pedido #${o.number}?`,
      text: (
        <>
          Se borra del tablero, de las ventas y del Excel. Esto no se puede deshacer.
          {o.status !== 'delivered' && o.status !== 'cancelled' && o.items.some((it) => it.stocked) ? ' Las unidades vuelven al stock.' : ''} Si solo no se va a entregar, mejor <b>cancelalo</b>.
        </>
      ),
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteOrder(o.id);
      setData((d) => d?.filter((x) => x.id !== o.id));
      setDetailId(null);
      toast(`Pedido #${o.number} eliminado`);
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  }

  const orders = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data ?? []).filter((o) => (kind === 'all' || o.fulfillment === kind) && (!term || `${o.number} ${o.customerName} ${o.phone} ${o.address}`.toLowerCase().includes(term)));
  }, [data, kind, q]);

  // Los que llegan primero se atienden primero: los nuevos se suman abajo.
  const column = (col: OrderStatus) =>
    orders
      .filter((o) => flowStatus(o.status) === col)
      .sort((a, c) => (col === 'delivered' ? c.updatedAt.localeCompare(a.updatedAt) : a.createdAt.localeCompare(c.createdAt)));

  if (loading && !data) return <PageSkeleton />;
  const all = data ?? [];
  const today = todayISO();
  const todays = all.filter((o) => localDay(o.createdAt) === today && o.status !== 'cancelled');
  const active = all.filter((o) => ACTIVE.includes(o.status));
  const unpaid = all.filter((o) => !o.paid && o.status !== 'cancelled');
  const cancelled = orders.filter((o) => o.status === 'cancelled');
  const toDeliver = all.filter((o) => o.fulfillment === 'delivery' && ['accepted', 'preparing', 'on_the_way'].includes(o.status));
  const detail = all.find((o) => o.id === detailId) ?? null;
  const shownCol = mobileCol ?? (ORDER_FLOW.find((c) => column(c).length > 0 && c !== 'delivered') ?? 'new');
  const card = (o: Order) => (
    <OrderCard key={o.id} o={o} business={b} now={now} fresh={fresh.has(o.id)} dragging={dragId === o.id} onOpen={() => setDetailId(o.id)} onMove={move} onPaid={togglePaid} onDrag={setDragId} />
  );

  return (
    <div className="orders-page">
      <PageHead
        title="Pedidos"
        sub={
          <span className="row">
            <span className="badge ok">
              <span className="dot live" /> En vivo
            </span>
            Se actualiza solo
            <Help>Tocá el botón de cada pedido para pasarlo al paso siguiente (o arrastralo de columna). El cliente lo ve al instante en el seguimiento. El tiempo de cada pedido es lo que lleva esperando desde que entró.</Help>
          </span>
        }
        actions={
          <div className="row nowrap orders-head-actions">
            <Switch
              checked={sound}
              onChange={(v) => {
                setSound(v);
                localStorage.setItem('pp_sound', v ? '1' : '0');
                if (v) beep();
              }}
              label={
                <span className="row nowrap small strong" style={{ gap: 4 }} title="Suena cuando entra un pedido nuevo">
                  {sound ? <Bell size={16} /> : <BellOff size={16} />} Sonido
                </span>
              }
            />
            <LiveClock />
          </div>
        }
      />

      <div className="ob-stats">
        <div>
          <span>Pedidos de hoy</span>
          <b>{todays.length}</b>
        </div>
        <div>
          <span>Vendido hoy</span>
          <b>{money(todays.reduce((s, o) => s + o.total, 0))}</b>
        </div>
        <div>
          <span>En curso</span>
          <b>{active.length}</b>
        </div>
        <div>
          <span>Sin cobrar</span>
          <b>
            {money(unpaid.reduce((s, o) => s + o.total, 0))} <small>({unpaid.length})</small>
          </b>
        </div>
      </div>

      <div className="board-toolbar">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'board', label: <><LayoutGrid /> Tablero</> },
            { value: 'delivery', label: <><Bike /> Reparto{toDeliver.length ? ` (${toDeliver.length})` : ''}</> },
            { value: 'kitchen', label: <><ChefHat /> Cocina</> },
            { value: 'cancelled', label: `Cancelados (${all.filter((o) => o.status === 'cancelled').length})` },
          ]}
        />
        {view === 'board' && (
          <div className="row nowrap board-filters">
            <Segmented
              value={kind}
              onChange={setKind}
              options={[
                { value: 'all', label: 'Todos' },
                { value: 'delivery', label: 'Envío' },
                { value: 'pickup', label: 'Retiro' },
              ]}
            />
            <div className="input-icon">
              <Search />
              <input className="input" placeholder="Buscar #, nombre o dirección" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
        )}
      </div>

      {view === 'kitchen' ? (
        <Kitchen orders={all} now={now} onOpen={(o) => setDetailId(o.id)} onMove={move} />
      ) : view === 'delivery' ? (
        <Delivery orders={all} business={b} now={now} onOpen={(o) => setDetailId(o.id)} onMove={move} onPaid={togglePaid} />
      ) : view === 'cancelled' ? (
        cancelled.length === 0 ? (
          <div className="card">
            <EmptyState icon={<Ban />} title="No hay pedidos cancelados" text="Los pedidos que canceles quedan acá por si hay que restaurarlos." />
          </div>
        ) : (
          <div className="ob-list">
            {cancelled.map((o) => (
              <div key={o.id} className="oc cancelled">
                <button className="oc-main" onClick={() => setDetailId(o.id)} aria-label={`Ver pedido ${o.number}`}>
                  <div className="oc-top">
                    <span className="oc-num">#{o.number}</span>
                    <strong className="oc-name">{o.customerName}</strong>
                    <span className="oc-wait">{formatTime(o.createdAt)}</span>
                  </div>
                  <div className="oc-items">{o.items.map((it) => `${it.quantity}× ${it.name}`).join(' · ')}</div>
                </button>
                <div className="oc-actions">
                  <button className="oc-next" style={{ '--c': STEP_COLOR.new } as React.CSSProperties} onClick={() => move(o, 'new')}>
                    <RotateCcw /> Restaurar
                  </button>
                  <button className="oc-icon" onClick={() => remove(o)} aria-label={`Eliminar pedido ${o.number}`} title="Eliminar">
                    <Trash2 />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <>
          {narrow && (
            <div className="ob-steps" role="tablist" aria-label="Estados">
              {ORDER_FLOW.map((c) => {
                const Ico = STEP_ICON[c];
                return (
                  <button key={c} role="tab" aria-selected={shownCol === c} className={shownCol === c ? 'on' : ''} style={{ '--c': STEP_COLOR[c] } as React.CSSProperties} onClick={() => setMobileCol(c)}>
                    <span className="ob-dot">
                      <Ico />
                    </span>
                    <span className="ob-lbl">{c === 'on_the_way' ? 'En camino' : COL_TITLE[c]}</span>
                    <b>{column(c).length}</b>
                  </button>
                );
              })}
            </div>
          )}
          <div className={`ob-board ${narrow ? 'one' : ''}`}>
            {ORDER_FLOW.filter((c) => !narrow || c === shownCol).map((col) => {
              const list = column(col);
              const Ico = STEP_ICON[col];
              const shown = col === 'delivered' && !allDelivered ? list.slice(0, 6) : list;
              return (
                <section
                  key={col}
                  data-col={col}
                  className={`ob-col ${dropCol === col ? 'drop' : ''}`}
                  style={{ '--c': STEP_COLOR[col] } as React.CSSProperties}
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
                  {!narrow && (
                    <header className="ob-head">
                      <span className="ob-dot">
                        <Ico />
                      </span>
                      <h3>{COL_TITLE[col]}</h3>
                      <b>{list.length}</b>
                    </header>
                  )}
                  <div className="ob-cards">
                    {list.length === 0 && <div className="ob-empty">{col === 'new' ? 'Los pedidos nuevos aparecen acá' : 'Nada por ahora'}</div>}
                    {shown.map(card)}
                    {col === 'delivered' && list.length > 6 && (
                      <button className="link-btn small" onClick={() => setAllDelivered((v) => !v)}>
                        {allDelivered ? 'Ver menos' : `Ver los ${list.length} entregados`}
                      </button>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}

      {detail && <OrderDetail order={detail} business={b} now={now} onClose={() => setDetailId(null)} onMove={move} onPaid={togglePaid} onDelete={remove} />}
    </div>
  );
}

/** Reloj grande del tablero (se actualiza cada segundo sin redibujar todo el tablero). */
function LiveClock() {
  const [t, setT] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setT(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const time = new Intl.DateTimeFormat('es-AR', { timeZone: TIMEZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t);
  const sec = new Intl.DateTimeFormat('es-AR', { timeZone: TIMEZONE, second: '2-digit' }).format(t).padStart(2, '0');
  const day = new Intl.DateTimeFormat('es-AR', { timeZone: TIMEZONE, weekday: 'long', day: 'numeric', month: 'long' }).format(t);
  return (
    <div className="live-clock" aria-label={`Hora actual ${time}`}>
      <span className="t tabular">
        {time}
        <small>:{sec}</small>
      </span>
      <span className="d">{day}</span>
    </div>
  );
}

/** Botón para cobrar: se ve como una casilla que se tilda. */
function PaidToggle({ o, onPaid }: { o: Order; onPaid: (o: Order) => void }) {
  return (
    <button
      type="button"
      className={`paid-toggle ${o.paid ? 'on' : ''}`}
      onClick={() => onPaid(o)}
      aria-pressed={o.paid}
      title={o.paid ? 'Tocá si todavía no está cobrado' : 'Tocá cuando lo cobres'}
    >
      <span className="box">{o.paid && <Check />}</span>
      {o.paid ? 'Cobrado' : 'Sin cobrar'}
    </button>
  );
}

function WaButton({ b, o, label }: { b: Business; o: Order; label?: boolean }) {
  const text = statusMessage(b, o);
  return (
    <a className={`oc-wa ${label ? 'wide' : ''}`} href={waLink(o.phone, text)} target="_blank" rel="noreferrer" title={`WhatsApp al cliente: “${text}”`} aria-label="Avisar por WhatsApp">
      <WhatsAppIcon size={18} />
      {label && <span>WhatsApp</span>}
    </a>
  );
}

function OrderCard({
  o,
  business: b,
  now,
  fresh,
  dragging,
  onOpen,
  onMove,
  onPaid,
  onDrag,
}: {
  o: Order;
  business: Business;
  now: number;
  fresh: boolean;
  dragging?: boolean;
  onOpen: () => void;
  onMove: (o: Order, s: OrderStatus) => void;
  onPaid: (o: Order) => void;
  onDrag: (id: string | null) => void;
}) {
  const next = nextOf(o.status);
  const isActive = ACTIVE.includes(o.status);
  const items = o.items.map((it) => `${it.quantity}× ${it.name}${it.choices.length ? ` (${it.choices.map((c) => c.name).join(', ')})` : ''}`).join(' · ');
  return (
    <article
      className={`oc ${fresh ? 'fresh' : ''} ${dragging ? 'dragging' : ''}`}
      style={{ '--c': STEP_COLOR[flowStatus(o.status)] } as React.CSSProperties}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', o.id);
        onDrag(o.id);
      }}
      onDragEnd={() => onDrag(null)}
    >
      <button className="oc-main" onClick={onOpen} aria-label={`Ver pedido ${o.number}`}>
        <div className="oc-top">
          <span className="oc-num">#{o.number}</span>
          <strong className="oc-name">{o.customerName}</strong>
          {fresh ? (
            <span className="oc-fresh">Nuevo</span>
          ) : isActive ? (
            <span className="oc-wait" title={`Entró a las ${formatTime(o.createdAt)}`}>
              {fmtMin(minutesSince(o.createdAt, now))}
            </span>
          ) : (
            <span className="oc-wait muted" title="Hora de entrega">
              {formatTime(o.updatedAt)}
            </span>
          )}
        </div>
        <div className="oc-items">{items}</div>
        <div className="oc-where">
          {o.fulfillment === 'delivery' ? <Bike /> : <StoreIcon />}
          <span className="truncate">{o.fulfillment === 'delivery' ? o.address || 'Envío' : 'Retira en el local'}</span>
          {o.timeSlot && <em>{o.timeSlot}</em>}
        </div>
        {o.notes && <div className="oc-note">“{o.notes}”</div>}
      </button>
      <div className="oc-pay">
        <span className="oc-total tabular">{money(o.total)}</span>
        <span className="oc-method">{PAYMENT_LABEL[o.paymentMethod].split(' (')[0]}</span>
        <PaidToggle o={o} onPaid={onPaid} />
      </div>
      {next && (
        <div className="oc-actions">
          <button className="oc-next" style={{ '--c': STEP_COLOR[next] } as React.CSSProperties} onClick={() => onMove(o, next)}>
            {nextLabel(o)} <ArrowRight />
          </button>
          <WaButton b={b} o={o} />
        </div>
      )}
    </article>
  );
}

/** Reparto: lo que tiene que salir y lo que está en camino, con la dirección bien grande. */
function Delivery({ orders, business: b, now, onOpen, onMove, onPaid }: { orders: Order[]; business: Business; now: number; onOpen: (o: Order) => void; onMove: (o: Order, s: OrderStatus) => void; onPaid: (o: Order) => void }) {
  const byTime = (a: Order, c: Order) => a.createdAt.localeCompare(c.createdAt);
  const ready = orders.filter((o) => o.fulfillment === 'delivery' && flowStatus(o.status) === 'accepted').sort(byTime);
  const onWay = orders.filter((o) => o.fulfillment === 'delivery' && o.status === 'on_the_way').sort(byTime);
  const today = todayISO();
  const done = orders.filter((o) => o.fulfillment === 'delivery' && o.status === 'delivered' && localDay(o.updatedAt) === today).sort((a, c) => c.updatedAt.localeCompare(a.updatedAt));
  const block = (title: string, list: Order[], st: OrderStatus) => (
    <section className="rp-block">
      <h3 className="rp-title" style={{ '--c': STEP_COLOR[st] } as React.CSSProperties}>
        <span className="ob-dot">{st === 'on_the_way' ? <Bike /> : <Check />}</span>
        {title} <b>{list.length}</b>
      </h3>
      {list.length === 0 && <div className="ob-empty">{st === 'on_the_way' ? 'No hay pedidos en camino' : 'No hay pedidos esperando salir'}</div>}
      <div className="rp-list">
        {list.map((o) => (
          <article key={o.id} className="rp-card" style={{ '--c': STEP_COLOR[flowStatus(o.status)] } as React.CSSProperties}>
            <div className="rp-top">
              <button className="oc-num link-btn" onClick={() => onOpen(o)}>
                #{o.number}
              </button>
              <strong className="grow truncate">{o.customerName}</strong>
              <span className="oc-wait">{fmtMin(minutesSince(o.createdAt, now))}</span>
            </div>
            <a className="rp-address" href={mapsUrl(o.address)} target="_blank" rel="noreferrer">
              <MapPin />
              <span>
                <strong>{o.address || 'Sin dirección'}</strong>
                {o.zoneName && <small>{o.zoneName}</small>}
              </span>
              <em>Abrir mapa</em>
            </a>
            <div className={`rp-money ${o.paid ? 'paid' : ''}`}>
              <span className="rp-money-txt">
                {o.paid ? (
                  <>
                    <small>Ya está pagado</small>
                    <b>{money(o.total)}</b>
                  </>
                ) : (
                  <>
                    <small>Cobrar en {PAYMENT_LABEL[o.paymentMethod].split(' (')[0].toLowerCase()}</small>
                    <b>{money(o.total)}</b>
                  </>
                )}
              </span>
              <PaidToggle o={o} onPaid={onPaid} />
            </div>
            <div className="oc-items">{o.items.map((it) => `${it.quantity}× ${it.name}`).join(' · ')}</div>
            {(o.notes || (o.timeSlot && !/antes posible/i.test(o.timeSlot))) && (
              <div className="oc-note">{[o.timeSlot && !/antes posible/i.test(o.timeSlot) && `Horario: ${o.timeSlot}`, o.notes && `“${o.notes}”`].filter(Boolean).join(' · ')}</div>
            )}
            <div className="oc-actions">
              <button className="oc-next lg" style={{ '--c': STEP_COLOR[o.status === 'on_the_way' ? 'delivered' : 'on_the_way'] } as React.CSSProperties} onClick={() => onMove(o, o.status === 'on_the_way' ? 'delivered' : 'on_the_way')}>
                {o.status === 'on_the_way' ? (
                  <>
                    <PackageCheck /> Entregado
                  </>
                ) : (
                  <>
                    <Bike /> Salió · En camino
                  </>
                )}
              </button>
              {o.phone ? (
                <a className="oc-icon lg" href={`tel:${o.phone.replace(/[^\d+]/g, '')}`} aria-label="Llamar al cliente" title="Llamar">
                  <Phone />
                </a>
              ) : null}
              <WaButton b={b} o={o} />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
  return (
    <div className="reparto">
      {block('Para salir', ready, 'accepted')}
      {block('En camino', onWay, 'on_the_way')}
      {done.length > 0 && (
        <p className="muted small" style={{ marginTop: 4 }}>
          Entregados hoy: <b>{done.length}</b> · {done.slice(0, 8).map((o) => `#${o.number}`).join(', ')}
          {done.length > 8 ? '…' : ''}
        </p>
      )}
    </div>
  );
}

/** Lo que hay que preparar, sumado entre todos los pedidos en curso. */
function Kitchen({ orders, now, onOpen, onMove }: { orders: Order[]; now: number; onOpen: (o: Order) => void; onMove: (o: Order, s: OrderStatus) => void }) {
  const [withNew, setWithNew] = useState(true);
  const statuses: OrderStatus[] = withNew ? ['new', 'accepted', 'preparing'] : ['accepted', 'preparing'];
  const list = orders.filter((o) => statuses.includes(o.status)).sort((a, c) => a.createdAt.localeCompare(c.createdAt));
  // Los que ya salieron o esperan en el mostrador, para marcarlos entregados desde la cocina.
  const out = orders.filter((o) => o.status === 'on_the_way').sort((a, c) => a.createdAt.localeCompare(c.createdAt));
  const groups = useMemo(() => {
    const m = new Map<string, { name: string; total: number; variants: Map<string, { label: string; qty: number; refs: { o: Order; qty: number; note: string }[] }> }>();
    for (const o of list)
      for (const it of o.items) {
        const g = m.get(it.name) ?? { name: it.name, total: 0, variants: new Map() };
        g.total += it.quantity;
        const label = it.choices.map((c) => c.name).join(' · ');
        const v = g.variants.get(label) ?? { label, qty: 0, refs: [] };
        v.qty += it.quantity;
        v.refs.push({ o, qty: it.quantity, note: it.note });
        g.variants.set(label, v);
        m.set(it.name, g);
      }
    return [...m.values()].sort((a, c) => c.total - a.total);
  }, [list]);
  const units = groups.reduce((s, g) => s + g.total, 0);
  const row = (o: Order) => {
    const next = nextOf(o.status);
    return (
      <div key={o.id} className="kq-row" style={{ '--c': STEP_COLOR[flowStatus(o.status)] } as React.CSSProperties}>
        <button className="oc-num link-btn" onClick={() => onOpen(o)}>
          #{o.number}
        </button>
        <span className="kq-state">{orderStatusLabel(o.status, o.fulfillment)}</span>
        <span className="grow small truncate">
          {o.fulfillment === 'delivery' ? <Bike size={14} className="muted" /> : <StoreIcon size={14} className="muted" />} {o.items.map((it) => `${it.quantity}× ${it.name}`).join(', ')}
        </span>
        <span className="oc-wait">{fmtMin(minutesSince(o.createdAt, now))}</span>
        {next && (
          <button className="oc-next sm" style={{ '--c': STEP_COLOR[next] } as React.CSSProperties} onClick={() => onMove(o, next)}>
            {nextLabel(o)}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="kitchen">
      <div className="spread" style={{ marginBottom: 10 }}>
        <div className="small muted">
          <strong style={{ color: 'var(--text)' }}>{units} unidades</strong> para preparar en <strong style={{ color: 'var(--text)' }}>{list.length} pedidos</strong>
        </div>
        <Switch checked={withNew} onChange={setWithNew} label={<span className="small">Incluir pedidos nuevos (sin aceptar)</span>} />
      </div>
      {groups.length === 0 ? (
        <div className="card">
          <EmptyState icon={<ChefHat />} title="No hay nada para preparar" text="Cuando aceptes pedidos, acá vas a ver todo lo que hay que hacer, sumado." />
        </div>
      ) : (
        <div className="kitchen-grid">
          {groups.map((g) => (
            <div key={g.name} className="kitchen-card">
              <div className="row nowrap">
                <span className="kq tabular">{g.total}</span>
                <strong className="grow">{g.name}</strong>
              </div>
              {[...g.variants.values()].map((v) => (
                <div key={v.label} className="kvar">
                  <div className="row nowrap">
                    <span className="strong tabular">{v.qty}×</span>
                    <span className="grow">{v.label || 'Sin variantes'}</span>
                  </div>
                  <div className="krefs">
                    {v.refs.map((r, k) => (
                      <button key={k} className="kref" style={{ '--col': STEP_COLOR[flowStatus(r.o.status)] } as React.CSSProperties} onClick={() => onOpen(r.o)} title={`Pedido de ${r.o.customerName}`}>
                        #{r.o.number}
                        {r.qty > 1 ? ` ×${r.qty}` : ''}
                        {r.note && <i> “{r.note}”</i>}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      {list.length > 0 && (
        <>
          <h3 style={{ margin: '18px 0 8px' }}>Por pedido, en orden de llegada</h3>
          <div className="kitchen-queue">{list.map(row)}</div>
        </>
      )}
      {out.length > 0 && (
        <>
          <h3 style={{ margin: '18px 0 8px' }}>En camino o esperando en el mostrador</h3>
          <div className="kitchen-queue">{out.map(row)}</div>
        </>
      )}
    </div>
  );
}

/** Pasos del pedido, como los ve el cliente en el seguimiento. Se puede tocar cualquiera. */
function Stepper({ o, onMove }: { o: Order; onMove: (s: OrderStatus) => void }) {
  const idx = ORDER_FLOW.indexOf(flowStatus(o.status));
  return (
    <div className="o-stepper" role="group" aria-label="Estado del pedido">
      {ORDER_FLOW.map((s, i) => {
        const Ico = STEP_ICON[s];
        return (
          <button
            key={s}
            type="button"
            className={`${i <= idx ? 'done' : ''} ${i === idx ? 'current' : ''}`}
            style={{ '--c': STEP_COLOR[s] } as React.CSSProperties}
            onClick={() => onMove(s)}
            aria-pressed={i === idx}
          >
            <span className="ob-dot">
              <Ico />
            </span>
            {orderStatusLabel(s, o.fulfillment)}
          </button>
        );
      })}
    </div>
  );
}

function OrderDetail({
  order: o,
  business: b,
  now,
  onClose,
  onMove,
  onPaid,
  onDelete,
}: {
  order: Order;
  business: Business;
  now: number;
  onClose: () => void;
  onMove: (o: Order, s: OrderStatus) => void;
  onPaid: (o: Order) => void;
  onDelete: (o: Order) => void;
}) {
  const confirm = useConfirm();
  const quick = quickMessages(b, o);
  const next = nextOf(o.status);
  function printTicket() {
    const w = window.open('', '_blank', 'width=380,height=640');
    if (!w) return;
    const rows = o.items
      .map((it) => `<tr><td>${it.quantity}×</td><td>${esc(it.name)}${it.choices.length ? `<br><small>${esc(it.choices.map((c) => c.name).join(', '))}</small>` : ''}${it.note ? `<br><small>“${esc(it.note)}”</small>` : ''}</td><td style="text-align:right">${money(it.lineTotal)}</td></tr>`)
      .join('');
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Pedido ${o.number}</title><style>body{font:14px monospace;margin:16px}h1{font-size:20px;margin:0}table{width:100%;border-collapse:collapse}td{padding:4px 0;vertical-align:top}hr{border:none;border-top:1px dashed #000}</style></head><body>
<h1>${esc(b.name)}</h1><p>Pedido #${o.number} · ${formatTime(o.createdAt)}</p><hr>
<table>${rows}</table><hr>
${(o.promotions ?? []).map((x) => `<p>${esc(x.name)}: -${money(x.amount)}</p>`).join('')}${o.deliveryFee ? `<p>Envío: ${money(o.deliveryFee)}</p>` : ''}<p><b>TOTAL: ${money(o.total)}</b></p><hr>
<p>${esc(o.customerName)}${o.phone ? ' · ' + esc(o.phone) : ''}<br>${o.fulfillment === 'delivery' ? 'Entrega: ' + esc(o.address) : 'Retira en el local'}${o.timeSlot ? '<br>Horario: ' + esc(o.timeSlot) : ''}<br>Pago: ${PAYMENT_LABEL[o.paymentMethod]} ${o.paid ? '(pagado)' : ''}${o.notes ? '<br>Notas: ' + esc(o.notes) : ''}</p>
<script>window.onload=()=>{window.print();}</script></body></html>`);
    w.document.close();
  }

  return (
    <Modal
      title={`Pedido #${o.number} · ${o.customerName}`}
      icon={
        <div className="icon-tile sm" style={{ background: `${STEP_COLOR[flowStatus(o.status)]}1a`, color: STEP_COLOR[flowStatus(o.status)] }}>
          <Receipt />
        </div>
      }
      onClose={onClose}
      wide
      footer={
        <div className="spread">
          <div className="row">
            <Button size="sm" onClick={printTicket}>
              <Printer /> Imprimir comanda
            </Button>
          </div>
          <div className="row">
            {o.status !== 'cancelled' && o.status !== 'delivered' && (
              <Button size="sm" variant="danger" onClick={async () => (await confirm({ title: `¿Cancelar el pedido #${o.number}?`, text: 'Lo podés restaurar después desde “Cancelados”.', confirmLabel: 'Cancelar pedido', cancelLabel: 'Volver', danger: true })) && onMove(o, 'cancelled')}>
                <Ban /> Cancelar pedido
              </Button>
            )}
            {o.status === 'cancelled' && (
              <Button size="sm" onClick={() => onMove(o, 'new')}>
                <RotateCcw /> Restaurar
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => onDelete(o)}>
              <Trash2 /> Eliminar
            </Button>
          </div>
        </div>
      }
    >
      <div className="stack">
        {o.status === 'cancelled' ? <div className="alert bad">Este pedido está cancelado.</div> : <Stepper o={o} onMove={(s) => onMove(o, s)} />}
        {next && o.status !== 'cancelled' && (
          <div className="oc-actions">
            <button className="oc-next lg" style={{ '--c': STEP_COLOR[next] } as React.CSSProperties} onClick={() => onMove(o, next)}>
              {nextLabel(o)} <ArrowRight />
            </button>
            <WaButton b={b} o={o} label />
          </div>
        )}
        <div className="grid2">
          <div className="od-box">
            <small>Cliente</small>
            <strong>{o.customerName}</strong>
            <span className="muted small">{o.phone ? prettyPhone(o.phone) : 'Escribió desde su WhatsApp'}</span>
            {o.phone && (
              <div className="row small" style={{ marginTop: 6 }}>
                <a className="btn sm" href={`tel:${o.phone.replace(/[^\d+]/g, '')}`}>
                  <Phone /> Llamar
                </a>
              </div>
            )}
          </div>
          <div className="od-box">
            <small>{o.fulfillment === 'delivery' ? 'Envío a' : 'Retiro'}</small>
            {o.fulfillment === 'delivery' ? (
              <a className="strong od-link" href={mapsUrl(o.address)} target="_blank" rel="noreferrer">
                {o.address} <MapPin size={14} />
              </a>
            ) : (
              <strong>Retira en el local</strong>
            )}
            <span className="muted small">
              {[o.zoneName, o.timeSlot, `Entró a las ${formatTime(o.createdAt)}`, ACTIVE.includes(o.status) ? `espera ${fmtMin(minutesSince(o.createdAt, now))}` : ''].filter(Boolean).join(' · ')}
            </span>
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
              {(o.promotions ?? []).map((x) => (
                <tr key={x.id}>
                  <td />
                  <td style={{ color: '#15803d' }}>{x.name}</td>
                  <td className="num" style={{ color: '#15803d' }}>
                    −{money(x.amount)}
                  </td>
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
        <div className="oc-pay">
          <span className="oc-method">Pago: {PAYMENT_LABEL[o.paymentMethod]}</span>
          <PaidToggle o={o} onPaid={onPaid} />
        </div>
        {o.notes && <div className="oc-note">Notas: “{o.notes}”</div>}
        <div className="field">
          <span>Mensajes rápidos por WhatsApp</span>
          <div className="quick-msgs">
            {quick.map((m) => (
              <a key={m.label} className="btn sm wa-soft" href={waLink(o.phone, m.text)} target="_blank" rel="noreferrer" title={m.text}>
                <WhatsAppIcon size={14} /> {m.label}
              </a>
            ))}
          </div>
          {!o.phone && <small className="muted">Como el cliente te escribió desde su WhatsApp, al tocar un mensaje elegís su chat y el texto ya va escrito.</small>}
        </div>
      </div>
    </Modal>
  );
}

/** Mensajes listos para mandarle al cliente desde el detalle del pedido. */
function quickMessages(b: Business, o: Order): { label: string; text: string }[] {
  const fill = (t: string) => fillMessage(t, b, o);
  const msg = (st: OrderStatus) => fill(b.settings.messages[st] ?? DEFAULT_MESSAGES[st] ?? '');
  const out = [
    { label: 'Recibimos tu pedido', text: msg('accepted') },
    { label: 'Hay una demora', text: fill('Hola {nombre}, tu pedido #{numero} viene con unos minutos de demora. ¡Gracias por la paciencia!') },
    { label: o.fulfillment === 'pickup' ? 'Listo para retirar' : 'Ya salió', text: o.fulfillment === 'pickup' ? fill('¡{nombre}, tu pedido #{numero} está listo para retirar! Total: {total}.') : msg('on_the_way') },
  ];
  if (o.fulfillment === 'delivery') out.push({ label: 'Confirmar dirección', text: fill(`Hola {nombre}, ¿nos confirmás la dirección de entrega del pedido #{numero}? Tenemos: ${o.address}`) });
  if (o.paymentMethod === 'transfer' && b.settings.transferAlias)
    out.push({ label: 'Datos para transferir', text: fill(`Hola {nombre}! El total de tu pedido #{numero} es {total}. Podés transferir al alias ${b.settings.transferAlias} y mandarnos el comprobante por acá.`) });
  out.push({ label: 'Gracias', text: msg('delivered') });
  return out.filter((m) => m.text);
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
