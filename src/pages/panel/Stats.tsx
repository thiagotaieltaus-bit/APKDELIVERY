import { Archive, ArrowLeft, Ban, Download, FileSpreadsheet, Receipt, TrendingUp, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { Button, PageSkeleton, formatDateTime, useAsync, useToast } from '../../components/ui';
import { ORDER_RETENTION_DAYS, PAYMENT_LABEL, addDays, money, orderStatusLabel, todayISO } from '../../lib/domain';
import { buildReport, dayStart, reportSheets } from '../../lib/report';
import { PremiumOnly, usePanel } from './Panel';

export default function Stats() {
  const { premium } = usePanel();
  if (!premium) return <PremiumOnly what="Las ventas, el historial y el Excel contable" />;
  return <StatsView />;
}

type RangeKey = 'today' | 'yesterday' | 'day' | '7' | '30' | 'month' | 'custom';

const RANGES: { key: RangeKey; label: string }[] = [
  { key: 'today', label: 'Hoy' },
  { key: 'yesterday', label: 'Ayer' },
  { key: '7', label: '7 días' },
  { key: '30', label: '30 días' },
  { key: 'month', label: 'Este mes' },
  { key: 'day', label: 'Un día' },
  { key: 'custom', label: 'Elegir fechas' },
];

function rangeDays(key: RangeKey, today: string, custom: { from: string; to: string }, day: string): [string, string] {
  switch (key) {
    case 'day':
      return [day, day];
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
    default:
      return custom.from <= custom.to ? [custom.from, custom.to] : [custom.to, custom.from];
  }
}

const shortDay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const weekdayLong = (d: string) => ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][new Date(`${d}T12:00:00Z`).getUTCDay()];
const weekdayShort = (d: string) => ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][new Date(`${d}T12:00:00Z`).getUTCDay()];

function StatsView() {
  const { business: b, setBusiness } = usePanel();
  const toast = useToast();
  const today = todayISO();
  // Solo hay pedidos de los últimos 30 días (ver migración de retención).
  const minDay = addDays(today, -(ORDER_RETENTION_DAYS - 1));
  const clamp = (d: string) => (d < minDay ? minDay : d > today ? today : d);
  const [key, setKey] = useState<RangeKey>('7');
  const [back, setBack] = useState<RangeKey | null>(null);
  const [custom, setCustom] = useState({ from: clamp(today.slice(0, 8) + '01'), to: today });
  const [day, setDay] = useState(today);
  const [exporting, setExporting] = useState(false);
  const [rf, rt] = rangeDays(key, today, custom, day);
  const [from, to] = [clamp(rf), clamp(rt)];
  const lastExport = b.settings.lastExport;
  const exportAge = lastExport ? Math.round((Date.parse(today) - Date.parse(lastExport)) / 86400000) : null;
  const openDay = (d: string) => {
    setBack(key);
    setDay(d);
    setKey('day');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const { data, loading } = useAsync(() => api.listOrders(b.id, { from: dayStart(from), to: dayStart(addDays(to, 1)), limit: 20000 }), [b.id, from, to]);
  const r = useMemo(() => (data ? buildReport(data, from, to) : null), [data, from, to]);

  /** Descarga el Excel del período elegido, o de otro (ej. el respaldo de los 30 días). */
  async function exportExcel(range?: [string, string]) {
    if (!r && !range) return;
    setExporting(true);
    try {
      const [f, t] = range ?? [from, to];
      const rep = range ? buildReport(await api.listOrders(b.id, { from: dayStart(f), to: dayStart(addDays(t, 1)), limit: 20000 }), f, t) : r!;
      const { buildXlsx, downloadBlob } = await import('../../lib/xlsx');
      const name = `${b.slug}-ventas-${f}${f === t ? '' : `-al-${t}`}.xlsx`;
      downloadBlob(buildXlsx(reportSheets(rep, b)), name);
      toast('Excel descargado');
      // Se recuerda la fecha del último respaldo para avisar cuando haga falta otro.
      if (b.settings.lastExport !== today) api.updateBusiness(b.id, { settings: { ...b.settings, lastExport: today } }).then(setBusiness, () => {});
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
        sub="Lo que facturaste, día por día. Tocá un día para ver su detalle."
        actions={
          <Button variant="primary" onClick={() => exportExcel()} loading={exporting} disabled={!r}>
            <Download /> Descargar Excel
          </Button>
        }
      />
      <div className="range-bar">
        <div className="day-chips range-chips">
          {RANGES.map((x) => (
            <button
              key={x.key}
              type="button"
              className={key === x.key ? 'on' : ''}
              onClick={() => {
                setBack(null);
                setKey(x.key);
              }}
            >
              {x.label}
            </button>
          ))}
        </div>
        {key === 'day' ? (
          <div className="range-dates">
            {back && (
              <button type="button" className="btn sm" onClick={() => (setKey(back), setBack(null))}>
                <ArrowLeft /> Volver
              </button>
            )}
            <label>
              Día
              <input className="input" type="date" value={day} min={minDay} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} />
            </label>
            <span className="muted small">{weekdayLong(day)}</span>
          </div>
        ) : key === 'custom' ? (
          <div className="range-dates">
            <label>
              Desde
              <input className="input" type="date" value={custom.from} min={minDay} max={today} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} />
            </label>
            <label>
              Hasta
              <input className="input" type="date" value={custom.to} min={minDay} max={today} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} />
            </label>
          </div>
        ) : (
          <span className="muted small">{from === to ? `${shortDay(from)}/${from.slice(0, 4)}` : `Del ${shortDay(from)} al ${shortDay(to)}/${to.slice(0, 4)}`}</span>
        )}
      </div>

      <div className={`retention ${exportAge === null || exportAge >= 25 ? 'warn' : ''}`}>
        <Archive />
        <div className="grow">
          <strong>Guardamos tus pedidos de los últimos {ORDER_RETENTION_DAYS} días.</strong> Cada día se borra el más viejo. Para tener tu historial completo, descargá el Excel al menos una vez por mes y guardalo: el respaldo queda a tu cargo.
          <div className="small" style={{ marginTop: 3 }}>
            {exportAge === null ? 'Todavía no descargaste ningún respaldo.' : exportAge === 0 ? 'Último respaldo: hoy.' : `Último respaldo: hace ${exportAge} ${exportAge === 1 ? 'día' : 'días'}.`}
          </div>
        </div>
        <Button size="sm" onClick={() => exportExcel([minDay, today])} loading={exporting}>
          <Download /> Descargar respaldo de 30 días
        </Button>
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
                      <tr key={d.day} className={`clickable ${d.orders ? '' : 'zero'}`} onClick={() => openDay(d.day)} title="Ver el detalle de este día">
                        <td>
                          <button type="button" className="link-btn day-link" onClick={() => openDay(d.day)}>
                            <span className="wd">{weekdayShort(d.day)}</span> {shortDay(d.day)}
                          </button>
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
            <Button onClick={() => exportExcel()} loading={exporting}>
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
