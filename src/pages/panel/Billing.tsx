import { CalendarClock, Check, CheckCircle2, Clock, Copy, CreditCard, Crown, FileUp, Landmark, Receipt, Send, ShieldCheck, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import { compressImage } from '../../api/supabase';
import { Help, HelpNote } from '../../components/Help';
import { PageHead } from '../../components/Layout';
import { Button, EmptyState, Field, Modal, PageSkeleton, Ring, StateBadge, formatDate, formatDateLong, useAsync, useToast } from '../../components/ui';
import { WhatsAppIcon } from '../../components/WhatsApp';
import { diffDays, money, prepayPrice, todayISO, waLink } from '../../lib/domain';
import type { PaymentReport, Plan, PlatformSettings } from '../../lib/types';
import { usePanel } from './Panel';

const METHOD: Record<string, string> = { transfer: 'Transferencia', mercadopago: 'Mercado Pago', cash: 'Efectivo', other: 'Otro' };
/** Apps y bancos desde donde se puede transferir a un alias en Argentina. */
export const PAY_APPS = ['Mercado Pago', 'Ualá', 'Naranja X', 'MODO', 'Brubank', 'Cuenta DNI', 'Personal Pay', 'Lemon', 'Prex', 'Homebanking de mi banco', 'Otra'];

function readBefore(id: string): string | null {
  try {
    return sessionStorage.getItem(`pp_paid_before_${id}`);
  } catch {
    return null;
  }
}

export default function Billing() {
  const { business: b, setBusiness, state } = usePanel();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [months, setMonths] = useState(1);
  const [copied, setCopied] = useState(false);
  const [paying, setPaying] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const { data, setData } = useAsync(() => Promise.all([api.listPlans(), api.getPlatform(), api.listMyPayments(b.id), api.listPaymentReports(b.id)]), [b.id, b.paidUntil]);
  const ret = params.get('pago');
  // Vencimiento antes de ir a pagar (se guarda al salir hacia Mercado Pago).
  const startUntil = useRef<string>(readBefore(b.id) ?? b.paidUntil);
  const [credited, setCredited] = useState(() => ret === 'ok' && startUntil.current !== b.paidUntil);

  // Al volver de Mercado Pago: esperar a que llegue el aviso y se acredite.
  useEffect(() => {
    if (ret !== 'ok' || credited) return;
    let tries = 0;
    const t = setInterval(async () => {
      tries++;
      try {
        const fresh = await api.getBusiness(b.id);
        if (fresh.paidUntil !== startUntil.current) {
          setBusiness(fresh);
          setCredited(true);
          clearInterval(t);
        }
      } catch {
        /* reintenta */
      }
      if (tries >= 30) clearInterval(t);
    }, 3000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ret, b.id, setBusiness]);

  if (!data) return <PageSkeleton rows={2} />;
  const [plans, platform, payments, reports] = data;
  const plan = plans.find((p) => p.code === b.plan);
  const price = plan?.priceMonthly ?? 0;
  const quote = prepayPrice(price, months, platform.prepayDiscounts);
  const total = quote.total;
  const daysLeft = diffDays(b.paidUntil, todayISO());
  const blocked = state === 'suspended' || state === 'cancelled';
  const ringColor = daysLeft < 0 ? 'var(--red)' : daysLeft <= 5 ? 'var(--orange)' : 'url(#ringGrad)';
  const pending = reports.filter((r) => r.status === 'pending');

  async function payMP() {
    setPaying(true);
    try {
      const { url } = await api.createCheckout(b.id, months);
      try {
        sessionStorage.setItem(`pp_paid_before_${b.id}`, b.paidUntil);
      } catch {
        /* sin almacenamiento */
      }
      window.location.href = url;
    } catch (e) {
      toast((e as Error).message, 'bad');
      setPaying(false);
    }
  }

  return (
    <>
      <PageHead title="Plan y pago" sub="Tu membresía, cómo pagar y tus comprobantes." />
      <div className="stack-lg" style={{ maxWidth: 1000 }}>
        {ret && (
          <ReturnBanner
            kind={ret}
            credited={credited}
            paidUntil={b.paidUntil}
            onClose={() => {
              params.delete('pago');
              setParams(params, { replace: true });
            }}
          />
        )}
        {blocked && (
          <div className="alert bad">
            <ShieldCheck />
            <span>
              <strong>Tu tienda está pausada y no recibe pedidos.</strong> No se borró nada: vuelve a funcionar sola apenas se acredite el pago.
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
                  · {money(price)} por mes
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

        {pending.length > 0 && (
          <div className="alert">
            <Clock />
            <span>
              Informaste {pending.length === 1 ? 'un pago' : `${pending.length} pagos`} por <strong>{money(pending.reduce((s, r) => s + r.amount, 0))}</strong>. Lo estamos revisando: cuando se confirme, tu vencimiento se extiende solo.
            </span>
          </div>
        )}

        <section className="card anim-in" style={{ '--i': 1 } as React.CSSProperties}>
          <div className="spread" style={{ marginBottom: '1rem' }}>
            <h2 className="row" style={{ margin: 0 }}>
              Pagar mi plan <Help>Podés pagar varios meses juntos. Los días se suman a tu vencimiento actual: pagar antes no te hace perder ninguno.</Help>
            </h2>
          </div>
          <div className="term-grid" role="radiogroup" aria-label="¿Cuántos meses querés pagar?">
            {[1, 3, 6, 12].map((m) => {
              const q = prepayPrice(price, m, platform.prepayDiscounts);
              const best = m === 12 && q.percent > 0;
              return (
                <button key={m} type="button" role="radio" aria-checked={months === m} className={`term${months === m ? ' on' : ''}`} onClick={() => setMonths(m)}>
                  {q.percent > 0 && <span className={`term-off${best ? ' best' : ''}`}>{best ? `Mejor precio · -${q.percent} %` : `-${q.percent} %`}</span>}
                  <span className="term-n">{m === 1 ? '1 mes' : `${m} meses`}</span>
                  <strong className="tabular">{money(Math.floor(q.total / m))}</strong>
                  <span className="muted xs">por mes</span>
                  <span className="term-total tabular">{m === 1 ? 'Pago mensual' : `${money(q.total)} en un pago`}</span>
                </button>
              );
            })}
          </div>
          <div className="pay-total">
            <span className="muted">Total a pagar</span>
            <strong className="tabular">{money(total)}</strong>
            <span className="muted small">
              {months === 1 ? '1 mes' : `${months} meses`} del plan {plan?.name} · cubre {platform.periodDays * months} días
              {quote.percent > 0 && (
                <>
                  {' '}
                  · <span className="save">ahorrás {money(quote.full - quote.total)}</span>
                </>
              )}
            </span>
          </div>

          <div className="pay-options">
            {platform.mpEnabled && (
              <div className="pay-option featured">
                <div className="row nowrap">
                  <span className="icon-tile tone-blue">
                    <CreditCard />
                  </span>
                  <div>
                    <strong>Mercado Pago</strong>
                    <span className="badge ok" style={{ marginLeft: 6 }}>
                      Se acredita al instante
                    </span>
                    <div className="muted small">Tarjeta de crédito o débito de cualquier banco, dinero en Mercado Pago o efectivo en Rapipago / Pago Fácil. No hace falta tener cuenta.</div>
                  </div>
                </div>
                <Button variant="primary" size="lg" block loading={paying} onClick={payMP}>
                  Pagar {money(total)} con Mercado Pago
                </Button>
              </div>
            )}
            <div className="pay-option">
              <div className="row nowrap">
                <span className="icon-tile tone-green">
                  <Landmark />
                </span>
                <div>
                  <strong>Transferencia desde cualquier app o banco</strong>
                  <div className="muted small">Se acredita cuando confirmamos tu comprobante (en el día).</div>
                </div>
              </div>
              <div className="app-chips">
                {PAY_APPS.filter((a) => a !== 'Otra').map((a) => (
                  <span key={a} className="chip">
                    {a === 'Homebanking de mi banco' ? 'Tu banco' : a}
                  </span>
                ))}
              </div>
              <div className="alias-row">
                <span>
                  <span className="muted xs">Alias</span>
                  <br />
                  <code>{platform.transferAlias || '—'}</code>
                </span>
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
              <Button variant="dark" block onClick={() => setReportOpen(true)}>
                <Send className="i-slide" /> Ya transferí: informar pago
              </Button>
              {platform.adminWhatsapp && (
                <a className="link-btn small" style={{ justifyContent: 'center' }} href={waLink(platform.adminWhatsapp, `Hola, soy ${b.name} (${b.slug}). Tengo una consulta sobre el pago del plan ${plan?.name}.`)} target="_blank" rel="noreferrer">
                  <WhatsAppIcon size={15} /> ¿Dudas? Escribinos por WhatsApp
                </a>
              )}
            </div>
          </div>
        </section>

        <div className="grid2" style={{ alignItems: 'start' }}>
          <div className="card">
            <div className="card-head">
              <div className="card-title">
                <div className="icon-tile tone-violet">
                  <Receipt />
                </div>
                <h3>Pagos acreditados</h3>
              </div>
            </div>
            {payments.length === 0 ? (
              <EmptyState icon={<Receipt />} title="Todavía no hay pagos" text="Cuando se acredite tu primer pago va a aparecer acá." />
            ) : (
              <div className="timeline">
                {payments.map((p) => (
                  <div key={p.id} className="tl-item" style={{ '--tl': 'var(--green)' } as React.CSSProperties}>
                    <span className="tl-dot" />
                    <div className="spread nowrap">
                      <div>
                        <div className="strong">{money(p.amount)}</div>
                        <div className="muted xs">
                          {METHOD[p.method]} · {formatDate(p.createdAt)}
                        </div>
                      </div>
                      <span className="chip xs">hasta {formatDate(p.periodTo)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="card">
            <div className="card-head">
              <div className="card-title">
                <div className="icon-tile tone-orange">
                  <FileUp />
                </div>
                <h3>Pagos informados</h3>
              </div>
            </div>
            {reports.length === 0 ? (
              <EmptyState icon={<FileUp />} title="No informaste pagos" text="Si pagás por transferencia, informalo acá con el comprobante." />
            ) : (
              <div className="stack" style={{ gap: 8 }}>
                {reports.map((r) => (
                  <ReportRow key={r.id} r={r} />
                ))}
              </div>
            )}
          </div>
        </div>

        <PlansCompare plans={plans} current={b.plan} platform={platform} businessName={b.name} slug={b.slug} />
      </div>
      {reportOpen && (
        <ReportModal
          businessId={b.id}
          defaultAmount={total}
          months={months}
          onClose={() => setReportOpen(false)}
          onDone={(r) => {
            setReportOpen(false);
            setData([plans, platform, payments, [r, ...reports]]);
            toast('Pago informado. Te avisamos cuando se acredite.');
          }}
        />
      )}
    </>
  );
}

function ReturnBanner({ kind, credited, paidUntil, onClose }: { kind: string; credited: boolean; paidUntil: string; onClose: () => void }) {
  if (kind === 'ok')
    return credited ? (
      <div className="alert ok">
        <CheckCircle2 />
        <span className="grow">
          <strong>¡Pago acreditado!</strong> Tu plan ahora vence el {formatDateLong(paidUntil)}.
        </span>
        <button className="link-btn small" onClick={onClose}>
          Cerrar
        </button>
      </div>
    ) : (
      <div className="alert">
        <span className="btn-spin" style={{ width: 16, height: 16, borderRadius: '50%', border: '2px solid currentColor', borderRightColor: 'transparent', animation: 'spin .7s linear infinite' }} />
        <span className="grow">
          <strong>Recibimos tu pago.</strong> Mercado Pago nos está avisando; en unos segundos se actualiza tu vencimiento.
        </span>
      </div>
    );
  if (kind === 'pendiente')
    return (
      <div className="alert warn">
        <Clock />
        <span className="grow">
          <strong>Tu pago quedó pendiente.</strong> Si elegiste efectivo, se acredita solo cuando lo pagues en Rapipago o Pago Fácil.
        </span>
        <button className="link-btn small" onClick={onClose}>
          Cerrar
        </button>
      </div>
    );
  return (
    <div className="alert bad">
      <XCircle />
      <span className="grow">
        <strong>El pago no se completó.</strong> No se te cobró nada. Podés intentar de nuevo o pagar por transferencia.
      </span>
      <button className="link-btn small" onClick={onClose}>
        Cerrar
      </button>
    </div>
  );
}

export function ReportStatusBadge({ r }: { r: PaymentReport }) {
  if (r.status === 'approved') return <span className="badge ok">Acreditado</span>;
  if (r.status === 'rejected') return <span className="badge bad">Rechazado</span>;
  return (
    <span className="badge warn">
      <Clock /> En revisión
    </span>
  );
}

function ReportRow({ r }: { r: PaymentReport }) {
  return (
    <div className="report-row">
      <div className="grow">
        <div className="strong">
          {money(r.amount)} <span className="muted small">· {r.months === 1 ? '1 mes' : `${r.months} meses`}</span>
        </div>
        <div className="muted xs">
          {r.app || 'Transferencia'} · {formatDate(r.createdAt)}
          {r.reference ? ` · Op. ${r.reference}` : ''}
        </div>
        {r.status === 'rejected' && r.reviewNote && <div className="xs" style={{ color: 'var(--bad)' }}>Motivo: {r.reviewNote}</div>}
      </div>
      <ReportStatusBadge r={r} />
    </div>
  );
}

function ReportModal({ businessId, defaultAmount, months, onClose, onDone }: { businessId: string; defaultAmount: number; months: number; onClose: () => void; onDone: (r: PaymentReport) => void }) {
  const toast = useToast();
  const [amount, setAmount] = useState(String(defaultAmount));
  const [app, setApp] = useState('');
  const [otherApp, setOtherApp] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const fromApp = app === 'Otra' ? otherApp.trim() : app;

  async function submit() {
    if (!fromApp) return toast('Elegí desde qué app o banco transferiste', 'bad');
    if (!(Number(amount) > 0)) return toast('Escribí el monto que transferiste', 'bad');
    if (file && file.size > 8 * 1024 * 1024) return toast('El comprobante es muy pesado (máximo 8 MB)', 'bad');
    setBusy(true);
    try {
      let receipt: Blob | null = null;
      if (file) receipt = file.type === 'application/pdf' ? file : await compressImage(file, 1600, 0.82);
      if (receipt && receipt.size > 3 * 1024 * 1024) throw new Error('El comprobante supera 3 MB. Probá con una captura de pantalla.');
      onDone(await api.reportPayment(businessId, { amount: Number(amount), months, app: fromApp, reference: reference.trim(), note: note.trim(), receipt }));
    } catch (e) {
      toast((e as Error).message, 'bad');
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Informar pago"
      icon={<div className="icon-tile sm tone-green"><Send /></div>}
      onClose={onClose}
      footer={
        <Button variant="primary" size="lg" block loading={busy} onClick={submit}>
          Enviar para revisar
        </Button>
      }
    >
      <div className="stack">
        <HelpNote>Contanos desde dónde transferiste y, si podés, adjuntá la captura del comprobante. Así lo confirmamos más rápido.</HelpNote>
        <div className="field">
          <span>¿Desde qué app o banco?</span>
          <div className="app-chips">
            {PAY_APPS.map((a) => (
              <button key={a} type="button" className={`chip-btn ${app === a ? 'on' : ''}`} onClick={() => setApp(a)}>
                {a}
              </button>
            ))}
          </div>
          {app === 'Otra' && <input className="input" placeholder="¿Cuál?" value={otherApp} onChange={(e) => setOtherApp(e.target.value)} autoFocus />}
        </div>
        <div className="grid2">
          <Field label="Monto transferido">
            <input className="input" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} />
          </Field>
          <Field label="N° de operación (opcional)">
            <input className="input" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Figura en el comprobante" />
          </Field>
        </div>
        <div className="field">
          <span>Comprobante (opcional)</span>
          <label className={`drop ${file ? 'has' : ''}`}>
            <FileUp />
            <span>{file ? file.name : 'Tocá para adjuntar una foto, captura o PDF'}</span>
            <input type="file" accept="image/*,application/pdf" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
        </div>
        <Field label="Comentario (opcional)">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="muted small">
          Corresponde a {months === 1 ? '1 mes' : `${months} meses`} del plan. Si querés cambiarlo, cerrá y elegí otra cantidad de meses.
        </div>
      </div>
    </Modal>
  );
}

function PlansCompare({ plans, current, platform, businessName, slug }: { plans: Plan[]; current: string; platform: PlatformSettings; businessName: string; slug: string }) {
  return (
    <div>
      <div className="section-title">
        <h2>Planes</h2>
      </div>
      <div className="grid2">
        {plans.map((p, i) => {
          const isCurrent = p.code === current;
          return (
            <div key={p.code} className={`plan-card anim-in ${p.code === 'premium' ? 'featured' : ''}`} style={{ '--i': i } as React.CSSProperties}>
              <div className="spread">
                <h3 className="row" style={{ margin: 0 }}>
                  {p.code === 'premium' && <Crown size={18} color="#7c3aed" />} {p.name}
                </h3>
                {isCurrent && <span className="badge ok">Tu plan</span>}
              </div>
              <div className="price">
                {money(p.priceMonthly)}
                <span>/mes</span>
              </div>
              <ul>
                {p.features.map((f) => (
                  <li key={f}>
                    <Check size={16} /> {f}
                  </li>
                ))}
              </ul>
              {!isCurrent && platform.adminWhatsapp && (
                <a className={`btn ${p.code === 'premium' ? 'primary' : ''} block`} href={waLink(platform.adminWhatsapp, `Hola, soy ${businessName} (${slug}) y quiero pasarme al plan ${p.name}.`)} target="_blank" rel="noreferrer">
                  {p.code === 'premium' ? 'Pasarme a Premium' : `Cambiar a ${p.name}`}
                </a>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
