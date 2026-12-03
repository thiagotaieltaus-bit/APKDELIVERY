import { ChevronRight, Plus, Search, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { EmptyState, PageSkeleton, PlanBadge, StateBadge, Thumb, formatDate, useAsync } from '../../components/ui';
import { money } from '../../lib/domain';
import { getTemplate } from '../../lib/templates';
import type { BusinessSummary } from '../../lib/types';

type Filter = 'todos' | 'pronto' | 'active' | 'courtesy' | 'grace' | 'suspended' | 'cancelled';
const FILTERS: { key: Filter; label: string; test: (s: BusinessSummary) => boolean }[] = [
  { key: 'todos', label: 'Todos', test: (s) => s.state !== 'cancelled' },
  { key: 'pronto', label: 'Vencen pronto', test: (s) => (s.state === 'active' || s.state === 'courtesy') && s.daysLeft <= 7 },
  { key: 'active', label: 'Al día', test: (s) => s.state === 'active' },
  { key: 'courtesy', label: 'Período gratis', test: (s) => s.state === 'courtesy' },
  { key: 'grace', label: 'En gracia', test: (s) => s.state === 'grace' },
  { key: 'suspended', label: 'Pausados', test: (s) => s.state === 'suspended' },
  { key: 'cancelled', label: 'Bajas', test: (s) => s.state === 'cancelled' },
];

export default function BusinessList() {
  const { data, error } = useAsync(() => api.listBusinesses(), []);
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [plan, setPlan] = useState('');
  const filter = (params.get('estado') as Filter) ?? 'todos';
  const f = FILTERS.find((x) => x.key === filter) ?? FILTERS[0];
  if (error) return <div className="alert bad">{error}</div>;
  if (!data) return <PageSkeleton rows={6} />;
  const list = data.filter(
    (s) => f.test(s) && (!plan || s.business.plan === plan) && (!q || `${s.business.name} ${s.business.slug} ${s.business.ownerEmail}`.toLowerCase().includes(q.toLowerCase())),
  );

  return (
    <>
      <PageHead
        title="Clientes"
        sub={`${data.filter((s) => s.state !== 'cancelled').length} comercios activos en la plataforma`}
        actions={
          <Link className="btn primary" to="/admin/comercios/nuevo">
            <Plus className="i-spin" /> Nuevo cliente
          </Link>
        }
      />
      <div className="filter-chips anim-in">
        {FILTERS.map((x) => {
          const n = data.filter(x.test).length;
          return (
            <button key={x.key} className={filter === x.key ? 'on' : ''} onClick={() => setParams(x.key === 'todos' ? {} : { estado: x.key })}>
              {x.label} <b>{n}</b>
            </button>
          );
        })}
      </div>
      <div className="row anim-in" style={{ margin: '0.9rem 0' }}>
        <div className="input-icon" style={{ width: 'min(100%, 320px)' }}>
          <Search />
          <input className="input" placeholder="Buscar por nombre, link o email" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input" style={{ width: 'auto' }} value={plan} onChange={(e) => setPlan(e.target.value)}>
          <option value="">Todos los planes</option>
          <option value="basic">Básico</option>
          <option value="premium">Premium</option>
        </select>
      </div>
      {list.length === 0 ? (
        <div className="card">
          <EmptyState icon={<Users />} title="No hay clientes con esos filtros" text="Probá con otro estado o borrá la búsqueda." />
        </div>
      ) : (
        <div className="table-wrap anim-in" style={{ '--i': 1 } as React.CSSProperties}>
          <table>
            <thead>
              <tr>
                <th>Comercio</th>
                <th>Plan</th>
                <th>Estado</th>
                <th>Vencimiento</th>
                <th>Último pago</th>
                <th className="num">Pedidos del mes</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr
                  key={s.business.id}
                  className={`clickable ${s.state === 'suspended' ? 'row-alert' : s.state === 'grace' ? 'row-warn' : ''}`}
                  onClick={() => nav(`/admin/comercios/${s.business.id}`)}
                >
                  <td>
                    <div className="row nowrap">
                      <Thumb src={s.business.logoUrl} name={s.business.name} size={40} />
                      <div style={{ minWidth: 0 }}>
                        <div className="strong truncate">{s.business.name}</div>
                        <div className="muted xs">
                          /{s.business.slug} · {getTemplate(s.business.template).name}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <PlanBadge plan={s.business.plan} />
                  </td>
                  <td>
                    <StateBadge state={s.state} />
                  </td>
                  <td className="small">
                    <div>{formatDate(s.business.paidUntil)}</div>
                    <div className={`xs ${s.daysLeft < 0 ? '' : 'muted'}`} style={s.daysLeft < 0 ? { color: 'var(--bad)' } : s.daysLeft <= 7 ? { color: 'var(--warn)' } : undefined}>
                      {s.daysLeft >= 0 ? (s.daysLeft === 0 ? 'vence hoy' : `en ${s.daysLeft} días`) : `hace ${-s.daysLeft} días`}
                    </div>
                  </td>
                  <td className="small">{s.lastPayment ? <><div>{money(s.lastPayment.amount)}</div><div className="muted xs">{formatDate(s.lastPayment.createdAt)}</div></> : <span className="muted">—</span>}</td>
                  <td className="num">{s.ordersThisMonth}</td>
                  <td style={{ width: 30 }}>
                    <ChevronRight size={16} className="muted" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
