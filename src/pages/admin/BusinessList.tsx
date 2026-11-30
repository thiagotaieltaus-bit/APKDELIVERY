import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { PlanBadge, Spinner, StateBadge, Thumb, formatDate, useAsync } from '../../components/ui';
import { STATE_LABEL, money } from '../../lib/domain';
import { getTemplate } from '../../lib/templates';
import type { AccessState } from '../../lib/types';

export default function BusinessList() {
  const { data, error } = useAsync(() => api.listBusinesses(), []);
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [state, setState] = useState<'' | AccessState>('');
  const [plan, setPlan] = useState('');
  if (error) return <div className="alert bad">{error}</div>;
  if (!data) return <Spinner />;
  const list = data.filter(
    (s) =>
      (!q || `${s.business.name} ${s.business.slug} ${s.business.ownerEmail}`.toLowerCase().includes(q.toLowerCase())) &&
      (!state || s.state === state) &&
      (!plan || s.business.plan === plan),
  );

  return (
    <>
      <PageHead
        title="Clientes"
        sub={`${data.length} comercios`}
        actions={
          <Link className="btn primary" to="/admin/comercios/nuevo">
            + Nuevo cliente
          </Link>
        }
      />
      <div className="row" style={{ marginBottom: 12 }}>
        <input className="input" style={{ maxWidth: 280 }} placeholder="Buscar por nombre, link o email" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" style={{ width: 'auto' }} value={state} onChange={(e) => setState(e.target.value as AccessState | '')}>
          <option value="">Todos los estados</option>
          {(Object.keys(STATE_LABEL) as AccessState[]).map((k) => (
            <option key={k} value={k}>
              {STATE_LABEL[k]}
            </option>
          ))}
        </select>
        <select className="input" style={{ width: 'auto' }} value={plan} onChange={(e) => setPlan(e.target.value)}>
          <option value="">Todos los planes</option>
          <option value="basic">Básico</option>
          <option value="premium">Premium</option>
        </select>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Comercio</th>
              <th>Plantilla</th>
              <th>Plan</th>
              <th>Estado</th>
              <th>Vence</th>
              <th>Último pago</th>
              <th className="num">Pedidos del mes</th>
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.business.id} className="clickable" onClick={() => nav(`/admin/comercios/${s.business.id}`)}>
                <td>
                  <div className="row" style={{ flexWrap: 'nowrap' }}>
                    <Thumb src={s.business.logoUrl} name={s.business.name} />
                    <div>
                      <strong>{s.business.name}</strong>
                      <div className="muted small">/{s.business.slug}</div>
                    </div>
                  </div>
                </td>
                <td className="small">{getTemplate(s.business.template).name}</td>
                <td>
                  <PlanBadge plan={s.business.plan} />
                </td>
                <td>
                  <StateBadge state={s.state} />
                </td>
                <td className="small">
                  {formatDate(s.business.paidUntil)}
                  <div className="muted">{s.daysLeft >= 0 ? `en ${s.daysLeft} días` : `hace ${-s.daysLeft} días`}</div>
                </td>
                <td className="small">{s.lastPayment ? `${money(s.lastPayment.amount)} · ${formatDate(s.lastPayment.createdAt)}` : '—'}</td>
                <td className="num">{s.ordersThisMonth}</td>
              </tr>
            ))}
            {list.length === 0 && (
              <tr>
                <td colSpan={7} className="empty">
                  No hay clientes con esos filtros.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
