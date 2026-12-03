import {
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crown,
  FileUp,
  Receipt,
  Send,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../api";
import { compressImage } from "../../api/supabase";
import { Help, HelpNote } from "../../components/Help";
import { PageHead } from "../../components/Layout";
import {
  Button,
  EmptyState,
  Field,
  Modal,
  PageSkeleton,
  formatDate,
  formatDateLong,
  useAsync,
  useToast,
} from "../../components/ui";
import { WhatsAppIcon } from "../../components/WhatsApp";
import {
  diffDays,
  money,
  prepayPrice,
  todayISO,
  waLink,
} from "../../lib/domain";
import type {
  MembershipPayment as Payment,
  PaymentReport,
  Plan,
  PlatformSettings,
} from "../../lib/types";
import { usePanel } from "./Panel";

const METHOD: Record<string, string> = {
  transfer: "Transferencia",
  mercadopago: "Mercado Pago",
  cash: "Efectivo",
  other: "Otro",
};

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
  const [plansOpen, setPlansOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const { data, setData } = useAsync(
    () =>
      Promise.all([
        api.listPlans(),
        api.getPlatform(),
        api.listMyPayments(b.id),
        api.listPaymentReports(b.id),
      ]),
    [b.id, b.paidUntil],
  );
  const ret = params.get("pago");
  // Vencimiento antes de ir a pagar (se guarda al salir hacia Mercado Pago).
  const startUntil = useRef<string>(readBefore(b.id) ?? b.paidUntil);
  const [credited, setCredited] = useState(
    () => ret === "ok" && startUntil.current !== b.paidUntil,
  );

  // Al volver de Mercado Pago: esperar a que llegue el aviso y se acredite.
  useEffect(() => {
    if (ret !== "ok" || credited) return;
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
  const blocked = state === "suspended" || state === "cancelled";
  const pending = reports.filter((r) => r.status === "pending");
  // Un solo historial: pagos acreditados + comprobantes en revisión o rechazados (los aprobados ya figuran como pago).
  const history = [
    ...payments.map((p) => ({ kind: "payment" as const, at: p.createdAt, p })),
    ...reports
      .filter((r) => r.status !== "approved")
      .map((r) => ({ kind: "report" as const, at: r.createdAt, r })),
  ].sort((x, y) => (x.at < y.at ? 1 : -1));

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
      toast((e as Error).message, "bad");
      setPaying(false);
    }
  }

  const lastPending = pending[0];
  const inTrial =
    b.plan === "basic" && !!b.premiumUntil && b.premiumUntil >= todayISO();
  // Estado de la membresía, en una sola frase (como en las páginas de suscripción conocidas).
  const status = blocked
    ? {
        tone: "bad",
        title: "Tu tienda está pausada",
        text: "No recibe pedidos hasta que se acredite el pago. No se borró nada.",
      }
    : state === "grace"
      ? {
          tone: "bad",
          title: "Tu plan está vencido",
          text: `Venció el ${formatDateLong(b.paidUntil)}. La tienda sigue funcionando ${Math.max(0, b.graceDays + daysLeft)} ${b.graceDays + daysLeft === 1 ? "día" : "días"} más.`,
        }
      : daysLeft <= 5
        ? {
            tone: "warn",
            title:
              daysLeft === 0
                ? "Tu plan vence hoy"
                : `Tu plan vence en ${daysLeft} ${daysLeft === 1 ? "día" : "días"}`,
            text: `Pagá antes del ${formatDateLong(b.paidUntil)} para no cortar la tienda. Los días se suman: no perdés ninguno.`,
          }
        : {
            tone: "ok",
            title: "Estás al día",
            text: `Tu plan está pago hasta el ${formatDateLong(b.paidUntil)}. No tenés que hacer nada hasta entonces.`,
          };
  // Paso en el que está el comercio: 1 elegir, 2 transferir, 3 informar, 4 en revisión
  const step = lastPending ? 4 : 0;

  return (
    <>
      <PageHead
        title="Plan y pago"
        sub="Tu membresía, cuándo vence y cómo renovarla."
      />
      <div className="stack-lg" style={{ maxWidth: 860 }}>
        {ret && (
          <ReturnBanner
            kind={ret}
            credited={credited}
            paidUntil={b.paidUntil}
            onClose={() => {
              params.delete("pago");
              setParams(params, { replace: true });
            }}
          />
        )}

        <section className="card member anim-in">
          <div className={`member-status ${status.tone}`}>
            {status.tone === "ok" ? (
              <CheckCircle2 />
            ) : status.tone === "warn" ? (
              <CalendarClock />
            ) : (
              <ShieldCheck />
            )}
            <div>
              <strong>{status.title}</strong>
              <span>{status.text}</span>
            </div>
          </div>
          <div className="member-rows">
            <div className="member-row">
              <span className="k">Plan actual</span>
              <span className="v">
                <strong className="row nowrap" style={{ gap: 6 }}>
                  {b.plan === "premium" && <Crown size={16} color="#6d28d9" />}{" "}
                  {plan?.name}
                </strong>
                <span className="muted small">{money(price)} por mes</span>
                {inTrial && (
                  <span className="badge premium">
                    Probando Premium hasta el {formatDate(b.premiumUntil!)}
                  </span>
                )}
              </span>
              <Button size="sm" onClick={() => setPlansOpen(true)}>
                {b.plan === "premium" ? (
                  "Ver planes"
                ) : (
                  <>
                    <Sparkles /> Mejorar mi plan
                  </>
                )}
              </Button>
            </div>
            <div className="member-row">
              <span className="k">
                {daysLeft >= 0 ? "Próximo vencimiento" : "Venció el"}
              </span>
              <span className="v">
                <strong>{formatDateLong(b.paidUntil)}</strong>
                <span className="muted small">
                  {daysLeft > 0
                    ? `faltan ${daysLeft} ${daysLeft === 1 ? "día" : "días"}`
                    : daysLeft === 0
                      ? "hoy"
                      : `hace ${-daysLeft} ${daysLeft === -1 ? "día" : "días"}`}
                </span>
              </span>
              <span className="member-bar" aria-hidden>
                <i
                  style={{
                    width: `${Math.max(3, Math.min(100, (daysLeft / platform.periodDays) * 100))}%`,
                  }}
                  className={status.tone}
                />
              </span>
            </div>
            <div className="member-row">
              <span className="k">Último pago</span>
              <span className="v">
                {lastPending ? (
                  <>
                    <strong>{money(lastPending.amount)}</strong>
                    <span className="badge warn">
                      <Clock /> En revisión
                    </span>
                  </>
                ) : payments[0] ? (
                  <>
                    <strong>{money(payments[0].amount)}</strong>
                    <span className="muted small">
                      {METHOD[payments[0].method]} ·{" "}
                      {formatDate(payments[0].createdAt)}
                    </span>
                    <span className="badge ok">Acreditado</span>
                  </>
                ) : (
                  <span className="muted">Todavía no hay pagos</span>
                )}
              </span>
            </div>
          </div>
        </section>

        {status.tone === "ok" && !lastPending && !payOpen ? (
          <section
            className="card row anim-in"
            style={{ "--i": 1 } as React.CSSProperties}
          >
            <div className="grow" style={{ minWidth: 220 }}>
              <strong>¿Querés pagar por adelantado?</strong>
              <div className="muted small">
                Pagando 3, 6 o 12 meses juntos tenés descuento. Los días se
                suman a tu vencimiento.
              </div>
            </div>
            <Button onClick={() => setPayOpen(true)}>
              <CreditCard /> Pagar por adelantado
            </Button>
          </section>
        ) : (
          <section
            className="card anim-in"
            style={{ "--i": 1 } as React.CSSProperties}
          >
            <h2 className="row" style={{ margin: "0 0 0.3rem" }}>
              {daysLeft > 5 && !blocked
                ? "Adelantar un pago"
                : "Renovar mi plan"}
              <Help>
                Los días se suman a tu vencimiento actual: pagar antes no te
                hace perder ninguno.
              </Help>
            </h2>
            <p className="muted small" style={{ margin: "0 0 1.1rem" }}>
              Seguí estos pasos. Cuando confirmemos tu transferencia, el
              vencimiento se extiende solo.
            </p>

            <ol className="pay-steps">
              <li className={step > 1 ? "done" : ""}>
                <span className="n">1</span>
                <div className="grow">
                  <strong>Elegí cuántos meses querés pagar</strong>
                  <div
                    className="term-grid"
                    role="radiogroup"
                    aria-label="¿Cuántos meses querés pagar?"
                  >
                    {[1, 3, 6, 12].map((m) => {
                      const q = prepayPrice(price, m, platform.prepayDiscounts);
                      return (
                        <button
                          key={m}
                          type="button"
                          role="radio"
                          aria-checked={months === m}
                          className={`term${months === m ? " on" : ""}`}
                          onClick={() => setMonths(m)}
                        >
                          {q.percent > 0 && (
                            <span
                              className={`term-off${m === 12 ? " best" : ""}`}
                            >
                              -{q.percent} %
                            </span>
                          )}
                          <span className="term-n">
                            {m === 1 ? "1 mes" : `${m} meses`}
                          </span>
                          <strong className="tabular">{money(q.total)}</strong>
                          <span className="muted xs">
                            {m === 1
                              ? "pago mensual"
                              : `${money(Math.floor(q.total / m))} por mes`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="pay-total">
                    <span className="muted">Total a pagar</span>
                    <strong className="tabular">{money(total)}</strong>
                    <span className="muted small">
                      {months === 1 ? "1 mes" : `${months} meses`} del plan{" "}
                      {plan?.name}
                      {quote.percent > 0 && (
                        <>
                          {" "}
                          ·{" "}
                          <span className="save">
                            ahorrás {money(quote.full - quote.total)}
                          </span>
                        </>
                      )}
                    </span>
                  </div>
                </div>
              </li>
              <li className={step > 2 ? "done" : ""}>
                <span className="n">2</span>
                <div className="grow">
                  <strong>Transferí {money(total)} a este alias</strong>
                  <div className="muted small">
                    Desde cualquier banco o billetera virtual.
                  </div>
                  <div className="alias-row">
                    <span>
                      <span className="muted xs">Alias</span>
                      <br />
                      <code>{platform.transferAlias || "—"}</code>
                    </span>
                    <Button
                      size="sm"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(
                            platform.transferAlias,
                          );
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1600);
                        } catch {
                          toast("No se pudo copiar", "bad");
                        }
                      }}
                    >
                      {copied ? <Check /> : <Copy />}{" "}
                      {copied ? "Copiado" : "Copiar alias"}
                    </Button>
                  </div>
                </div>
              </li>
              <li className={step > 3 ? "done" : ""}>
                <span className="n">3</span>
                <div className="grow">
                  <strong>Mandanos el comprobante</strong>
                  <div className="muted small">
                    Una captura de la transferencia alcanza.
                  </div>
                  <Button
                    variant="dark"
                    onClick={() => setReportOpen(true)}
                    style={{ marginTop: 8 }}
                  >
                    <Send className="i-slide" /> Ya transferí: enviar
                    comprobante
                  </Button>
                </div>
              </li>
              <li className={step === 4 ? "current" : ""}>
                <span className="n">{step === 4 ? <Clock /> : "4"}</span>
                <div className="grow">
                  <strong>Lo verificamos y se acredita</strong>
                  {lastPending ? (
                    <div className="small">
                      <span className="badge warn">
                        <Clock /> Pendiente de verificación
                      </span>{" "}
                      Recibimos tu comprobante por {money(lastPending.amount)}.
                      Te avisamos cuando se acredite (normalmente en el día).
                    </div>
                  ) : (
                    <div className="muted small">
                      Normalmente en el día. Vas a ver el pago como “Acreditado”
                      y la nueva fecha de vencimiento arriba.
                    </div>
                  )}
                </div>
              </li>
            </ol>

            {platform.mpEnabled && (
              <div className="pay-mp">
                <div className="grow">
                  <strong>¿Preferís pagar con tarjeta o Mercado Pago?</strong>
                  <div className="muted small">
                    Se acredita al instante, sin enviar comprobante. Tarjeta de
                    crédito o débito, dinero en cuenta o efectivo en Rapipago /
                    Pago Fácil.
                  </div>
                </div>
                <Button variant="primary" loading={paying} onClick={payMP}>
                  <CreditCard /> Pagar {money(total)} con Mercado Pago
                </Button>
              </div>
            )}
            {platform.adminWhatsapp && (
              <a
                className="link-btn small"
                style={{ marginTop: "0.9rem" }}
                href={waLink(
                  platform.adminWhatsapp,
                  `Hola, soy ${b.name} (${b.slug}). Tengo una consulta sobre el pago del plan ${plan?.name}.`,
                )}
                target="_blank"
                rel="noreferrer"
              >
                <WhatsAppIcon size={15} /> ¿Dudas con el pago? Escribinos por
                WhatsApp
              </a>
            )}
          </section>
        )}

        <section
          className="card anim-in"
          style={{ "--i": 2 } as React.CSSProperties}
        >
          <div className="card-head">
            <h3 style={{ margin: 0 }} className="row">
              <Receipt size={18} /> Historial de pagos
            </h3>
          </div>
          {history.length === 0 ? (
            <EmptyState
              icon={<Receipt />}
              title="Todavía no hay pagos"
              text="Cuando informes o se acredite tu primer pago, va a aparecer acá."
            />
          ) : (
            <div className="stack" style={{ gap: 8 }}>
              {history.map((h) =>
                h.kind === "report" ? (
                  <ReportRow key={h.r.id} r={h.r} />
                ) : (
                  <PaymentRow key={h.p.id} p={h.p} />
                ),
              )}
            </div>
          )}
        </section>
      </div>
      {plansOpen && (
        <Modal
          title="Planes"
          icon={
            <div className="icon-tile sm tone-violet">
              <Crown />
            </div>
          }
          onClose={() => setPlansOpen(false)}
          wide
        >
          <PlansCompare
            plans={plans}
            current={b.plan}
            platform={platform}
            businessName={b.name}
            slug={b.slug}
          />
        </Modal>
      )}
      {reportOpen && (
        <ReportModal
          businessId={b.id}
          defaultAmount={total}
          months={months}
          onClose={() => setReportOpen(false)}
          onDone={(r) => {
            setReportOpen(false);
            setData([plans, platform, payments, [r, ...reports]]);
            toast("Comprobante enviado. Te avisamos cuando se acredite.");
          }}
        />
      )}
    </>
  );
}

function PaymentRow({ p }: { p: Payment }) {
  return (
    <div className="report-row">
      <div className="grow">
        <div className="strong">{money(p.amount)}</div>
        <div className="muted xs">
          {METHOD[p.method]} · {formatDate(p.createdAt)} · cubre hasta el{" "}
          {formatDate(p.periodTo)}
        </div>
      </div>
      <span className="badge ok">Acreditado</span>
    </div>
  );
}

function ReturnBanner({
  kind,
  credited,
  paidUntil,
  onClose,
}: {
  kind: string;
  credited: boolean;
  paidUntil: string;
  onClose: () => void;
}) {
  if (kind === "ok")
    return credited ? (
      <div className="alert ok">
        <CheckCircle2 />
        <span className="grow">
          <strong>¡Pago acreditado!</strong> Tu plan ahora vence el{" "}
          {formatDateLong(paidUntil)}.
        </span>
        <button className="link-btn small" onClick={onClose}>
          Cerrar
        </button>
      </div>
    ) : (
      <div className="alert">
        <span
          className="btn-spin"
          style={{
            width: 16,
            height: 16,
            borderRadius: "50%",
            border: "2px solid currentColor",
            borderRightColor: "transparent",
            animation: "spin .7s linear infinite",
          }}
        />
        <span className="grow">
          <strong>Recibimos tu pago.</strong> Mercado Pago nos está avisando; en
          unos segundos se actualiza tu vencimiento.
        </span>
      </div>
    );
  if (kind === "pendiente")
    return (
      <div className="alert warn">
        <Clock />
        <span className="grow">
          <strong>Tu pago quedó pendiente.</strong> Si elegiste efectivo, se
          acredita solo cuando lo pagues en Rapipago o Pago Fácil.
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
        <strong>El pago no se completó.</strong> No se te cobró nada. Podés
        intentar de nuevo o pagar por transferencia.
      </span>
      <button className="link-btn small" onClick={onClose}>
        Cerrar
      </button>
    </div>
  );
}

export function ReportStatusBadge({ r }: { r: PaymentReport }) {
  if (r.status === "approved")
    return <span className="badge ok">Acreditado</span>;
  if (r.status === "rejected")
    return <span className="badge bad">Rechazado</span>;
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
          {money(r.amount)}{" "}
          <span className="muted small">
            · {r.months === 1 ? "1 mes" : `${r.months} meses`}
          </span>
        </div>
        <div className="muted xs">
          {r.app || "Transferencia"} · {formatDate(r.createdAt)}
          {r.reference ? ` · Op. ${r.reference}` : ""}
        </div>
        {r.status === "rejected" && r.reviewNote && (
          <div className="xs" style={{ color: "var(--bad)" }}>
            Motivo: {r.reviewNote}
          </div>
        )}
      </div>
      <ReportStatusBadge r={r} />
    </div>
  );
}

function ReportModal({
  businessId,
  defaultAmount,
  months,
  onClose,
  onDone,
}: {
  businessId: string;
  defaultAmount: number;
  months: number;
  onClose: () => void;
  onDone: (r: PaymentReport) => void;
}) {
  const toast = useToast();
  const [amount, setAmount] = useState(String(defaultAmount));
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!(Number(amount) > 0))
      return toast("Escribí el monto que transferiste", "bad");
    if (file && file.size > 8 * 1024 * 1024)
      return toast("El comprobante es muy pesado (máximo 8 MB)", "bad");
    setBusy(true);
    try {
      let receipt: Blob | null = null;
      if (file)
        receipt =
          file.type === "application/pdf"
            ? file
            : await compressImage(file, 1600, 0.82);
      if (receipt && receipt.size > 3 * 1024 * 1024)
        throw new Error(
          "El comprobante supera 3 MB. Probá con una captura de pantalla.",
        );
      onDone(
        await api.reportPayment(businessId, {
          amount: Number(amount),
          months,
          app: "Transferencia",
          reference: reference.trim(),
          note: note.trim(),
          receipt,
        }),
      );
    } catch (e) {
      toast((e as Error).message, "bad");
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Enviar comprobante"
      icon={
        <div className="icon-tile sm tone-green">
          <Send />
        </div>
      }
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          size="lg"
          block
          loading={busy}
          onClick={submit}
        >
          Enviar comprobante
        </Button>
      }
    >
      <div className="stack">
        <HelpNote>
          Adjuntá la captura o el PDF de la transferencia. Con eso lo
          verificamos y se acredita (normalmente en el día).
        </HelpNote>
        <div className="grid2">
          <Field label="Monto transferido">
            <input
              className="input"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
            />
          </Field>
          <Field label="N° de operación (opcional)">
            <input
              className="input"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Figura en el comprobante"
            />
          </Field>
        </div>
        <div className="field">
          <span>Comprobante</span>
          <label className={`drop ${file ? "has" : ""}`}>
            <FileUp />
            <span>
              {file ? file.name : "Tocá para adjuntar una foto, captura o PDF"}
            </span>
            <input
              type="file"
              accept="image/*,application/pdf"
              hidden
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>
        </div>
        <Field label="Comentario (opcional)">
          <input
            className="input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <div className="muted small">
          Corresponde a {months === 1 ? "1 mes" : `${months} meses`} del plan.
          Si pagaste otra cantidad de meses, cerrá esta ventana y elegila en el
          paso 1.
        </div>
      </div>
    </Modal>
  );
}

function PlansCompare({
  plans,
  current,
  platform,
  businessName,
  slug,
}: {
  plans: Plan[];
  current: string;
  platform: PlatformSettings;
  businessName: string;
  slug: string;
}) {
  return (
    <div>
      <div className="section-title">
        <h2>Planes</h2>
      </div>
      <div className="grid2">
        {plans.map((p, i) => {
          const isCurrent = p.code === current;
          return (
            <div
              key={p.code}
              className={`plan-card anim-in ${p.code === "premium" ? "featured" : ""}`}
              style={{ "--i": i } as React.CSSProperties}
            >
              <div className="spread">
                <h3 className="row" style={{ margin: 0 }}>
                  {p.code === "premium" && <Crown size={18} color="#7c3aed" />}{" "}
                  {p.name}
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
                <a
                  className={`btn ${p.code === "premium" ? "primary" : ""} block`}
                  href={waLink(
                    platform.adminWhatsapp,
                    `Hola, soy ${businessName} (${slug}) y quiero pasarme al plan ${p.name}.`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                >
                  {p.code === "premium"
                    ? "Pasarme a Premium"
                    : `Cambiar a ${p.name}`}
                </a>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
