import { Ban, Download, FileSpreadsheet, Receipt, TrendingUp, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { Button, PageSkeleton, formatDateTime, useAsync, useToast } from '../../components/ui';
import { PAYMENT_LABEL, addDays, money, orderStatusLabel, todayISO } from '../../lib/domain';
import { buildReport, dayStart, reportSheets } from '../../lib/report';
import { PremiumOnly, usePanel } from './Panel';

export default function Stats() {
  const { premium } = usePanel();
  if (!premium) return <PremiumOnly what="Las ventas, el historial y el Excel contable" />;
  return <StatsView />;
}

type RangeKey = 'today' | 'yesterday' | '7' | '30' | 'month' | 'lastmonth' | 'custom';

const RANGES: { key: RangeKey; label: string }[] = [
  { key: 'today', label: 'Hoy' },
  { key: 'yesterday', label: 'Ayer' },
  { key: '7', label: '7 días' },
  { key: '30', label: '30 días' },
  { key: 'month', label: 'Este mes' },
  { key: 'lastmonth', label: 'Mes pasado' },
  { key: 'custom', label: 'Elegir fechas' },
];

function rangeDays(key: RangeKey, today: string, custom: { from: string; to: string }): [string, string] {
  switch (key) {
    case 'today':
      return [today, today];
    case 'yesterday':
      return [addDays(today, -1), addDays(today, -1)];
    case '7':
      return [addDays(today, -6), today];
    case '30':
      return [addDays(today, -29), today];
    case 'month':
      return [today.slice(0, 8) + '01', today];
    case 'lastmonth': {
      const first = today.slice(0, 8) + '01';
      const last = addDays(first, -1);
      return [last.slice(0, 8) + '01', last];
    }
    default:
      return custom.from <= custom.to ? [custom.from, custom.to] : [custom.to, custom.from];
  }
}

const shortDay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const weekdayShort = (d: string) => ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][new Date(`${d}T12:00:00Z`).getUTCDay()];

function StatsView() {
  const { business: b } = usePanel();
  const toast = useToast();
  const today = todayISO();
  const [key, setKey] = useState<RangeKey>('7');
  const [custom, setCustom] = useState({ from: today.slice(0, 8) + '01', to: today });
  const [exporting, setExporting] = useState(false);
  const [from, to] = rangeDays(key, today, custom);
  const { data, loading } = useAsync(() => api.listOrders(b.id, { from: dayStart(from), to: dayStart(addDays(to, 1)), limit: 20000 }), [b.id, from, to]);
  const r = useMemo(() => (data ? buildReport(data, from, to) : null), [data, from, to]);

  async function exportExcel() {
    if (!r) return;
    setExporting(true);
    try {
      const { buildXlsx, downloadBlob } = await import('../../lib/xlsx');
      const name = `${b.slug}-ventas-${from}${from === to ? '' : `-al-${to}`}.xlsx`;
      downloadBlob(buildXlsx(reportSheets(r, b)), name);
      toast('Excel descargado');
    } catch {
      toast('No se pudo armar el Excel. Probá de nuevo.', 'bad');
    } finally {
      setExporting(false);
    }
  }

  const maxDay = r ? Math.max(1, ...r.days.map((d) => d.total)) : 1;
  const top = r ? [...r.products].sort((a, c) => c.qty - a.qty).slice(0, 10) : [];

  return (
    <>
      <PageHead
        title="Ventas"
        sub="Lo que facturaste, día por día. Descargalo en Excel para tu contador."
        actions={
          <Button variant="primary" onClick={exportExcel} loading={exporting} disabled={!r}>
            <Download /> Descargar Excel
          </Button>
        }
      />
      <div className="range-bar">
        <div className="day-chips range-chips">
          {RANGES.map((x) => (
            <button key={x.key} type="button" className={key === x.key ? 'on' : ''} onClick={() => setKey(x.key)}>
              {x.label}
            </button>
          ))}
        </div>
        {key === 'custom' ? (
          <div className="range-dates">
            <label>
              Desde
              <input className="input" type="date" value={custom.from} max={today} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} />
            </label>
            <label>
              Hasta
              <input className="input" type="date" value={custom.to} max={today} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} />
            </label>
          </div>
        ) : (
          <span className="muted small">{from === to ? `${shortDay(from)}/${from.slice(0, 4)}` : `Del ${shortDay(from)} al ${shortDay(to)}/${to.slice(0, 4)}`}</span>
        )}
      </div>

      {loading || !r ? (
        <PageSkeleton />
      ) : (
        <>
          <div className="kpis">
            <Kpi i={0} tone="green" icon={<TrendingUp />} label="Facturado" value={money(r.total)} hint={`${r.valid.length} pedidos`} />
            <Kpi i={1} tone="blue" icon={<Wallet />} label="Cobrado" value={money(r.paid)} hint={r.total - r.paid > 0 ? `Falta cobrar ${money(r.total - r.paid)}` : 'Todo cobrado'} />
            <Kpi i={2} tone="violet" icon={<Receipt />} label="Ticket promedio" value={money(r.avg)} hint={r.discount ? `Descuentos: ${money(r.discount)}` : undefined} />
            <Kpi i={3} tone="red" icon={<Ban />} label="Cancelados" value={String(r.cancelled.length)} hint={r.best && r.days.length > 1 ? `Mejor día: ${weekdayShort(r.best.day)} ${shortDay(r.best.day)}` : undefined} />
          </div>

          {r.days.length > 1 && (
            <section className="card day-report">
              <h3>Día por día</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Día</th>
                      <th className="num">Pedidos</th>
                      <th className="num">Facturado</th>
                      <th className="num hide-sm">Cobrado</th>
                      <th className="hide-sm" />
                    </tr>
                  </thead>
                  <tbody>
                    {[...r.days].reverse().map((d) => (
                      <tr key={d.day} className={d.orders ? '' : 'zero'}>
                        <td>
                          <span className="wd">{weekdayShort(d.day)}</span> {shortDay(d.day)}
                        </td>
                        <td className="num">{d.orders}{d.cancelled ? <span className="muted small"> (+{d.cancelled} canc.)</span> : null}</td>
                        <td className="num strong">{money(d.total)}</td>
                        <td className="num hide-sm">{money(d.paid)}</td>
                        <td className="hide-sm bar-cell">
                          <span className="day-bar" style={{ width: `${Math.round((d.total / maxDay) * 100)}%` }} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <div className="row" style={{ alignItems: 'flex-start', gap: '1rem' }}>
            <div className="grow" style={{ minWidth: 280 }}>
              <h3>Medios de pago</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Medio</th>
                      <th className="num">Pedidos</th>
                      <th className="num">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.pay.filter((p) => p.orders).map((p) => (
                      <tr key={p.key}>
                        <td>{p.label}</td>
                        <td className="num">{p.orders}</td>
                        <td className="num">{money(p.total)}</td>
                      </tr>
                    ))}
                    {!r.valid.length && (
                      <tr>
                        <td colSpan={3} className="muted">Sin ventas en el período.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <h3>Productos más pedidos</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Producto</th>
                      <th className="num">Unid.</th>
                      <th className="num">Monto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {top.map((p) => (
                      <tr key={p.name}>
                        <td>{p.name}</td>
                        <td className="num">{p.qty}</td>
                        <td className="num">{money(p.amount)}</td>
                      </tr>
                    ))}
                    {!top.length && (
                      <tr>
                        <td colSpan={3} className="muted">Sin pedidos en el período.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="grow" style={{ minWidth: 300, flexBasis: 420 }}>
              <h3>Pedidos del período</h3>
              <div className="table-wrap" style={{ maxHeight: 560, overflowY: 'auto' }}>
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Fecha</th>
                      <th>Cliente</th>
                      <th className="num">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.orders.map((o) => (
                      <tr key={o.id} className={o.status === 'cancelled' ? 'zero' : ''}>
                        <td>{o.number}</td>
                        <td className="small">{formatDateTime(o.createdAt)}</td>
                        <td>
                          {o.customerName}
                          <div className="muted small">
                            {orderStatusLabel(o.status, o.fulfillment)} · {PAYMENT_LABEL[o.paymentMethod]}
                            {o.paid ? ' · cobrado' : ''}
                          </div>
                        </td>
                        <td className="num">{money(o.total)}</td>
                      </tr>
                    ))}
                    {!r.orders.length && (
                      <tr>
                        <td colSpan={4} className="muted">No hay pedidos en estas fechas.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="excel-note">
            <FileSpreadsheet />
            <div>
              <strong>Qué trae el Excel</strong>
              <p className="muted small">
                Resumen del período, ventas por día (facturado, cobrado, descuentos, envíos y cada medio de pago), todos los pedidos con su detalle, cada producto vendido,
                ranking de productos, medios de pago, promociones, horarios y días con más ventas, y tus clientes. Se abre con Excel, Google Sheets o el celular.
              </p>
            </div>
            <Button onClick={exportExcel} loading={exporting}>
              <Download /> Descargar
            </Button>
          </div>
        </>
      )}
    </>
  );
}

function Kpi({ i, tone, icon, label, value, hint }: { i: number; tone: string; icon: React.ReactNode; label: string; value: string; hint?: string }) {
  return (
    <div className="kpi anim-in" style={{ '--i': i } as React.CSSProperties}>
      <div className={`icon-tile tone-${tone}`}>{icon}</div>
      <div>
        <div className="label">{label}</div>
        <div className="value">{value}</div>
        {hint && <div className="muted small">{hint}</div>}
      </div>
    </div>
  );
}
