import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { PlanBadge, Spinner, StateBadge, formatDate, useAsync } from '../../components/ui';
import { money, waLink } from '../../lib/domain';
import type { BusinessSummary } from '../../lib/types';

export default function Dashboard() {
  const { data, error } = useAsync(() => Promise.all([api.listBusinesses(), api.listPlans(), api.listPayments()]), []);
  const nav = useNavigate();
  if (error) return <div className="alert bad">{error}</div>;
  if (!data) return <Spinner />;
  const [list, plans, payments] = data;
  const price = (code: string) => plans.find((p) => p.code === code)?.priceMonthly ?? 0;

  const live = list.filter((s) => s.state !== 'cancelled');
  const paying = live.filter((s) => s.state === 'active' || s.state === 'grace');
  const mrr = paying.reduce((sum, s) => sum + price(s.business.plan), 0);
  const month = new Date().toISOString().slice(0, 7);
  const collected = payments.filter((p) => p.createdAt.slice(0, 7) === month).reduce((s, p) => s + p.amount, 0);
  const soon = live.filter((s) => (s.state === 'active' || s.state === 'courtesy') && s.daysLeft <= 7).sort((a, b) => a.daysLeft - b.daysLeft);
  const grace = live.filter((s) => s.state === 'grace');
  const suspended = live.filter((s) => s.state === 'suspended');
  const orders = live.reduce((s, x) => s + x.ordersThisMonth, 0);

  return (
    <>
      <PageHead
        title="Resumen"
        sub="Estado de todos tus clientes y cobros"
        actions={
          <Link className="btn primary" to="/admin/comercios/nuevo">
            + Nuevo cliente
          </Link>
        }
      />
      <div className="kpis">
        <Kpi label="Clientes activos" value={String(live.filter((s) => s.state !== 'suspended').length)} sub={`${list.length} en total`} />
        <Kpi label="Ingreso mensual estimado" value={money(mrr)} sub={`${paying.length} pagando`} />
        <Kpi label="Cobrado este mes" value={money(collected)} />
        <Kpi label="Premium / Básico" value={`${live.filter((s) => s.business.plan === 'premium').length} / ${live.filter((s) => s.business.plan === 'basic').length}`} />
        <Kpi label="Pedidos del mes" value={String(orders)} sub="todas las tiendas" />
      </div>

      <div className="grid2" style={{ alignItems: 'start' }}>
        <AlertList title="Vencen en 7 días o menos" items={soon} empty="Nadie vence pronto." onOpen={(id) => nav(`/admin/comercios/${id}`)} />
        <AlertList title="En período de gracia" items={grace} empty="Nadie en gracia." onOpen={(id) => nav(`/admin/comercios/${id}`)} />
        <AlertList title="Suspendidos por falta de pago" items={suspended} empty="Ningún suspendido." onOpen={(id) => nav(`/admin/comercios/${id}`)} />
      </div>
    </>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="kpi">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {sub && <div className="muted small">{sub}</div>}
    </div>
  );
}

function AlertList({ title, items, empty, onOpen }: { title: string; items: BusinessSummary[]; empty: string; onOpen: (id: string) => void }) {
  return (
    <div className="card" style={{ padding: 0 }}>
      <div style={{ padding: '0.8rem 1rem', fontWeight: 700, borderBottom: '1px solid var(--border)' }}>
        {title} <span className="badge">{items.length}</span>
      </div>
      {items.length === 0 && <div className="muted small" style={{ padding: '0.8rem 1rem' }}>{empty}</div>}
      {items.map((s) => (
        <div key={s.business.id} className="spread" style={{ padding: '0.6rem 1rem', borderBottom: '1px solid var(--border)' }}>
          <button className="btn ghost" style={{ padding: 0, minHeight: 0, textAlign: 'left' }} onClick={() => onOpen(s.business.id)}>
            <span>
              <strong>{s.business.name}</strong> <PlanBadge plan={s.business.plan} />
              <div className="muted small">
                Vence {formatDate(s.business.paidUntil)} · <StateBadge state={s.state} />
              </div>
            </span>
          </button>
          {s.business.whatsapp && (
            <a
              className="btn sm wa"
              target="_blank"
              rel="noreferrer"
              href={waLink(
                s.business.whatsapp,
                s.daysLeft >= 0
                  ? `Hola! Te recuerdo que el plan de ${s.business.name} vence el ${formatDate(s.business.paidUntil)}. Cualquier duda escribime.`
                  : `Hola! El plan de ${s.business.name} venció el ${formatDate(s.business.paidUntil)}. Para que la tienda siga activa, podés pagar desde tu panel o por transferencia.`,
              )}
            >
              Avisar
            </a>
          )}
        </div>
      ))}
    </div>
  );
}
