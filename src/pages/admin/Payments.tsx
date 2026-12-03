import { CalendarDays, Check, CircleDollarSign, Clock, ExternalLink, FileText, Receipt, TrendingUp, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { Button, EmptyState, Field, Modal, PageSkeleton, Segmented, Thumb, formatDate, formatDateTime, useAsync, useToast } from '../../components/ui';
import { HelpNote } from '../../components/Help';
import type { Business, PaymentReport } from '../../lib/types';
import { money, todayISO } from '../../lib/domain';
import { RevenueChart } from './Dashboard';

const METHOD: Record<string, string> = { transfer: 'Transferencia', mercadopago: 'Mercado Pago', cash: 'Efectivo', other: 'Otro' };
const METHOD_TONE: Record<string, string> = { transfer: 'info', mercadopago: 'violet', cash: 'ok', other: '' };

export default function Payments() {
  const { data, reload } = useAsync(() => Promise.all([api.listPayments(), api.listBusinesses(), api.listPaymentReports()]), []);
  const [method, setMethod] = useState('all');
  if (!data) return <PageSkeleton rows={5} />;
  const [payments, list, reports] = data;
  const pendingReports = reports.filter((r) => r.status === 'pending');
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
      <section className="card anim-in" style={{ marginBottom: '1.4rem', borderColor: pendingReports.length ? '#fde7b0' : undefined }}>
        <div className="card-head">
          <div className="card-title">
            <div className="icon-tile tone-orange">
              <Clock />
            </div>
            <div>
              <h3 style={{ margin: 0 }}>Pagos para confirmar {pendingReports.length > 0 && <span className="count-bubble">{pendingReports.length}</span>}</h3>
              <div className="muted xs">Transferencias que informaron tus clientes desde cualquier app o banco</div>
            </div>
          </div>
        </div>
        {pendingReports.length === 0 ? (
          <EmptyState icon={<Check />} title="No hay pagos para confirmar" text="Cuando un cliente informe una transferencia, aparece acá." />
        ) : (
          <>
            <HelpNote>Revisá en tu cuenta que la plata haya llegado. Al aprobar, se acredita y se extiende el vencimiento del cliente; al rechazar, le aparece el motivo en su panel.</HelpNote>
            <div className="stack" style={{ gap: 10 }}>
              {pendingReports.map((r) => (
                <ReportReview key={r.id} r={r} business={biz.get(r.businessId)} onDone={reload} />
              ))}
            </div>
          </>
        )}
      </section>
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

function ReportReview({ r, business, onDone }: { r: PaymentReport; business?: Business; onDone: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState<'ok' | 'bad' | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [why, setWhy] = useState('');

  async function review(approve: boolean, note = '') {
    setBusy(approve ? 'ok' : 'bad');
    try {
      await api.reviewPaymentReport(r.id, approve, note);
      toast(approve ? `Pago de ${money(r.amount)} acreditado` : 'Pago rechazado');
      setRejecting(false);
      window.dispatchEvent(new Event('geskko:reports-changed'));
      onDone();
    } catch (e) {
      toast((e as Error).message, 'bad');
      setBusy(null);
    }
  }

  return (
    <div className="review-row">
      <div className="row nowrap grow" style={{ minWidth: 0 }}>
        {business && <Thumb src={business.logoUrl} name={business.name} size={40} />}
        <div style={{ minWidth: 0 }}>
          <div className="strong truncate">
            {business?.name ?? '—'} · {money(r.amount)}
          </div>
          <div className="muted xs">
            {r.app || 'Transferencia'} · {r.months === 1 ? '1 mes' : `${r.months} meses`} · {formatDateTime(r.createdAt)}
            {r.reference ? ` · Op. ${r.reference}` : ''}
          </div>
          {r.note && <div className="xs">“{r.note}”</div>}
        </div>
      </div>
      <div className="row">
        {r.receiptPath ? (
          <Button
            size="sm"
            onClick={async () => {
              try {
                setReceipt(await api.receiptUrl(r.receiptPath));
              } catch (e) {
                toast((e as Error).message, 'bad');
              }
            }}
          >
            <FileText /> Comprobante
          </Button>
        ) : (
          <span className="muted xs">Sin comprobante</span>
        )}
        <Button size="sm" variant="danger" disabled={!!busy} onClick={() => setRejecting(true)}>
          <X /> Rechazar
        </Button>
        <Button size="sm" variant="primary" loading={busy === 'ok'} disabled={!!busy} onClick={() => review(true)}>
          <Check /> Aprobar
        </Button>
      </div>
      {receipt && (
        <Modal title="Comprobante" onClose={() => setReceipt(null)} wide>
          {receipt.startsWith('data:application/pdf') || /\.pdf(\?|$)/i.test(receipt) ? (
            <a className="btn primary" href={receipt} target="_blank" rel="noreferrer">
              <ExternalLink /> Abrir PDF
            </a>
          ) : (
            <img src={receipt} alt="Comprobante de pago" style={{ width: '100%', borderRadius: 12, border: '1px solid var(--border)' }} />
          )}
        </Modal>
      )}
      {rejecting && (
        <Modal
          title="Rechazar pago"
          onClose={() => setRejecting(false)}
          footer={
            <Button variant="danger" block loading={busy === 'bad'} onClick={() => review(false, why.trim())}>
              Rechazar pago
            </Button>
          }
        >
          <Field label="Motivo (lo ve el cliente)">
            <input className="input" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Ej: no llegó la transferencia, el monto no coincide" autoFocus />
          </Field>
        </Modal>
      )}
    </div>
  );
}
