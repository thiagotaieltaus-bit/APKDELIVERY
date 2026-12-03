import {
  AlertTriangle,
  Info,
  ShieldCheck,
  Ban,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  FileSpreadsheet,
  Gift,
  History,
  KeyRound,
  LayoutTemplate,
  Link2,
  LogIn,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  Receipt,
  StickyNote,
  Eye,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api';
import { useConfirm } from '../../components/Confirm';
import { setupIssues } from '../../lib/checklist';
import { Help } from '../../components/Help';
import { Switch } from '../../components/ui';
import { Button, EmptyState, Field, Modal, PageSkeleton, PlanBadge, Ring, StateBadge, Thumb, formatDate, formatDateLong, formatDateTime, useAsync, useToast } from '../../components/ui';
import { accessState, addDays, diffDays, extendPaidUntil, money, parseCatalog, todayISO, waLink } from '../../lib/domain';
import { TEMPLATES, getTemplate } from '../../lib/templates';
import type { Business, MembershipMethod, PlanCode } from '../../lib/types';

const METHOD: Record<MembershipMethod, string> = { transfer: 'Transferencia', mercadopago: 'Mercado Pago', cash: 'Efectivo', other: 'Otro' };
const EVENT_TONE: Record<string, string> = { pago: 'var(--green)', cortesia: 'var(--violet)', estado: 'var(--orange)', plan: 'var(--blue)', alta: 'var(--teal)', catalogo: '#64748b' };

type Tab = 'membresia' | 'catalogo' | 'acceso';

export default function BusinessDetail() {
  const { id = '' } = useParams();
  const loc = useLocation();
  const created = (loc.state as { created?: boolean; email?: string; password?: string; ownerError?: string; noOwner?: boolean } | null) ?? null;
  const biz = useAsync(() => api.getBusiness(id), [id]);
  const [tab, setTab] = useState<Tab>(created?.ownerError ? 'acceso' : 'membresia');
  if (biz.error) return <div className="alert bad">{biz.error}</div>;
  if (!biz.data) return <PageSkeleton />;
  const b = biz.data;
  const state = accessState(b);
  const setB = (x: Business) => biz.setData(x);

  return (
    <>
      <div className="bo-head anim-in">
        <div className="row nowrap" style={{ gap: '0.9rem', minWidth: 0 }}>
          <Thumb src={b.logoUrl} name={b.name} size={60} />
          <div style={{ minWidth: 0 }}>
            <h1 className="truncate">{b.name}</h1>
            <div className="row" style={{ marginTop: 6 }}>
              <StateBadge state={state} />
              <PlanBadge plan={b.plan} />
              <span className="chip">
                <LayoutTemplate size={13} /> {getTemplate(b.template).name}
              </span>
              <span className="chip">
                <Link2 size={13} /> /{b.slug}
              </span>
            </div>
          </div>
        </div>
        <div className="row">
          <a className="btn" href={`/${b.slug}`} target="_blank" rel="noreferrer">
            <ExternalLink className="i-slide" /> Ver tienda
          </a>
          <Link className="btn" to={`/panel?b=${b.id}&vista=comercio`} title="Ves el panel exactamente como lo ve el dueño, sin opciones de administrador">
            <Eye /> Ver como el comercio
          </Link>
          <Link className="btn primary" to={`/panel?b=${b.id}`}>
            <LogIn className="i-slide" /> Entrar a su panel
          </Link>
        </div>
      </div>

      {created?.noOwner && (
        <div className="alert" style={{ marginBottom: '1.2rem' }}>
          <KeyRound />
          <span>
            <strong>Cliente creado sin usuario del dueño.</strong> Cuando lo tengas, crealo en <strong>Acceso y datos → Crear usuario de acceso</strong>.
          </span>
        </div>
      )}
      {created?.ownerError && (
        <div className="alert bad" style={{ marginBottom: '1.2rem' }}>
          <KeyRound />
          <span>
            <strong>La tienda quedó creada, pero no se pudo crear el usuario del dueño.</strong> {created.ownerError} Cuando lo resuelvas, crealo desde “Crear usuario de acceso”.
          </span>
        </div>
      )}
      {created?.created && <CreatedBanner b={b} email={created.email ?? ''} password={created.password ?? ''} />}

      <div className="tabs">
        {(
          [
            ['membresia', 'Membresía', <CreditCard key="a" />],
            ['catalogo', 'Catálogo', <FileSpreadsheet key="b" />],
            ['acceso', 'Acceso y datos', <KeyRound key="c" />],
          ] as const
        ).map(([k, l, icon]) => (
          <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
            {icon} {l}
          </button>
        ))}
      </div>
      <div key={tab} className="anim-in">
        {tab === 'membresia' && <Membership b={b} setB={setB} />}
        {tab === 'catalogo' && <CatalogTab b={b} />}
        {tab === 'acceso' && <AccessTab b={b} setB={setB} />}
      </div>
    </>
  );
}

function CreatedBanner({ b, email, password }: { b: Business; email: string; password: string }) {
  const toast = useToast();
  const text = `¡Hola! Ya está lista tu tienda ${b.name}.\n\nTienda: ${location.origin}/${b.slug}\nPanel: ${location.origin}/login\nUsuario: ${email}\nContraseña: ${password}`;
  return (
    <div className="card gradient-border anim-pop" style={{ marginBottom: '1.2rem' }}>
      <div className="row" style={{ alignItems: 'flex-start', gap: '1rem' }}>
        <div className="icon-tile tone-green">
          <CheckCircle2 />
        </div>
        <div className="grow" style={{ minWidth: 240 }}>
          <h3 style={{ margin: 0 }}>Cliente creado y tienda funcionando</h3>
          <div className="muted small" style={{ marginTop: 2 }}>
            Pasale estos datos al dueño. La contraseña solo se muestra ahora.
          </div>
          <div className="grid2" style={{ marginTop: 10, gap: 8 }}>
            {[
              ['Tienda', `${location.origin}/${b.slug}`],
              ['Panel', `${location.origin}/login`],
              ['Usuario', email],
              ['Contraseña', password],
            ].map(([k, v]) => (
              <div key={k} className="cred">
                <span className="muted xs">{k}</span>
                <strong className="truncate">{v}</strong>
              </div>
            ))}
          </div>
        </div>
        <div className="stack" style={{ gap: 8 }}>
          {b.whatsapp && (
            <a className="btn wa sm" target="_blank" rel="noreferrer" href={waLink(b.whatsapp, text)}>
              <MessageCircle /> Enviar por WhatsApp
            </a>
          )}
          <Button
            size="sm"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text);
                toast('Datos copiados');
              } catch {
                toast('No se pudo copiar', 'bad');
              }
            }}
          >
            <Copy /> Copiar datos
          </Button>
        </div>
      </div>
    </div>
  );
}

function Membership({ b, setB }: { b: Business; setB: (b: Business) => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const meta = useAsync(() => Promise.all([api.listPlans(), api.getPlatform()]), []);
  const history = useAsync(() => Promise.all([api.listPayments(b.id), api.listEvents(b.id)]), [b.id, b.paidUntil, b.status, b.plan, b.courtesy]);
  const [modal, setModal] = useState<'pago' | 'dias' | null>(null);
  const state = accessState(b);
  const daysLeft = diffDays(b.paidUntil, todayISO());
  const period = meta.data?.[1].periodDays ?? 30;
  const price = meta.data?.[0].find((p) => p.code === b.plan)?.priceMonthly ?? 0;
  const ringColor = daysLeft < 0 ? 'var(--red)' : daysLeft <= 5 ? 'var(--orange)' : state === 'courtesy' ? 'var(--violet)' : 'var(--green)';

  async function run(fn: () => Promise<Business>, msg: string) {
    try {
      setB(await fn());
      toast(msg);
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  }

  const reminder =
    daysLeft >= 0
      ? `Hola! Te recuerdo que el plan de ${b.name} vence el ${formatDate(b.paidUntil)}. Podés transferir ${money(price)}${meta.data?.[1].transferAlias ? ` al alias ${meta.data[1].transferAlias}` : ''}. ¡Gracias!`
      : `Hola! El plan de ${b.name} venció el ${formatDate(b.paidUntil)}. Para que la tienda siga activa podés transferir ${money(price)}${meta.data?.[1].transferAlias ? ` al alias ${meta.data[1].transferAlias}` : ''}.`;

  return (
    <div className="detail-grid">
      <div className="stack-lg">
        <div className="card gradient-border" style={{ padding: '1.3rem' }}>
          <div className="row" style={{ gap: '1.4rem', alignItems: 'center' }}>
            <Ring value={daysLeft <= 0 ? 0.02 : daysLeft / period} size={118} stroke={10} color={ringColor}>
              <div>
                <div style={{ fontSize: '1.8rem', fontWeight: 800 }} className="tabular">
                  {Math.abs(daysLeft)}
                </div>
                <div className="muted xs">{daysLeft >= 0 ? (daysLeft === 1 ? 'día restante' : 'días restantes') : 'días vencido'}</div>
              </div>
            </Ring>
            <div className="grow stack" style={{ gap: 8, minWidth: 220 }}>
              <div className="eyebrow row">Membresía <Help>El anillo muestra los días que le quedan. Al registrar un pago se suman días desde el vencimiento anterior; si la tienda estaba pausada, desde hoy.</Help></div>
              <div className="row muted">
                <CalendarClock size={17} />
                {daysLeft >= 0 ? 'Pagado hasta el' : 'Venció el'} <strong style={{ color: 'var(--text)' }}>{formatDateLong(b.paidUntil)}</strong>
              </div>
              <div className="row">
                <span className="chip">
                  Cuota <b>{money(price)}</b>
                </span>
                <span className="chip">
                  Gracia <b>{b.graceDays} días</b>
                </span>
                {state === 'courtesy' && <span className="badge violet">Período gratis (no pagó todavía)</span>}
              </div>
              <div className="row" style={{ marginTop: 4 }}>
                <Button variant="accent" onClick={() => setModal('pago')}>
                  <Receipt className="i-pop" /> Registrar pago
                </Button>
                <Button onClick={() => setModal('dias')}>
                  <Gift className="i-pop" /> Regalar días
                </Button>
                <Help>“Regalar días” extiende el vencimiento sin registrar un cobro: sirve para pilotos o compensaciones. Mientras dure, la tienda figura como “Período gratis”.</Help>
                {b.whatsapp && (
                  <a className="btn wa" target="_blank" rel="noreferrer" href={waLink(b.whatsapp, reminder)}>
                    <MessageCircle className="i-pop" /> Recordar pago
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <h3>Plan y estado</h3>
          </div>
          <div className="grid2">
            <Field label="Plan">
              <select className="input" value={b.plan} onChange={(e) => run(() => api.adminUpdateBusiness(b.id, { plan: e.target.value as PlanCode }), 'Plan actualizado')}>
                {meta.data?.[0].map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name} — {money(p.priceMonthly)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Días de gracia" hint="Días que la tienda sigue andando después de vencer.">
              <input
                className="input"
                inputMode="numeric"
                defaultValue={b.graceDays}
                onBlur={(e) => {
                  const v = Math.min(60, Math.max(0, Number(e.target.value.replace(/\D/g, '')) || 0));
                  e.target.value = String(v);
                  if (v !== b.graceDays) run(() => api.adminUpdateBusiness(b.id, { graceDays: v }), 'Días de gracia actualizados');
                }}
              />
            </Field>
          </div>
          {b.plan === 'basic' && (
            <div className="trial-admin">
              <div>
                <strong>Prueba de Premium</strong>
                <div className="muted small">
                  {b.premiumUntil && b.premiumUntil >= todayISO()
                    ? `Activa hasta el ${formatDate(b.premiumUntil)} (${diffDays(b.premiumUntil, todayISO()) + 1} días). Después vuelve sola al Básico.`
                    : b.premiumUntil
                      ? `Terminó el ${formatDate(b.premiumUntil)}.`
                      : 'No usó la prueba.'}
                </div>
              </div>
              <div className="row">
                <Button size="sm" onClick={() => run(() => api.adminUpdateBusiness(b.id, { premiumUntil: addDays(todayISO(), 6) }), 'Prueba Premium de 7 días activada')}>
                  {b.premiumUntil && b.premiumUntil >= todayISO() ? 'Reiniciar 7 días' : 'Dar 7 días de Premium'}
                </Button>
                {b.premiumUntil && b.premiumUntil >= todayISO() && (
                  <Button size="sm" variant="ghost" onClick={() => run(() => api.adminUpdateBusiness(b.id, { premiumUntil: addDays(todayISO(), -1) }), 'Prueba terminada')}>
                    Terminar prueba
                  </Button>
                )}
              </div>
            </div>
          )}
          <div className="divider" style={{ margin: '1rem 0' }} />
          <div className="row">
            {b.status !== 'active' && (
              <Button variant="primary" onClick={() => run(() => api.setStatus(b.id, 'active'), 'Cliente reactivado')}>
                <PlayCircle /> Reactivar
              </Button>
            )}
            {b.status === 'active' && (
              <Button onClick={async () => (await confirm({ title: '¿Pausar la tienda ahora?', text: 'Deja de recibir pedidos aunque esté al día. No se borra nada.', confirmLabel: 'Pausar tienda', danger: true })) && run(() => api.setStatus(b.id, 'suspended'), 'Tienda pausada')}>
                <PauseCircle /> Pausar tienda
              </Button>
            )}
            {b.status !== 'cancelled' && (
              <Button variant="danger" onClick={async () => (await confirm({ title: `¿Dar de baja a ${b.name}?`, text: 'La tienda deja de verse. Los datos se conservan y se puede reactivar.', confirmLabel: 'Dar de baja', danger: true })) && run(() => api.setStatus(b.id, 'cancelled'), 'Cliente dado de baja')}>
                <Ban /> Dar de baja
              </Button>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <div className="card-title">
              <div className="icon-tile sm tone-orange">
                <StickyNote />
              </div>
              <h3>Notas internas</h3>
            </div>
            <span className="muted xs">Solo las ves vos · se guardan al salir del campo</span>
          </div>
          <textarea className="input" defaultValue={b.adminNotes} placeholder="Ej: paga los 10 de cada mes, prefiere que le escriban a la tarde…" onBlur={(e) => e.target.value !== b.adminNotes && run(() => api.adminUpdateBusiness(b.id, { adminNotes: e.target.value }), 'Notas guardadas')} />
        </div>
      </div>

      <div className="stack-lg" style={{ alignSelf: 'start' }}>
      <IssuesCard b={b} />
      <div className="card">
        <div className="card-head">
          <div className="card-title">
            <div className="icon-tile sm tone-violet">
              <History />
            </div>
            <h3>Historial</h3>
          </div>
        </div>
        {!history.data ? (
          <div className="stack">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton" style={{ height: 44 }} />
            ))}
          </div>
        ) : history.data[0].length + history.data[1].length === 0 ? (
          <EmptyState icon={<History />} title="Sin movimientos" />
        ) : (
          <div className="timeline">
            {[
              ...history.data[0].map((p) => ({ id: p.id, at: p.createdAt, tone: 'var(--green)', title: `Pago de ${money(p.amount)} · ${METHOD[p.method]}`, sub: `Cubre hasta el ${formatDate(p.periodTo)}${p.note ? ` · ${p.note}` : ''}` })),
              ...history.data[1].filter((e) => e.type !== 'pago').map((e) => ({ id: e.id, at: e.createdAt, tone: EVENT_TONE[e.type] ?? 'var(--blue)', title: e.detail, sub: '' })),
            ]
              .sort((x, y) => y.at.localeCompare(x.at))
              .map((it) => (
                <div key={it.id} className="tl-item" style={{ '--tl': it.tone } as React.CSSProperties}>
                  <span className="tl-dot" />
                  <div className="small strong">{it.title}</div>
                  <div className="muted xs">
                    {formatDateTime(it.at)}
                    {it.sub ? ` · ${it.sub}` : ''}
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>

      </div>

      {modal === 'pago' && <PaymentModal b={b} defaultAmount={price} defaultDays={period} onClose={() => setModal(null)} onDone={(x) => (setB(x), setModal(null))} />}
      {modal === 'dias' && <DaysModal b={b} onClose={() => setModal(null)} onDone={(x) => (setB(x), setModal(null))} />}
    </div>
  );
}

function PaymentModal({ b, defaultAmount, defaultDays, onClose, onDone }: { b: Business; defaultAmount: number; defaultDays: number; onClose: () => void; onDone: (b: Business) => void }) {
  const toast = useToast();
  const [amount, setAmount] = useState(defaultAmount);
  const [days, setDays] = useState(defaultDays);
  const [method, setMethod] = useState<MembershipMethod>('transfer');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const preview = extendPaidUntil(b, Math.max(1, days));
  return (
    <Modal
      title="Registrar pago"
      icon={<div className="icon-tile sm tone-green"><Receipt /></div>}
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          size="lg"
          block
          loading={busy}
          disabled={days <= 0}
          onClick={async () => {
            setBusy(true);
            try {
              await api.registerPayment(b.id, { amount, days, method, note });
              toast(`Pago de ${money(amount)} registrado`);
              onDone(await api.getBusiness(b.id));
            } catch (e) {
              toast((e as Error).message, 'bad');
              setBusy(false);
            }
          }}
        >
          Registrar {money(amount)}
        </Button>
      }
    >
      <div className="stack">
        <div className="muted small">{b.name}</div>
        <div className="grid2">
          <Field label="Monto">
            <input className="input" inputMode="numeric" value={amount} onChange={(e) => setAmount(Number(e.target.value.replace(/\D/g, '')) || 0)} />
          </Field>
          <Field label="Días que cubre">
            <input className="input" inputMode="numeric" value={days} onChange={(e) => setDays(Math.min(400, Number(e.target.value.replace(/\D/g, '')) || 0))} />
          </Field>
        </div>
        <div className="field">
          <span>Medio</span>
          <div className="row">
            {(Object.keys(METHOD) as MembershipMethod[]).map((k) => (
              <button key={k} type="button" className={`btn sm ${method === k ? 'soft' : ''}`} onClick={() => setMethod(k)} style={method === k ? { boxShadow: '0 0 0 2px var(--blue)' } : undefined}>
                {METHOD[k]}
              </button>
            ))}
          </div>
        </div>
        <Field label="Nota (opcional)">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej: comprobante 12345" />
        </Field>
        <div className="alert ok" style={{ animation: 'none' }}>
          <CalendarPlus />
          <span>
            Nuevo vencimiento: <strong>{formatDateLong(preview.to)}</strong>
            <br />
            <span className="small">Cuenta desde el {formatDate(preview.from)}{preview.from === b.paidUntil ? ' (vencimiento anterior)' : ' (hoy, porque estaba pausada)'}.</span>
          </span>
        </div>
      </div>
    </Modal>
  );
}

function DaysModal({ b, onClose, onDone }: { b: Business; onClose: () => void; onDone: (b: Business) => void }) {
  const toast = useToast();
  const [days, setDays] = useState(7);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title="Regalar días"
      icon={<div className="icon-tile sm tone-violet"><Gift /></div>}
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          size="lg"
          block
          loading={busy}
          disabled={days <= 0}
          onClick={async () => {
            setBusy(true);
            try {
              onDone(await api.giveDays(b.id, days, note));
              toast(`${days} días regalados`);
            } catch (e) {
              toast((e as Error).message, 'bad');
              setBusy(false);
            }
          }}
        >
          Regalar {days} días
        </Button>
      }
    >
      <div className="stack">
        <div className="row">
          {[7, 15, 30].map((d) => (
            <button key={d} type="button" className={`btn sm ${days === d ? 'soft' : ''}`} onClick={() => setDays(d)} style={days === d ? { boxShadow: '0 0 0 2px var(--blue)' } : undefined}>
              {d} días
            </button>
          ))}
        </div>
        <Field label="Días">
          <input className="input" inputMode="numeric" value={days} onChange={(e) => setDays(Math.min(365, Number(e.target.value.replace(/\D/g, '')) || 0))} />
        </Field>
        <Field label="Motivo (opcional)">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej: piloto, compensación por un corte" />
        </Field>
        {days > 0 && (
          <div className="alert" style={{ animation: 'none' }}>
            <CalendarPlus /> Nuevo vencimiento: <strong>{formatDateLong(extendPaidUntil(b, days).to)}</strong> · figura como “Período gratis”.
          </div>
        )}
      </div>
    </Modal>
  );
}

function CatalogTab({ b }: { b: Business }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [text, setText] = useState('');
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const rows = parseCatalog(text);
  return (
    <div className="stack" style={{ maxWidth: 900 }}>
      <div className="card stack">
        <div className="card-title">
          <div className="icon-tile tone-green">
            <FileSpreadsheet />
          </div>
          <div>
            <h3 style={{ margin: 0 }}>Importar desde planilla</h3>
            <div className="muted small">
              Copiá desde Excel o Google Sheets (o pegá un CSV) con las columnas <strong>categoría, producto, descripción, precio</strong>.
            </div>
          </div>
        </div>
        <textarea
          className="input"
          style={{ minHeight: 170, fontFamily: 'ui-monospace, monospace', fontSize: 13 }}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'Categoría\tProducto\tDescripción\tPrecio\nPizzas\tMuzzarella\tSalsa y muzza\t9500\nBebidas\tAgua 500 ml\t\t1500'}
        />
        <label className="check small">
          <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Reemplazar el catálogo actual (borra productos y categorías existentes)
        </label>
        {rows.length > 0 && (
          <div className="table-wrap anim-in" style={{ maxHeight: 260, overflowY: 'auto', boxShadow: 'none' }}>
            <table>
              <thead>
                <tr>
                  <th>Categoría</th>
                  <th>Producto</th>
                  <th>Descripción</th>
                  <th className="num">Precio</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td>
                      <span className="chip">{r.category}</span>
                    </td>
                    <td className="strong">{r.name}</td>
                    <td className="small muted">{r.description}</td>
                    <td className="num">{money(r.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="spread">
          <Link className="link-btn small" to={`/panel/productos?b=${b.id}`}>
            Editar variantes y fotos desde su panel
          </Link>
          <Button
            variant="primary"
            disabled={!rows.length}
            loading={busy}
            onClick={async () => {
              if (replace && !(await confirm({ title: '¿Reemplazar el catálogo?', text: 'Se borran todos los productos y categorías actuales antes de importar.', confirmLabel: 'Reemplazar', danger: true }))) return;
              setBusy(true);
              try {
                const n = await api.importCatalog(b.id, rows, replace);
                toast(`${n} productos importados`);
                setText('');
              } catch (e) {
                toast((e as Error).message, 'bad');
              } finally {
                setBusy(false);
              }
            }}
          >
            <Upload className="i-pop" /> Importar {rows.length || ''} productos
          </Button>
        </div>
      </div>
    </div>
  );
}

function AccessTab({ b, setB }: { b: Business; setB: (b: Business) => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const nav = useNavigate();
  const [pw, setPw] = useState('');
  const [email, setEmail] = useState(b.ownerEmail);
  const [slug, setSlug] = useState(b.slug);
  const st = (useLocation().state as { email?: string; password?: string } | null) ?? {};
  const canAppearance = b.settings.permissions?.appearance !== false;
  return (
    <div className="grid2" style={{ maxWidth: 980, alignItems: 'start' }}>
      <div className="card stack">
        <div className="card-title">
          <div className="icon-tile sm tone-violet">
            <ShieldCheck />
          </div>
          <h3 style={{ margin: 0 }}>Qué puede cambiar el comercio</h3>
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          Precios, fotos, stock, horarios y feriados los maneja siempre el comercio. La apariencia la podés reservar para vos.
        </p>
        <Switch
          checked={canAppearance}
          onChange={async (v) => {
            try {
              setB(await api.updateBusiness(b.id, { settings: { ...b.settings, permissions: { ...b.settings.permissions, appearance: v } } }));
              toast(v ? 'El comercio puede cambiar la apariencia' : 'Solo vos podés cambiar la apariencia');
            } catch (e) {
              toast((e as Error).message, 'bad');
            }
          }}
          label="Puede cambiar la apariencia (colores, estilo, logo)"
        />
      </div>
      <div className="card stack">
        <div className="card-title">
          <div className="icon-tile sm tone-blue">
            <KeyRound />
          </div>
          <h3 style={{ margin: 0 }}>Usuario del dueño</h3>
        </div>
        <Field label="Email (usuario para entrar)" hint="Si lo cambiás, el dueño entra con el email nuevo y la misma contraseña.">
          <div className="row nowrap">
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button
              disabled={email.trim() === b.ownerEmail || !/^\S+@\S+\.\S+$/.test(email.trim())}
              onClick={async () => {
                try {
                  setB(await api.setOwnerEmail(b.id, email));
                  toast('Email del dueño actualizado');
                } catch (e) {
                  toast((e as Error).message, 'bad');
                }
              }}
            >
              Guardar
            </Button>
          </div>
        </Field>
        <Field label="Nueva contraseña" hint="Mínimo 8 caracteres.">
          <input className="input" value={pw} onChange={(e) => setPw(e.target.value)} />
        </Field>
        <Button
          disabled={pw.length < 8}
          style={{ alignSelf: 'flex-start' }}
          onClick={async () => {
            try {
              await api.setOwnerPassword(b.id, pw);
              toast('Contraseña cambiada');
              setPw('');
            } catch (e) {
              toast((e as Error).message, 'bad');
            }
          }}
        >
          Cambiar contraseña
        </Button>
      </div>
      <CreateOwnerCard b={b} setB={setB} defaultEmail={st.email ?? b.ownerEmail} defaultPassword={st.password ?? ''} />
      <div className="card stack">
        <div className="card-title">
          <div className="icon-tile sm tone-teal">
            <Link2 />
          </div>
          <h3 style={{ margin: 0 }}>Link de la tienda</h3>
        </div>
        <Field label="Link" hint="Cambiarlo rompe los QR y links que ya compartió.">
          <input className="input" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} />
        </Field>
        <Button
          disabled={slug === b.slug}
          style={{ alignSelf: 'flex-start' }}
          onClick={async () => {
            if (!(await confirm({ title: '¿Cambiar el link de la tienda?', text: 'Los QR y links que ya compartió dejan de funcionar.', confirmLabel: 'Cambiar link', danger: true }))) return;
            try {
              setB(await api.adminUpdateBusiness(b.id, { slug }));
              toast('Link actualizado');
            } catch (e) {
              toast((e as Error).message, 'bad');
            }
          }}
        >
          Guardar link
        </Button>
      </div>
      <div className="card stack">
        <div className="card-title">
          <div className="icon-tile sm tone-violet">
            <LayoutTemplate />
          </div>
          <h3 style={{ margin: 0 }}>Rubro</h3>
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          Etiqueta para ordenar tus clientes. No cambia lo que ya está cargado (los turnos se activan en Horarios y datos de su panel).
        </p>
        <select
          className="input"
          value={b.template}
          onChange={async (e) => {
            try {
              setB(await api.adminUpdateBusiness(b.id, { template: e.target.value }));
              toast('Rubro actualizado');
            } catch (err) {
              toast((err as Error).message, 'bad');
            }
          }}
        >
          {TEMPLATES.map((t) => (
            <option key={t.key} value={t.key}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      <div className="card stack">
        <div className="card-title">
          <div className="icon-tile sm tone-orange">
            <Copy />
          </div>
          <h3 style={{ margin: 0 }}>Usar como base</h3>
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          Crea un cliente nuevo copiando el diseño, la configuración y el catálogo de {b.name}.
        </p>
        <Button style={{ alignSelf: 'flex-start' }} onClick={() => nav(`/admin/comercios/nuevo?from=${b.id}`)}>
          <Copy /> Duplicar este cliente
        </Button>
      </div>
    </div>
  );
}

function CreateOwnerCard({ b, setB, defaultEmail, defaultPassword }: { b: Business; setB: (b: Business) => void; defaultEmail: string; defaultPassword: string }) {
  const toast = useToast();
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState(defaultPassword);
  const [busy, setBusy] = useState(false);
  return (
    <div className="card stack">
      <div className="card-title">
        <div className="icon-tile sm tone-green">
          <KeyRound />
        </div>
        <h3 style={{ margin: 0 }}>Crear usuario de acceso</h3>
      </div>
      <p className="muted small" style={{ margin: 0 }}>
        Para un comercio que quedó sin usuario, o para darle acceso a otra persona del mismo comercio.
      </p>
      <Field label="Email">
        <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Contraseña" hint="Mínimo 8 caracteres.">
        <input className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Button
        variant="primary"
        loading={busy}
        disabled={!/^\S+@\S+\.\S+$/.test(email) || password.length < 8}
        style={{ alignSelf: 'flex-start' }}
        onClick={async () => {
          setBusy(true);
          try {
            await api.createOwner(b.id, email, password);
            setB(await api.getBusiness(b.id));
            toast('Usuario creado');
          } catch (e) {
            toast((e as Error).message, 'bad');
          } finally {
            setBusy(false);
          }
        }}
      >
        Crear usuario
      </Button>
    </div>
  );
}

function IssuesCard({ b }: { b: Business }) {
  const prods = useAsync(() => api.listProducts(b.id), [b.id]);
  const issues = setupIssues(b, prods.data ?? null);
  return (
    <div className="card">
      <div className="card-head">
        <h3 className="row" style={{ margin: 0 }}>
          {issues.some((i) => i.critical) ? <AlertTriangle size={18} color="var(--red)" /> : <CheckCircle2 size={18} color="var(--green)" />}
          {issues.length ? `Pendientes de la tienda (${issues.length})` : 'Tienda completa'}
        </h3>
      </div>
      {issues.length === 0 ? (
        <div className="muted small">No falta nada importante.</div>
      ) : (
        <div className="issue-list">
          {issues.map((i) => (
            <Link key={i.id} to={`${i.to}?b=${b.id}`} className={`issue ${i.critical ? 'critical' : ''}`}>
              {i.critical ? <AlertTriangle size={16} /> : <Info size={16} />}
              <span className="grow" style={{ minWidth: 0 }}>
                <strong>{i.label}</strong>
              </span>
              <span className="badge">{i.critical ? 'Crítico' : 'Sugerido'}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
