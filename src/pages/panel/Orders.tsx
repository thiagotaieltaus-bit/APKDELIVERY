import {
  ArrowDown,
  ArrowUp,
  Ban,
  Bike,
  ChefHat,
  LayoutGrid,
  Timer,
  Trash2,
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
import { Button, EmptyState, Modal, PageSkeleton, Segmented, Switch, formatTime, timeAgo, useAsync, useNow, useToast } from '../../components/ui';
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
  const { business: b, setBusiness } = usePanel();
  const toast = useToast();
  const confirm = useConfirm();
  const now = useNow(15000);
  const since = useRef(new Date(Date.now() - 36 * 3600 * 1000).toISOString());
  const { data, loading, reload, setData } = useAsync(() => api.listOrders(b.id, { from: since.current }), [b.id]);
  const [sound, setSound] = useState(() => localStorage.getItem('pp_sound') === '1');
  const [notify, setNotify] = useState<{ order: Order; text: string } | null>(null);
  const [view, setView] = useState<'board' | 'kitchen' | 'cancelled'>('board');
  const [kind, setKind] = useState<'all' | 'delivery' | 'pickup'>('all');
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState<Order | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropCol, setDropCol] = useState<OrderStatus | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const known = useRef<Set<string> | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const target = b.settings.targetMinutes ?? 30;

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
      setDetail(null);
      toast(`Pedido #${o.number} eliminado`);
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

  const column = (col: OrderStatus) =>
    orders
      .filter((o) => o.status === col)
      .sort((a, c) => (col === 'delivered' ? c.updatedAt.localeCompare(a.updatedAt) : c.priority - a.priority || a.createdAt.localeCompare(c.createdAt)));

  /** Sube o baja un pedido dentro de su columna (orden manual). */
  async function reorder(o: Order, dir: -1 | 1) {
    const list = column(o.status);
    const i = list.findIndex((x) => x.id === o.id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    const changes = list.map((x, k) => ({ x, priority: list.length - k })).filter(({ x, priority }) => x.priority !== priority);
    const prev = data;
    setData((d) => d?.map((x) => changes.find((c) => c.x.id === x.id) ? { ...x, priority: changes.find((c) => c.x.id === x.id)!.priority } : x));
    try {
      await Promise.all(changes.map(({ x, priority }) => api.updateOrder(x.id, { priority })));
    } catch (e) {
      setData(prev);
      toast((e as Error).message, 'bad');
    }
  }

  async function setTarget(m: number) {
    try {
      setBusiness(await api.updateBusiness(b.id, { settings: { ...b.settings, targetMinutes: m } }));
      toast(`Demora objetivo: ${m} minutos`);
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  }

  if (loading && !data) return <PageSkeleton />;
  const all = data ?? [];
  const today = todayISO();
  const todays = all.filter((o) => localDay(o.createdAt) === today && o.status !== 'cancelled');
  const active = all.filter((o) => ['new', 'accepted', 'preparing', 'on_the_way'].includes(o.status));
  const lateCount = active.filter((o) => minutesSince(o.createdAt, now) >= target).length;
  const unpaid = all.filter((o) => !o.paid && o.status !== 'cancelled');
  const cancelled = orders.filter((o) => o.status === 'cancelled');
  const cardProps = { now, target, onMove: move, onPaid: togglePaid, onDelete: remove };

  return (
    <>
      <PageHead
        title="Pedidos"
        sub={
          <span className="row">
            <span className="badge ok">
              <span className="dot live" /> En vivo
            </span>
            Últimas 36 horas
            <Help>Arrastrá las tarjetas o usá los botones. Cada vez que cambiás el estado aparece un aviso para mandarle WhatsApp al cliente con el mensaje ya escrito. El tiempo de cada tarjeta se cuenta desde que entró el pedido: se pone amarillo cerca de tu demora objetivo y rojo cuando la pasa.</Help>
          </span>
        }
        actions={
          <div className="row nowrap">
            <LiveClock />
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
          </div>
        }
      />
      <div className="kpis">
        <Kpi i={0} icon={<ShoppingBag />} tone="blue" label="Pedidos de hoy" value={String(todays.length)} />
        <Kpi i={1} icon={<TrendingUp />} tone="green" label="Vendido hoy" value={money(todays.reduce((s, o) => s + o.total, 0))} />
        <Kpi i={2} icon={<Clock />} tone="orange" label="En curso" value={String(active.length)} hint={lateCount ? `${lateCount} demorados` : 'ninguno demorado'} />
        <Kpi i={3} icon={<CircleDollarSign />} tone="violet" label="Sin cobrar" value={money(unpaid.reduce((s, o) => s + o.total, 0))} hint={`${unpaid.length} pedidos`} />
      </div>
      <div className="board-toolbar">
        <div className="row">
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: 'board', label: <><LayoutGrid /> Tablero</> },
              { value: 'kitchen', label: <><ChefHat /> Cocina</> },
              { value: 'cancelled', label: `Cancelados (${all.filter((o) => o.status === 'cancelled').length})` },
            ]}
          />
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              { value: 'all', label: 'Todos' },
              { value: 'delivery', label: <><Bike /> Envío</> },
              { value: 'pickup', label: <><StoreIcon /> Retiro</> },
            ]}
          />
        </div>
        <div className="row nowrap">
          <label className="row nowrap small" title="Desde que entra el pedido hasta entregarlo">
            <Timer size={16} className="muted" />
            <span className="muted" style={{ whiteSpace: 'nowrap' }}>Demora objetivo</span>
            <select className="input" style={{ width: 'auto', minHeight: 34, padding: '0 1.8rem 0 0.6rem' }} value={target} onChange={(e) => setTarget(Number(e.target.value))} aria-label="Demora objetivo">
              {[15, 20, 30, 40, 45, 60, 90].map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </select>
          </label>
          <div className="input-icon" style={{ width: 'min(100%, 240px)' }}>
            <Search />
            <input className="input" placeholder="Buscar #, cliente o teléfono" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
      </div>

      {view === 'board' && (
        <div className="status-legend" aria-label="Estados">
          {COLUMNS.map((col) => (
            <button
              key={col}
              style={{ '--col': COL_COLOR[col] } as React.CSSProperties}
              onClick={() => {
                const el = boardRef.current?.querySelector<HTMLElement>(`[data-col="${col}"]`);
                if (el && boardRef.current) boardRef.current.scrollTo({ left: el.offsetLeft - boardRef.current.offsetLeft, behavior: 'smooth' });
              }}
            >
              <span className="dot" /> {orderStatusLabel(col)} <b>{orders.filter((o) => o.status === col).length}</b>
            </button>
          ))}
        </div>
      )}

      {view === 'kitchen' ? (
        <Kitchen orders={orders} now={now} target={target} onOpen={setDetail} onMove={move} />
      ) : view === 'cancelled' ? (
        <div className="kanban" style={{ gridAutoColumns: 'minmax(272px, 360px)' }}>
          <section className="kcol" style={{ '--col': COL_COLOR.cancelled } as React.CSSProperties}>
            <header>
              <span className="dot" /> Cancelados <span className="n">{cancelled.length}</span>
            </header>
            {cancelled.length === 0 && <div className="kempty">No hay pedidos cancelados</div>}
            {cancelled.map((o) => (
              <OrderCard key={o.id} o={o} {...cardProps} fresh={false} onOpen={() => setDetail(o)} onDrag={() => {}} />
            ))}
          </section>
        </div>
      ) : (
        <div className="kanban" ref={boardRef}>
          {COLUMNS.map((col) => {
            const list = column(col);
            return (
              <section
                key={col}
                data-col={col}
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
                {list.map((o, k) => (
                  <OrderCard
                    key={o.id}
                    o={o}
                    {...cardProps}
                    fresh={fresh.has(o.id)}
                    dragging={dragId === o.id}
                    onOpen={() => setDetail(o)}
                    onDrag={setDragId}
                    onUp={col !== 'delivered' && k > 0 ? () => reorder(o, -1) : undefined}
                    onDown={col !== 'delivered' && k < list.length - 1 ? () => reorder(o, 1) : undefined}
                  />
                ))}
              </section>
            );
          })}
        </div>
      )}

      {detail && <OrderDetail order={detail} business={b} now={now} onClose={() => setDetail(null)} onMove={move} onPaid={togglePaid} onDelete={remove} />}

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

/** Reloj grande del tablero (se actualiza cada segundo sin redibujar todo el tablero). */
function LiveClock() {
  const [t, setT] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setT(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const time = new Intl.DateTimeFormat('es-AR', { timeZone: TIMEZONE, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(t);
  const day = new Intl.DateTimeFormat('es-AR', { timeZone: TIMEZONE, weekday: 'long', day: 'numeric', month: 'short' }).format(t);
  return (
    <div className="live-clock" aria-label={`Hora actual ${time}`}>
      <span className="t tabular">{time}</span>
      <span className="d">{day}</span>
    </div>
  );
}

/** Nivel de demora según el tiempo desde que entró el pedido y la demora objetivo. */
function waitLevel(minutes: number, target: number): 'ok' | 'warn' | 'late' {
  return minutes >= target ? 'late' : minutes >= target * 0.7 ? 'warn' : 'ok';
}
const fmtMin = (m: number) => (m < 60 ? `${Math.max(0, Math.floor(m))} min` : `${Math.floor(m / 60)} h ${String(Math.floor(m % 60)).padStart(2, '0')} min`);

/** Lo que hay que preparar, sumado entre todos los pedidos en curso. */
function Kitchen({ orders, now, target, onOpen, onMove }: { orders: Order[]; now: number; target: number; onOpen: (o: Order) => void; onMove: (o: Order, s: OrderStatus) => void }) {
  const [withNew, setWithNew] = useState(true);
  const statuses: OrderStatus[] = withNew ? ['new', 'accepted', 'preparing'] : ['accepted', 'preparing'];
  const list = orders.filter((o) => statuses.includes(o.status)).sort((a, c) => c.priority - a.priority || a.createdAt.localeCompare(c.createdAt));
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
                      <button key={k} className="kref" style={{ '--col': COL_COLOR[r.o.status] } as React.CSSProperties} onClick={() => onOpen(r.o)} title={`Pedido de ${r.o.customerName}`}>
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
          <h3 style={{ margin: '18px 0 8px' }}>Por pedido, en orden</h3>
          <div className="kitchen-queue">
            {list.map((o) => {
              const m = minutesSince(o.createdAt, now);
              return (
                <div key={o.id} className="kq-row" style={{ '--col': COL_COLOR[o.status] } as React.CSSProperties}>
                  <button className="link-btn strong" onClick={() => onOpen(o)}>
                    #{o.number}
                  </button>
                  <span className="status-chip">{orderStatusLabel(o.status, o.fulfillment)}</span>
                  <span className="grow small truncate">{o.items.map((it) => `${it.quantity}× ${it.name}`).join(', ')}</span>
                  <span className={`wait ${waitLevel(m, target)}`}>{fmtMin(m)}</span>
                  {o.status !== 'preparing' ? (
                    <Button size="sm" onClick={() => onMove(o, o.status === 'new' ? 'accepted' : 'preparing')}>
                      {o.status === 'new' ? 'Aceptar' : 'Preparar'}
                    </Button>
                  ) : (
                    <Button size="sm" variant="primary" onClick={() => onMove(o, 'on_the_way')}>
                      {orderStatusLabel('on_the_way', o.fulfillment)}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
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
  target,
  fresh,
  dragging,
  onOpen,
  onMove,
  onPaid,
  onDrag,
  onDelete,
  onUp,
  onDown,
}: {
  o: Order;
  now: number;
  target: number;
  fresh: boolean;
  dragging?: boolean;
  onOpen: () => void;
  onMove: (o: Order, s: OrderStatus) => void;
  onPaid: (o: Order) => void;
  onDrag: (id: string | null) => void;
  onDelete: (o: Order) => void;
  onUp?: () => void;
  onDown?: () => void;
}) {
  const i = ORDER_FLOW.indexOf(o.status);
  const next = i >= 0 && i < ORDER_FLOW.length - 1 ? ORDER_FLOW[i + 1] : null;
  const activeNow = ['new', 'accepted', 'preparing', 'on_the_way'].includes(o.status);
  const waited = minutesSince(o.createdAt, now);
  const level = activeNow ? waitLevel(waited, target) : 'ok';
  const took = (new Date(o.updatedAt).getTime() - new Date(o.createdAt).getTime()) / 60000;
  const itemsCount = o.items.reduce((s, it) => s + it.quantity, 0);

  return (
    <article
      className={`kcard ${fresh ? 'fresh' : ''} ${level === 'late' ? 'late' : ''} ${dragging ? 'dragging' : ''}`}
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
          <span className="row nowrap" style={{ gap: 6 }}>
            <span className="num">#{o.number}</span>
            <span className="status-chip">{orderStatusLabel(o.status, o.fulfillment)}</span>
          </span>
          {fresh ? <span className="badge info">Nuevo</span> : <span className="muted xs tabular" title="Hora en que entró el pedido">{formatTime(o.createdAt)}</span>}
        </div>
        <div className="strong" style={{ marginTop: 2 }}>
          {o.customerName}
        </div>
      </button>
      {activeNow ? (
        <div className={`wait-bar ${level}`} title={`Entró a las ${formatTime(o.createdAt)} · demora objetivo ${target} min`}>
          <span className="wait">
            <Timer size={13} /> {level === 'late' ? 'Demorado · ' : 'Espera '}
            {fmtMin(waited)}
          </span>
          <i style={{ width: `${Math.min(100, (waited / target) * 100)}%` }} />
        </div>
      ) : o.status === 'delivered' ? (
        <div className="xs muted">
          Entregado {formatTime(o.updatedAt)} · tardó {fmtMin(took)}
        </div>
      ) : null}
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
          <>
            <Button size="sm" className="grow" onClick={() => onMove(o, 'new')}>
              <RotateCcw /> Restaurar
            </Button>
            <Button size="sm" iconOnly variant="ghost" onClick={() => onDelete(o)} aria-label={`Eliminar pedido ${o.number}`} title="Eliminar">
              <Trash2 />
            </Button>
          </>
        )}
        {(onUp || onDown) && (
          <span className="reorder">
            <button className="btn sm icon ghost" disabled={!onUp} onClick={onUp} aria-label="Subir" title="Subir (atender antes)">
              <ArrowUp />
            </button>
            <button className="btn sm icon ghost" disabled={!onDown} onClick={onDown} aria-label="Bajar" title="Bajar">
              <ArrowDown />
            </button>
          </span>
        )}
        <a className="btn sm icon wa-icon" href={waLink(o.phone, `Hola ${o.customerName.split(' ')[0]}! Te escribimos por tu pedido #${o.number}.`)} target="_blank" rel="noreferrer" title="WhatsApp del cliente" aria-label="WhatsApp del cliente">
          <MessageCircle />
        </a>
      </div>
    </article>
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
          <div className="row">
            {o.status !== 'cancelled' && o.status !== 'delivered' && (
              <Button size="sm" variant="danger" onClick={async () => (await confirm({ title: `¿Cancelar el pedido #${o.number}?`, text: 'Lo podés restaurar después desde “Cancelados”.', confirmLabel: 'Cancelar pedido', cancelLabel: 'Volver', danger: true })) && onMove(o, 'cancelled')}>
                <Ban /> Cancelar pedido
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
              {[o.zoneName, o.timeSlot, `Entró a las ${formatTime(o.createdAt)}`, ['new', 'accepted', 'preparing', 'on_the_way'].includes(o.status) ? `espera ${fmtMin(minutesSince(o.createdAt, now))}` : ''].filter(Boolean).join(' · ')}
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
              {(o.promotions ?? []).map((x) => (
                <tr key={x.id}>
                  <td />
                  <td style={{ color: '#15803d' }}>{x.name}</td>
                  <td className="num" style={{ color: '#15803d' }}>−{money(x.amount)}</td>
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
        <div className="field">
          <span>Mensajes rápidos por WhatsApp</span>
          <div className="quick-msgs">
            {quick.map((m) => (
              <a key={m.label} className="btn sm wa-soft" href={waLink(o.phone, m.text)} target="_blank" rel="noreferrer" title={m.text}>
                <MessageCircle /> {m.label}
              </a>
            ))}
          </div>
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
