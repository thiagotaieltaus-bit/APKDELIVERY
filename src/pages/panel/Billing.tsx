import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { PlanBadge, Spinner, StateBadge, formatDate, useAsync } from '../../components/ui';
import { STATE_LABEL, diffDays, money, todayISO, waLink } from '../../lib/domain';
import { usePanel } from './Panel';

const METHOD: Record<string, string> = { transfer: 'Transferencia', mercadopago: 'Mercado Pago', cash: 'Efectivo', other: 'Otro' };

export default function Billing() {
  const { business: b, state } = usePanel();
  const { data } = useAsync(() => Promise.all([api.listPlans(), api.getPlatform(), api.listMyPayments(b.id)]), [b.id]);
  if (!data) return <Spinner />;
  const [plans, platform, payments] = data;
  const plan = plans.find((p) => p.code === b.plan);
  const other = plans.find((p) => p.code !== b.plan);
  const daysLeft = diffDays(b.paidUntil, todayISO());

  return (
    <>
      <PageHead title="Plan y pago" />
      <div className="stack" style={{ maxWidth: 760 }}>
        {(state === 'suspended' || state === 'cancelled') && (
          <div className="alert bad">
            Tu tienda está {STATE_LABEL[state].toLowerCase()} y no recibe pedidos. No se borró nada: vuelve a funcionar apenas se registre el pago.
          </div>
        )}
        <div className="card stack">
          <div className="spread">
            <div>
              <div className="muted small">Tu plan</div>
              <h2 style={{ margin: 0 }}>
                {plan?.name} <PlanBadge plan={b.plan} />
              </h2>
            </div>
            <StateBadge state={state} />
          </div>
          <div className="grid2">
            <div>
              <div className="muted small">Cuota mensual</div>
              <strong>{money(plan?.priceMonthly ?? 0)}</strong>
            </div>
            <div>
              <div className="muted small">Pagado hasta</div>
              <strong>{formatDate(b.paidUntil)}</strong> <span className="muted small">({daysLeft >= 0 ? `faltan ${daysLeft} días` : `venció hace ${-daysLeft} días`})</span>
            </div>
          </div>
        </div>

        <div className="card stack">
          <h3>Cómo pagar</h3>
          <p style={{ margin: 0 }}>
            Transferí {money(plan?.priceMonthly ?? 0)} al alias <strong>{platform.transferAlias || '—'}</strong> y mandá el comprobante por WhatsApp. Se acredita en el día y la fecha de vencimiento se extiende {platform.periodDays} días desde el
            vencimiento anterior, así que pagar antes no te hace perder días.
          </p>
          <div className="row">
            <a className="btn wa" href={waLink(platform.adminWhatsapp, `Hola, soy ${b.name} (${b.slug}). Te envío el comprobante de pago del plan ${plan?.name}.`)} target="_blank" rel="noreferrer">
              Enviar comprobante por WhatsApp
            </a>
            <button className="btn" disabled title="Disponible en la próxima etapa">
              Pagar con Mercado Pago (próximamente)
            </button>
          </div>
        </div>

        {other && b.plan === 'basic' && (
          <div className="card stack">
            <h3>Pasate a {other.name}</h3>
            <ul style={{ margin: 0 }}>
              {other.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <a className="btn primary" style={{ alignSelf: 'flex-start' }} href={waLink(platform.adminWhatsapp, `Hola, soy ${b.name} (${b.slug}) y quiero pasarme al plan ${other.name}.`)} target="_blank" rel="noreferrer">
              Quiero {other.name} · {money(other.priceMonthly)}/mes
            </a>
          </div>
        )}

        <div>
          <h3>Pagos registrados</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Medio</th>
                  <th>Período</th>
                  <th className="num">Monto</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td>{formatDate(p.createdAt)}</td>
                    <td>{METHOD[p.method]}</td>
                    <td className="small">
                      {formatDate(p.periodFrom)} → {formatDate(p.periodTo)}
                    </td>
                    <td className="num">{money(p.amount)}</td>
                  </tr>
                ))}
                {payments.length === 0 && (
                  <tr>
                    <td colSpan={4} className="muted">
                      Todavía no hay pagos registrados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
