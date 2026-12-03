import { CalendarClock, Check, Copy, CreditCard, Crown, MessageCircle, Receipt, ShieldCheck, Wallet } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../api';
import { Help } from '../../components/Help';
import { PageHead } from '../../components/Layout';
import { Button, EmptyState, PageSkeleton, Ring, StateBadge, formatDate, formatDateLong, useAsync, useToast } from '../../components/ui';
import { diffDays, money, todayISO, waLink } from '../../lib/domain';
import { usePanel } from './Panel';

const METHOD: Record<string, string> = { transfer: 'Transferencia', mercadopago: 'Mercado Pago', cash: 'Efectivo', other: 'Otro' };

export default function Billing() {
  const { business: b, state } = usePanel();
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const { data } = useAsync(() => Promise.all([api.listPlans(), api.getPlatform(), api.listMyPayments(b.id)]), [b.id]);
  if (!data) return <PageSkeleton rows={2} />;
  const [plans, platform, payments] = data;
  const plan = plans.find((p) => p.code === b.plan);
  const daysLeft = diffDays(b.paidUntil, todayISO());
  const blocked = state === 'suspended' || state === 'cancelled';
  const ringColor = daysLeft < 0 ? 'var(--red)' : daysLeft <= 5 ? 'var(--orange)' : 'url(#ringGrad)';

  return (
    <>
      <PageHead title="Plan y pago" sub="Tu membresía, cómo pagar y tus comprobantes." />
      <div className="stack-lg" style={{ maxWidth: 980 }}>
        {blocked && (
          <div className="alert bad">
            <ShieldCheck />
            <span>
              <strong>Tu tienda está pausada y no recibe pedidos.</strong> No se borró nada: vuelve a funcionar sola apenas se registre el pago.
            </span>
          </div>
        )}

        <div className="card gradient-border anim-in" style={{ padding: '1.4rem' }}>
          <div className="row" style={{ gap: '1.5rem', alignItems: 'center' }}>
            <div style={{ position: 'relative' }}>
              <svg width="0" height="0" style={{ position: 'absolute' }}>
                <defs>
                  <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#7c3aed" />
                    <stop offset="1" stopColor="#2563eb" />
                  </linearGradient>
                </defs>
              </svg>
              <Ring value={daysLeft <= 0 ? 0.02 : daysLeft / platform.periodDays} size={112} stroke={10} color={ringColor}>
                <div>
                  <div style={{ fontSize: '1.7rem', fontWeight: 800 }} className="tabular">
                    {Math.abs(daysLeft)}
                  </div>
                  <div className="muted xs">{daysLeft >= 0 ? (daysLeft === 1 ? 'día restante' : 'días restantes') : 'días vencido'}</div>
                </div>
              </Ring>
            </div>
            <div className="grow stack" style={{ gap: 6, minWidth: 220 }}>
              <div className="row">
                <span className="eyebrow">Tu plan</span>
                <StateBadge state={state} />
              </div>
              <h2 style={{ margin: 0, fontSize: '1.5rem' }} className="row">
                {b.plan === 'premium' && <Crown size={22} color="#7c3aed" />} {plan?.name}
                <span className="muted" style={{ fontSize: '1rem', fontWeight: 500 }}>
                  · {money(plan?.priceMonthly ?? 0)} por mes
                </span>
              </h2>
              <div className="row muted">
                <CalendarClock size={17} />
                {daysLeft >= 0 ? 'Pagado hasta el' : 'Venció el'} <strong style={{ color: 'var(--text)' }}>{formatDateLong(b.paidUntil)}</strong>
              </div>
              {state === 'grace' && <div className="small" style={{ color: 'var(--warn)' }}>Tenés {Math.max(0, b.graceDays + daysLeft)} días de gracia antes de que se pause la tienda.</div>}
            </div>
          </div>
        </div>

        <div className="grid2" style={{ alignItems: 'start' }}>
          <div className="card anim-in" style={{ '--i': 1 } as React.CSSProperties}>
            <div className="card-head">
              <div className="card-title">
                <div className="icon-tile tone-green">
                  <Wallet />
                </div>
                <h3 className="row">Cómo pagar <Help>Pagá antes del vencimiento: los días se suman al plan actual, no perdés ninguno.</Help></h3>
              </div>
            </div>
            <ol className="stack" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
              {[
                <>
                  Transferí <strong>{money(plan?.priceMonthly ?? 0)}</strong> a este alias:
                  <div className="alias-row">
                    <code>{platform.transferAlias || '—'}</code>
                    <Button
                      size="sm"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(platform.transferAlias);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1600);
                        } catch {
                          toast('No se pudo copiar', 'bad');
                        }
                      }}
                    >
                      {copied ? <Check /> : <Copy />} {copied ? 'Copiado' : 'Copiar'}
                    </Button>
                  </div>
                </>,
                <>Mandá el comprobante por WhatsApp.</>,
                <>
                  Se acredita en el día y tu vencimiento se extiende <strong>{platform.periodDays} días</strong> desde el anterior: pagar antes no te hace perder días.
                </>,
              ].map((c, i) => (
                <li key={i} className="row nowrap" style={{ alignItems: 'flex-start' }}>
                  <span className="step-n">{i + 1}</span>
                  <div className="grow small" style={{ paddingTop: 3 }}>
                    {c}
                  </div>
                </li>
              ))}
            </ol>
            <div className="stack" style={{ marginTop: 16, gap: 8 }}>
              <a className="btn wa block" href={waLink(platform.adminWhatsapp, `Hola, soy ${b.name} (${b.slug}). Te envío el comprobante del plan ${plan?.name}.`)} target="_blank" rel="noreferrer">
                <MessageCircle className="i-pop" /> Enviar comprobante
              </a>
              <button className="btn block" disabled title="Disponible próximamente">
                <CreditCard /> Pagar con Mercado Pago · próximamente
              </button>
            </div>
          </div>

          <div className="card anim-in" style={{ '--i': 2 } as React.CSSProperties}>
            <div className="card-head">
              <div className="card-title">
                <div className="icon-tile tone-violet">
                  <Receipt />
                </div>
                <h3>Pagos registrados</h3>
              </div>
            </div>
            {payments.length === 0 ? (
              <EmptyState icon={<Receipt />} title="Todavía no hay pagos" text="Cuando registremos tu primer pago va a aparecer acá." />
            ) : (
              <div className="timeline">
                {payments.map((p) => (
                  <div key={p.id} className="tl-item">
                    <span className="tl-dot" />
                    <div className="spread nowrap">
                      <div>
                        <div className="strong">{money(p.amount)}</div>
                        <div className="muted xs">
                          {METHOD[p.method]} · {formatDate(p.createdAt)}
                        </div>
                      </div>
                      <span className="chip xs">
                        {formatDate(p.periodFrom)} → {formatDate(p.periodTo)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <div className="section-title">
            <h2>Planes</h2>
          </div>
          <div className="grid2">
            {plans.map((p, i) => {
              const current = p.code === b.plan;
              return (
                <div key={p.code} className={`plan-card anim-in ${p.code === 'premium' ? 'featured' : ''}`} style={{ '--i': i } as React.CSSProperties}>
                  <div className="spread">
                    <h3 className="row" style={{ margin: 0 }}>
                      {p.code === 'premium' && <Crown size={18} color="#7c3aed" />} {p.name}
                    </h3>
                    {current && <span className="badge ok">Tu plan</span>}
                  </div>
                  <div className="price">
                    {money(p.priceMonthly)}
                    <span>/mes</span>
                  </div>
                  <p className="muted small" style={{ margin: 0 }}>
                    {p.description}
                  </p>
                  <ul>
                    {p.features.map((f) => (
                      <li key={f}>
                        <Check size={16} /> {f}
                      </li>
                    ))}
                  </ul>
                  {!current && (
                    <a className={`btn ${p.code === 'premium' ? 'primary' : ''} block`} href={waLink(platform.adminWhatsapp, `Hola, soy ${b.name} (${b.slug}) y quiero pasarme al plan ${p.name}.`)} target="_blank" rel="noreferrer">
                      {p.code === 'premium' ? 'Pasarme a Premium' : `Cambiar a ${p.name}`}
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
