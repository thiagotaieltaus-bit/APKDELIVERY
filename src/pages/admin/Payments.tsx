import { Link } from 'react-router-dom';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { Spinner, formatDate, useAsync } from '../../components/ui';
import { money } from '../../lib/domain';

const METHOD: Record<string, string> = { transfer: 'Transferencia', mercadopago: 'Mercado Pago', cash: 'Efectivo', other: 'Otro' };

export default function Payments() {
  const { data } = useAsync(() => Promise.all([api.listPayments(), api.listBusinesses()]), []);
  if (!data) return <Spinner />;
  const [payments, list] = data;
  const names = new Map(list.map((s) => [s.business.id, s.business.name]));
  const byMonth = new Map<string, number>();
  payments.forEach((p) => byMonth.set(p.createdAt.slice(0, 7), (byMonth.get(p.createdAt.slice(0, 7)) ?? 0) + p.amount));
  const months = [...byMonth.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6);

  return (
    <>
      <PageHead title="Cobros" sub="Cuotas cobradas a tus clientes" />
      <div className="kpis">
        {months.map(([m, v]) => (
          <div key={m} className="kpi">
            <div className="label">{new Date(m + '-15').toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}</div>
            <div className="value">{money(v)}</div>
          </div>
        ))}
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Cliente</th>
              <th>Medio</th>
              <th>Cubre</th>
              <th>Nota</th>
              <th className="num">Monto</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id}>
                <td>{formatDate(p.createdAt)}</td>
                <td>
                  <Link to={`/admin/comercios/${p.businessId}`}>{names.get(p.businessId) ?? '—'}</Link>
                </td>
                <td>{METHOD[p.method]}</td>
                <td className="small">
                  {formatDate(p.periodFrom)} → {formatDate(p.periodTo)}
                </td>
                <td className="small muted">{p.note}</td>
                <td className="num">{money(p.amount)}</td>
              </tr>
            ))}
            {payments.length === 0 && (
              <tr>
                <td colSpan={6} className="empty">
                  Todavía no hay cobros.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
