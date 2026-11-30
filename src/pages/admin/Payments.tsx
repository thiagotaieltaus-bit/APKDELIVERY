import { CalendarDays, CircleDollarSign, Receipt, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { EmptyState, PageSkeleton, Segmented, Thumb, formatDate, useAsync } from '../../components/ui';
import { money, todayISO } from '../../lib/domain';
import { RevenueChart } from './Dashboard';

const METHOD: Record<string, string> = { transfer: 'Transferencia', mercadopago: 'Mercado Pago', cash: 'Efectivo', other: 'Otro' };
const METHOD_TONE: Record<string, string> = { transfer: 'info', mercadopago: 'violet', cash: 'ok', other: '' };

export default function Payments() {
  const { data } = useAsync(() => Promise.all([api.listPayments(), api.listBusinesses()]), []);
  const [method, setMethod] = useState('all');
  if (!data) return <PageSkeleton rows={5} />;
  const [payments, list] = data;
  const biz = new Map(list.map((s) => [s.business.id, s.business]));
  const month = todayISO().slice(0, 7);
  const prevDate = new Date();
  prevDate.setDate(1);
  prevDate.setMonth(prevDate.getMonth() - 1);
  const prev = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const sum = (m: string) => payments.filter((p) => p.createdAt.slice(0, 7) === m).reduce((s, p) => s + p.amount, 0);
  const total = payments.reduce((s, p) => s + p.amount, 0);
  const shown = payments.filter((p) => method === 'all' || p.method === method);

  return (
    <>
      <PageHead title="Cobros" sub="Las cuotas que te pagaron tus clientes." />
      <div className="kpis">
        {[
          { icon: <CircleDollarSign />, tone: 'green', label: 'Cobrado este mes', value: money(sum(month)) },
          { icon: <CalendarDays />, tone: 'blue', label: 'Mes anterior', value: money(sum(prev)) },
          { icon: <TrendingUp />, tone: 'violet', label: 'Total histórico', value: money(total) },
          { icon: <Receipt />, tone: 'orange', label: 'Pagos registrados', value: String(payments.length) },
        ].map((k, i) => (
          <div key={k.label} className="kpi anim-in" style={{ '--i': i } as React.CSSProperties}>
            <div className={`icon-tile tone-${k.tone}`}>{k.icon}</div>
            <div>
              <div className="label">{k.label}</div>
              <div className="value">{k.value}</div>
            </div>
          </div>
        ))}
      </div>
      <div style={{ marginBottom: '1.4rem' }}>
        <RevenueChart payments={payments} />
      </div>
      <div className="spread" style={{ marginBottom: '0.8rem' }}>
        <h2 style={{ margin: 0 }}>Detalle</h2>
        <Segmented
          value={method}
          onChange={setMethod}
          options={[{ value: 'all', label: 'Todos' }, ...Object.entries(METHOD).map(([value, label]) => ({ value, label }))]}
        />
      </div>
      {shown.length === 0 ? (
        <div className="card">
          <EmptyState icon={<Receipt />} title="Todavía no hay cobros" text="Registrá pagos desde la ficha de cada cliente." />
        </div>
      ) : (
        <div className="table-wrap anim-in">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Medio</th>
                <th>Período cubierto</th>
                <th>Nota</th>
                <th className="num">Monto</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => {
                const b = biz.get(p.businessId);
                return (
                  <tr key={p.id}>
                    <td className="small">{formatDate(p.createdAt)}</td>
                    <td>
                      {b ? (
                        <Link to={`/admin/comercios/${b.id}`} className="row nowrap" style={{ color: 'inherit' }}>
                          <Thumb src={b.logoUrl} name={b.name} size={30} />
                          <span className="strong">{b.name}</span>
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <span className={`badge ${METHOD_TONE[p.method]}`}>{METHOD[p.method]}</span>
                    </td>
                    <td className="small">
                      {formatDate(p.periodFrom)} → {formatDate(p.periodTo)}
                    </td>
                    <td className="small muted">{p.note}</td>
                    <td className="num strong">{money(p.amount)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
