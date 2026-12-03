import { AlertTriangle, ArrowRight, Bell, CalendarClock, CheckCircle2, CircleDollarSign, Crown, PauseCircle, ShoppingBag, TrendingUp, Users } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api';
import { Help } from '../../components/Help';
import { ClientsArt, NewClientArt, PaymentsArt, TemplatesArt } from '../../components/Illustrations';
import { PlanBadge, StateBadge, formatDate, greeting, useAsync, useAuth } from '../../components/ui';
import { money, todayISO, waLink } from '../../lib/domain';
import { TEMPLATES } from '../../lib/templates';
import type { BusinessSummary } from '../../lib/types';

export default function Dashboard() {
  const { session } = useAuth();
  const { data, error } = useAsync(() => Promise.all([api.listBusinesses(), api.listPlans(), api.listPayments(), api.listPaymentReports()]), []);
  const nav = useNavigate();
  if (error) return <div className="alert bad">{error}</div>;
  if (!data) return <DashSkeleton />;
  const [list, plans, payments, reports] = data;
  const toConfirm = reports.filter((r) => r.status === 'pending');
  const price = (code: string) => plans.find((p) => p.code === code)?.priceMonthly ?? 0;

  const live = list.filter((s) => s.state !== 'cancelled');
  const paying = live.filter((s) => s.state === 'active' || s.state === 'grace');
  const mrr = paying.reduce((sum, s) => sum + price(s.business.plan), 0);
  const month = todayISO().slice(0, 7);
  const collected = payments.filter((p) => p.createdAt.slice(0, 7) === month).reduce((s, p) => s + p.amount, 0);
  const soon = live.filter((s) => (s.state === 'active' || s.state === 'courtesy') && s.daysLeft <= 7).sort((a, b) => a.daysLeft - b.daysLeft);
  const grace = live.filter((s) => s.state === 'grace');
  const suspended = live.filter((s) => s.state === 'suspended');
  const orders = live.reduce((s, x) => s + x.ordersThisMonth, 0);
  const premium = live.filter((s) => s.business.plan === 'premium').length;
  const upcoming = [...live].filter((s) => s.state !== 'suspended').sort((a, b) => a.business.paidUntil.localeCompare(b.business.paidUntil)).slice(0, 6);
  const name = (session?.email.split('@')[0] ?? '').replace(/^admin$/i, '');
  const rawDate = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  const dateLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);

  const todos = [
    toConfirm.length > 0 && { n: toConfirm.length, color: 'var(--green)', title: `${toConfirm.length} ${toConfirm.length === 1 ? 'pago informado' : 'pagos informados'} para confirmar`, sub: 'Transferencias desde otras apps', to: '/admin/pagos' },
    soon.length > 0 && { n: soon.length, color: 'var(--orange)', title: `${soon.length} ${soon.length === 1 ? 'cliente vence' : 'clientes vencen'} esta semana`, sub: 'Mandales un recordatorio', to: '/admin/comercios?estado=pronto' },
    grace.length > 0 && { n: grace.length, color: 'var(--red)', title: `${grace.length} en período de gracia`, sub: 'Se pausan si no pagan', to: '/admin/comercios?estado=grace' },
    suspended.length > 0 && { n: suspended.length, color: '#64748b', title: `${suspended.length} ${suspended.length === 1 ? 'tienda pausada' : 'tiendas pausadas'}`, sub: 'Por falta de pago', to: '/admin/comercios?estado=suspended' },
  ].filter(Boolean) as { n: number; color: string; title: string; sub: string; to: string }[];

  return (
    <div className="stack-lg">
      <div className="spread anim-in" style={{ alignItems: 'flex-end' }}>
        <div>
          <div className="muted small strong">
            {dateLabel}
          </div>
          <h1 style={{ fontSize: '2rem', margin: '0.2rem 0' }}>
            {greeting()}
            {name ? `, ${name[0].toUpperCase()}${name.slice(1)}` : ''} 👋
          </h1>
          <div className="muted">Arriba, lo que te toca hoy. Abajo, cómo viene el negocio.</div>
        </div>
        <Link to="/admin/comercios" className="health card hover">
          <div className="icon-tile tone-violet">
            <Users />
          </div>
          <div>
            <div className="strong small">Cartera de clientes</div>
            <div className="xs">
              <span style={{ color: 'var(--ok)' }}>{live.length - grace.length - suspended.length} al día</span> · <span style={{ color: 'var(--bad)' }}>{grace.length + suspended.length} en riesgo</span>
            </div>
          </div>
          <ArrowRight size={16} className="muted" />
        </Link>
      </div>

      <section className="today anim-in" style={{ '--i': 1 } as React.CSSProperties}>
        <div className="card-title" style={{ marginBottom: '0.9rem' }}>
          <div className="icon-tile" style={{ background: 'var(--blue)', color: '#fff' }}>
            <Bell />
          </div>
          <div>
            <h2 className="row" style={{ margin: 0 }}>Para vos hoy <Help>Se arma solo con tus clientes: quién vence esta semana, quién está en gracia (venció pero la tienda sigue andando) y qué tiendas se pausaron por falta de pago.</Help></h2>
            <div className="muted small">Lo que necesita tu atención. Tocá un renglón para ir a resolverlo.</div>
          </div>
        </div>
        {todos.length === 0 ? (
          <div className="alert ok" style={{ animation: 'none' }}>
            <CheckCircle2 /> No tenés nada pendiente: todos tus clientes están al día.
          </div>
        ) : (
          <div className="todo-grid">
            {todos.map((t) => (
              <button key={t.title} className="todo" onClick={() => nav(t.to)}>
                <span className="n" style={{ '--n': t.color } as React.CSSProperties}>
                  {t.n}
                </span>
                <span className="grow" style={{ minWidth: 0 }}>
                  <div className="strong small">{t.title}</div>
                  <div className="muted xs">{t.sub}</div>
                </span>
                <span className="go">
                  Ir <ArrowRight />
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="card gradient-border anim-in" style={{ '--i': 2, padding: '1.2rem 1.3rem' } as React.CSSProperties}>
        <div className="row" style={{ alignItems: 'flex-start', gap: '1.2rem' }}>
          <div className="date-block">
            <span>{new Date().toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '')}</span>
            <b>{new Date().getDate()}</b>
            <span>{new Date().toLocaleDateString('es-AR', { month: 'short' }).replace('.', '')}</span>
          </div>
          <div className="grow" style={{ minWidth: 240 }}>
            <div className="eyebrow">Próximos vencimientos</div>
            <h2 className="row" style={{ margin: '0.2rem 0 0.7rem' }}>Quién paga primero <Help>Tus clientes ordenados por fecha de vencimiento. Tocá uno para ir a su ficha y registrar el pago.</Help></h2>
            <div className="row" style={{ gap: '0.45rem' }}>
              {upcoming.map((s, i) => (
                <Link key={s.business.id} to={`/admin/comercios/${s.business.id}`} className="due-chip">
                  <b>{i + 1}</b>
                  <span className="truncate">{s.business.name}</span>
                  <span className={`when ${s.daysLeft < 0 ? 'bad' : s.daysLeft <= 3 ? 'warn' : ''}`}>{s.daysLeft < 0 ? `venció hace ${-s.daysLeft} d` : s.daysLeft === 0 ? 'hoy' : `en ${s.daysLeft} d`}</span>
                </Link>
              ))}
              {upcoming.length === 0 && <span className="muted small">Todavía no tenés clientes.</span>}
            </div>
          </div>
          <div className="stack" style={{ gap: 8, alignItems: 'flex-end', minWidth: 190 }}>
            <div className="small muted">
              <b style={{ fontSize: '1.4rem', color: 'var(--text)' }}>{live.length}</b> clientes · {premium} Premium
            </div>
            <Link className="btn primary sm" to="/admin/comercios">
              <Users className="i-pop" /> Ver todos los clientes
            </Link>
            <Link className="btn sm" to="/admin/pagos">
              <CircleDollarSign className="i-pop" /> Ver cobros
            </Link>
          </div>
        </div>
      </section>

      <div className="kpis" style={{ margin: 0 }}>
        <Kpi i={3} icon={<TrendingUp />} tone="blue" label="Ingreso mensual estimado" value={money(mrr)} hint={`${paying.length} clientes pagando`} />
        <Kpi i={4} icon={<CircleDollarSign />} tone="green" label="Cobrado este mes" value={money(collected)} hint={mrr ? `${Math.round((collected / mrr) * 100)}% de lo estimado` : undefined} />
        <Kpi i={5} icon={<Crown />} tone="violet" label="Premium / Básico" value={`${premium} / ${live.length - premium}`} hint={live.length ? `${Math.round((premium / live.length) * 100)}% en Premium` : undefined} />
        <Kpi i={6} icon={<ShoppingBag />} tone="orange" label="Pedidos del mes" value={String(orders)} hint="sumando todas las tiendas" />
      </div>

      <div className="grid2" style={{ alignItems: 'stretch' }}>
        <RevenueChart payments={payments} />
        <StateBreakdown list={live} />
      </div>

      <div>
        <div className="section-title">
          <h2>Accesos rápidos</h2>
        </div>
        <div className="modules">
          <Module
            i={0}
            n={1}
            color="#7c3aed"
            bg="linear-gradient(135deg,#f5f0ff,#ede9fe)"
            art={<ClientsArt />}
            title="Clientes"
            text="Todas las tiendas, su plan, su estado y su vencimiento. Desde acá entrás a la ficha de cada una."
            chips={[`${live.length} activos`, `${grace.length + suspended.length} en riesgo`]}
            to="/admin/comercios"
          />
          <Module
            i={1}
            n={2}
            color="#2563eb"
            bg="linear-gradient(135deg,#eff6ff,#e0e7ff)"
            art={<PaymentsArt />}
            title="Cobros"
            text="Las cuotas que te pagaron, mes a mes. Registrá transferencias y regalá días."
            chips={[money(collected) + ' este mes']}
            to="/admin/pagos"
          />
          <Module
            i={2}
            n={3}
            color="#0d9488"
            bg="linear-gradient(135deg,#ecfdf9,#d1fae5)"
            art={<TemplatesArt />}
            title="Plantillas"
            text="Los puntos de partida por rubro. Todas comparten diseño y funciones."
            chips={[`${TEMPLATES.length} plantillas`]}
            to="/admin/plantillas"
          />
          <Module
            i={3}
            n={4}
            color="#ea580c"
            bg="linear-gradient(135deg,#fff7ed,#ffedd5)"
            art={<NewClientArt />}
            title="Nuevo cliente"
            text="Creá una tienda desde una plantilla o copiando otro cliente. Queda andando en minutos."
            chips={['Menos de 2 horas']}
            to="/admin/comercios/nuevo"
            cta="Crear"
          />
        </div>
      </div>

      {(grace.length > 0 || suspended.length > 0) && (
        <div>
          <div className="section-title">
            <h2 className="row">
              <AlertTriangle size={20} color="var(--orange)" /> Clientes en riesgo
            </h2>
          </div>
          <div className="table-wrap anim-in">
            <table>
              <tbody>
                {[...grace, ...suspended].map((s) => (
                  <RiskRow key={s.business.id} s={s} onOpen={() => nav(`/admin/comercios/${s.business.id}`)} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function DashSkeleton() {
  return (
    <div className="stack-lg">
      <div className="skeleton" style={{ height: 70, width: 380 }} />
      <div className="skeleton" style={{ height: 150, borderRadius: 18 }} />
      <div className="skeleton" style={{ height: 130, borderRadius: 18 }} />
      <div className="kpis">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton" style={{ height: 90, borderRadius: 18 }} />
        ))}
      </div>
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

export function RevenueChart({ payments }: { payments: { amount: number; createdAt: string }[] }) {
  const months: { key: string; label: string; total: number }[] = [];
  const d = new Date();
  for (let k = 5; k >= 0; k--) {
    const m = new Date(d.getFullYear(), d.getMonth() - k, 1);
    const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
    months.push({ key, label: m.toLocaleDateString('es-AR', { month: 'short' }).replace('.', ''), total: 0 });
  }
  payments.forEach((p) => {
    const m = months.find((x) => x.key === p.createdAt.slice(0, 7));
    if (m) m.total += p.amount;
  });
  const max = Math.max(1, ...months.map((m) => m.total));
  return (
    <div className="card anim-in" style={{ '--i': 7 } as React.CSSProperties}>
      <div className="card-head">
        <div>
          <h3>Cobrado por mes</h3>
          <div className="muted xs">Cuotas registradas en los últimos 6 meses</div>
        </div>
        <Link to="/admin/pagos" className="link-btn small">
          Ver detalle <ArrowRight />
        </Link>
      </div>
      <div className="bars" role="img" aria-label={months.map((m) => `${m.label}: ${money(m.total)}`).join(', ')}>
        {months.map((m, i) => {
          const h = Math.max(2, (m.total / max) * 100);
          return (
            <div key={m.key} className="bar-col" style={{ '--h': `${h}%` } as React.CSSProperties}>
              <span className="tip">{money(m.total)}</span>
              <div className={`bar ${i === months.length - 1 ? 'current' : ''}`} style={{ height: `${h}%`, '--i': i } as React.CSSProperties} />
            </div>
          );
        })}
      </div>
      <div className="bar-labels">
        {months.map((m) => (
          <span key={m.key}>{m.label}</span>
        ))}
      </div>
    </div>
  );
}

function StateBreakdown({ list }: { list: BusinessSummary[] }) {
  const total = Math.max(1, list.length);
  const rows = [
    { label: 'Al día', n: list.filter((s) => s.state === 'active').length, color: 'var(--green)', icon: <CheckCircle2 size={16} /> },
    { label: 'Cortesía', n: list.filter((s) => s.state === 'courtesy').length, color: 'var(--violet)', icon: <Crown size={16} /> },
    { label: 'En gracia', n: list.filter((s) => s.state === 'grace').length, color: 'var(--orange)', icon: <CalendarClock size={16} /> },
    { label: 'Pausadas', n: list.filter((s) => s.state === 'suspended').length, color: 'var(--red)', icon: <PauseCircle size={16} /> },
  ];
  return (
    <div className="card anim-in" style={{ '--i': 8 } as React.CSSProperties}>
      <div className="card-head">
        <div>
          <h3>Estado de las membresías</h3>
          <div className="muted xs">{list.length} clientes activos en total</div>
        </div>
      </div>
      <div className="stack" style={{ gap: '0.9rem' }}>
        {rows.map((r) => (
          <div key={r.label}>
            <div className="spread small" style={{ marginBottom: 6 }}>
              <span className="row nowrap" style={{ gap: 6, color: r.color }}>
                {r.icon}
                <span style={{ color: 'var(--text)', fontWeight: 600 }}>{r.label}</span>
              </span>
              <span className="tabular strong">
                {r.n} <span className="muted" style={{ fontWeight: 400 }}>· {Math.round((r.n / total) * 100)}%</span>
              </span>
            </div>
            <div className="progress">
              <span style={{ width: `${(r.n / total) * 100}%`, background: r.color }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Module({ n, color, bg, art, title, text, chips, to, cta = 'Entrar', i }: { n: number; color: string; bg: string; art: React.ReactNode; title: string; text: string; chips: string[]; to: string; cta?: string; i: number }) {
  return (
    <Link to={to} className="module-card anim-in" style={{ '--mod': color, '--art-bg': bg, '--i': i } as React.CSSProperties}>
      <div className="art">{art}</div>
      <div className="body">
        <span className="tag">
          <b>{n}</b> Módulo {n}
        </span>
        <h3>{title}</h3>
        <p className="muted small" style={{ margin: 0 }}>
          {text}
        </p>
        <div className="row" style={{ gap: 6 }}>
          {chips.map((c) => (
            <span key={c} className="chip">
              {c}
            </span>
          ))}
        </div>
        <div className="foot">
          <span className="muted xs">{title}</span>
          <span className="go">
            {cta} <ArrowRight />
          </span>
        </div>
      </div>
    </Link>
  );
}

function RiskRow({ s, onOpen }: { s: BusinessSummary; onOpen: () => void }) {
  const msg =
    s.state === 'grace'
      ? `Hola! El plan de ${s.business.name} venció el ${formatDate(s.business.paidUntil)}. Para que la tienda siga activa, podés pagar desde tu panel o por transferencia.`
      : `Hola! La tienda de ${s.business.name} está pausada por falta de pago. Apenas registremos el pago vuelve a funcionar, no se perdió nada.`;
  return (
    <tr className={`clickable ${s.state === 'suspended' ? 'row-alert' : 'row-warn'}`} onClick={onOpen}>
      <td>
        <strong>{s.business.name}</strong> <PlanBadge plan={s.business.plan} />
        <div className="muted xs">Venció el {formatDate(s.business.paidUntil)}</div>
      </td>
      <td>
        <StateBadge state={s.state} />
      </td>
      <td className="num" onClick={(e) => e.stopPropagation()}>
        {s.business.whatsapp && (
          <a className="btn wa sm" target="_blank" rel="noreferrer" href={waLink(s.business.whatsapp, msg)}>
            Avisar por WhatsApp
          </a>
        )}
      </td>
    </tr>
  );
}
