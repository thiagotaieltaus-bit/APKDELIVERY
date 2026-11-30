import { Ban, Receipt, ShoppingBag, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { PageSkeleton, Segmented, formatDateTime, useAsync } from '../../components/ui';
import { PAYMENT_LABEL, money, orderStatusLabel, todayISO, TIMEZONE } from '../../lib/domain';
import { PremiumOnly, usePanel } from './Panel';

const localDay = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(new Date(iso));

export default function Stats() {
  const { premium } = usePanel();
  if (!premium) return <PremiumOnly what="El historial y las estadísticas" />;
  return <StatsView />;
}

function StatsView() {
  const { business: b } = usePanel();
  const [range, setRange] = useState(30);
  const from = useMemo(() => new Date(Date.now() - range * 86400000).toISOString(), [range]);
  const { data, loading } = useAsync(() => api.listOrders(b.id, { from, limit: 5000 }), [b.id, from]);

  if (loading || !data) return <PageSkeleton />;
  const valid = data.filter((o) => o.status !== 'cancelled');
  const today = todayISO();
  const todays = valid.filter((o) => localDay(o.createdAt) === today);
  const total = valid.reduce((s, o) => s + o.total, 0);
  const top = new Map<string, { qty: number; amount: number }>();
  valid.forEach((o) =>
    o.items.forEach((it) => {
      const t = top.get(it.name) ?? { qty: 0, amount: 0 };
      t.qty += it.quantity;
      t.amount += it.lineTotal;
      top.set(it.name, t);
    }),
  );
  const topList = [...top.entries()].sort((a, c) => c[1].qty - a[1].qty).slice(0, 10);

  return (
    <>
      <PageHead
        title="Ventas"
        actions={
          <Segmented
            value={String(range)}
            onChange={(v) => setRange(Number(v))}
            options={[
              { value: '7', label: '7 días' },
              { value: '30', label: '30 días' },
              { value: '90', label: '90 días' },
            ]}
          />
        }
      />
      <div className="kpis">
        <div className="kpi anim-in" style={{ '--i': 0 } as React.CSSProperties}>
          <div className="icon-tile tone-blue"><ShoppingBag /></div>
          <div>
          <div className="label">Ventas de hoy</div>
          <div className="value">{money(todays.reduce((s, o) => s + o.total, 0))}</div>
          <div className="muted small">{todays.length} pedidos</div>
          </div>
        </div>
        <div className="kpi anim-in" style={{ '--i': 1 } as React.CSSProperties}>
          <div className="icon-tile tone-green"><TrendingUp /></div>
          <div>
          <div className="label">Ventas del período</div>
          <div className="value">{money(total)}</div>
          <div className="muted small">{valid.length} pedidos</div>
          </div>
        </div>
        <div className="kpi anim-in" style={{ '--i': 2 } as React.CSSProperties}>
          <div className="icon-tile tone-violet"><Receipt /></div>
          <div>
          <div className="label">Ticket promedio</div>
          <div className="value">{money(valid.length ? Math.round(total / valid.length) : 0)}</div>
          </div>
        </div>
        <div className="kpi anim-in" style={{ '--i': 3 } as React.CSSProperties}>
          <div className="icon-tile tone-red"><Ban /></div>
          <div>
          <div className="label">Cancelados</div>
          <div className="value">{data.length - valid.length}</div>
          </div>
        </div>
      </div>
      <div className="row" style={{ alignItems: 'flex-start', gap: '1rem' }}>
        <div className="grow" style={{ minWidth: 280 }}>
          <h3>Productos más pedidos</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th className="num">Unidades</th>
                  <th className="num">Monto</th>
                </tr>
              </thead>
              <tbody>
                {topList.map(([name, t]) => (
                  <tr key={name}>
                    <td>{name}</td>
                    <td className="num">{t.qty}</td>
                    <td className="num">{money(t.amount)}</td>
                  </tr>
                ))}
                {topList.length === 0 && (
                  <tr>
                    <td colSpan={3} className="muted">
                      Sin pedidos en el período.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        <div className="grow" style={{ minWidth: 320, flexBasis: 420 }}>
          <h3>Historial</h3>
          <div className="table-wrap" style={{ maxHeight: 520, overflowY: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Fecha</th>
                  <th>Cliente</th>
                  <th>Estado</th>
                  <th className="num">Total</th>
                </tr>
              </thead>
              <tbody>
                {data.map((o) => (
                  <tr key={o.id}>
                    <td>{o.number}</td>
                    <td className="small">{formatDateTime(o.createdAt)}</td>
                    <td>
                      {o.customerName}
                      <div className="muted small">{PAYMENT_LABEL[o.paymentMethod]}{o.paid ? ' · pagado' : ''}</div>
                    </td>
                    <td className="small">{orderStatusLabel(o.status, o.fulfillment)}</td>
                    <td className="num">{money(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
