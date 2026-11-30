import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { Field, Modal, PlanBadge, Spinner, StateBadge, formatDate, formatDateTime, useAsync, useToast } from '../../components/ui';
import { accessState, diffDays, extendPaidUntil, money, parseCatalog, todayISO, waLink } from '../../lib/domain';
import { TEMPLATES, getTemplate } from '../../lib/templates';
import type { Business, MembershipMethod, PlanCode } from '../../lib/types';

const METHOD: Record<MembershipMethod, string> = { transfer: 'Transferencia', mercadopago: 'Mercado Pago', cash: 'Efectivo', other: 'Otro' };

export default function BusinessDetail() {
  const { id = '' } = useParams();
  const loc = useLocation();
  const created = (loc.state as { created?: boolean; email?: string; password?: string } | null) ?? null;
  const biz = useAsync(() => api.getBusiness(id), [id]);
  const [tab, setTab] = useState<'resumen' | 'pagos' | 'catalogo' | 'historial' | 'acceso'>('resumen');
  if (biz.error) return <div className="alert bad">{biz.error}</div>;
  if (!biz.data) return <Spinner />;
  const b = biz.data;
  const state = accessState(b);
  const setB = (x: Business) => biz.setData(x);

  return (
    <>
      <PageHead
        title={b.name}
        sub={
          <span className="row">
            <StateBadge state={state} /> <PlanBadge plan={b.plan} /> <span>Plantilla {getTemplate(b.template).name}</span> · <span>/{b.slug}</span>
          </span>
        }
        actions={
          <>
            <a className="btn" href={`/${b.slug}`} target="_blank" rel="noreferrer">
              Ver tienda ↗
            </a>
            <Link className="btn primary" to={`/panel?b=${b.id}`}>
              Entrar a su panel
            </Link>
          </>
        }
      />
      {created?.created && (
        <div className="alert ok" style={{ marginBottom: 12 }}>
          Cliente creado. Datos para pasarle: tienda <strong>{location.origin}/{b.slug}</strong> · panel <strong>{location.origin}/login</strong> · usuario <strong>{created.email}</strong> · contraseña <strong>{created.password}</strong>
          {b.whatsapp && (
            <>
              {' '}
              <a
                className="btn sm wa"
                target="_blank"
                rel="noreferrer"
                href={waLink(b.whatsapp, `¡Hola! Ya está lista tu tienda ${b.name}.\n\nTienda: ${location.origin}/${b.slug}\nPanel: ${location.origin}/login\nUsuario: ${created.email}\nContraseña: ${created.password}`)}
              >
                Enviar por WhatsApp
              </a>
            </>
          )}
        </div>
      )}
      <div className="tabs">
        {(
          [
            ['resumen', 'Membresía'],
            ['pagos', 'Pagos'],
            ['catalogo', 'Catálogo'],
            ['historial', 'Historial'],
            ['acceso', 'Acceso y datos'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'resumen' && <Membership b={b} setB={setB} />}
      {tab === 'pagos' && <PaymentsTab b={b} />}
      {tab === 'catalogo' && <CatalogTab b={b} />}
      {tab === 'historial' && <EventsTab b={b} />}
      {tab === 'acceso' && <AccessTab b={b} setB={setB} />}
    </>
  );
}

function Membership({ b, setB }: { b: Business; setB: (b: Business) => void }) {
  const toast = useToast();
  const plans = useAsync(() => api.listPlans(), []);
  const platform = useAsync(() => api.getPlatform(), []);
  const [modal, setModal] = useState<'pago' | 'dias' | null>(null);
  const state = accessState(b);
  const daysLeft = diffDays(b.paidUntil, todayISO());
  const price = plans.data?.find((p) => p.code === b.plan)?.priceMonthly ?? 0;

  async function run(fn: () => Promise<Business>, msg: string) {
    try {
      setB(await fn());
      toast(msg);
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  }

  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      <div className="kpis">
        <div className="kpi">
          <div className="label">Pagado hasta</div>
          <div className="value" style={{ fontSize: '1.2rem' }}>
            {formatDate(b.paidUntil)}
          </div>
          <div className="muted small">{daysLeft >= 0 ? `faltan ${daysLeft} días` : `venció hace ${-daysLeft} días`}</div>
        </div>
        <div className="kpi">
          <div className="label">Estado</div>
          <div style={{ marginTop: 6 }}>
            <StateBadge state={state} />
          </div>
          <div className="muted small">Gracia: {b.graceDays} días</div>
        </div>
        <div className="kpi">
          <div className="label">Cuota</div>
          <div className="value" style={{ fontSize: '1.2rem' }}>
            {money(price)}
          </div>
        </div>
      </div>
      <div className="card stack">
        <h3>Acciones</h3>
        <div className="row">
          <button className="btn primary" onClick={() => setModal('pago')}>
            Registrar pago
          </button>
          <button className="btn" onClick={() => setModal('dias')}>
            Regalar días
          </button>
          {b.status !== 'active' && (
            <button className="btn" onClick={() => run(() => api.setStatus(b.id, 'active'), 'Reactivado')}>
              Reactivar
            </button>
          )}
          {b.status === 'active' && (
            <button className="btn danger" onClick={() => confirm('¿Suspender la tienda ahora, aunque esté al día?') && run(() => api.setStatus(b.id, 'suspended'), 'Suspendido')}>
              Suspender
            </button>
          )}
          {b.status !== 'cancelled' && (
            <button className="btn danger" onClick={() => confirm(`¿Dar de baja a ${b.name}? La tienda deja de verse; los datos se conservan.`) && run(() => api.setStatus(b.id, 'cancelled'), 'Dado de baja')}>
              Dar de baja
            </button>
          )}
        </div>
        <div className="grid2">
          <Field label="Plan">
            <select className="input" value={b.plan} onChange={(e) => run(() => api.adminUpdateBusiness(b.id, { plan: e.target.value as PlanCode }), 'Plan actualizado')}>
              {plans.data?.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name} — {money(p.priceMonthly)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Días de gracia">
            <input className="input" inputMode="numeric" defaultValue={b.graceDays} onBlur={(e) => Number(e.target.value) !== b.graceDays && run(() => api.adminUpdateBusiness(b.id, { graceDays: Number(e.target.value) || 0 }), 'Guardado')} />
          </Field>
        </div>
        <Field label="Notas internas (solo las ves vos)">
          <textarea className="input" defaultValue={b.adminNotes} onBlur={(e) => e.target.value !== b.adminNotes && run(() => api.adminUpdateBusiness(b.id, { adminNotes: e.target.value }), 'Notas guardadas')} />
        </Field>
      </div>
      {modal === 'pago' && <PaymentModal b={b} defaultAmount={price} defaultDays={platform.data?.periodDays ?? 30} onClose={() => setModal(null)} onDone={(x) => (setB(x), setModal(null))} />}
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
  const preview = extendPaidUntil(b, days);
  return (
    <Modal title={`Registrar pago · ${b.name}`} onClose={onClose}>
      <div className="stack">
        <div className="grid2">
          <Field label="Monto">
            <input className="input" inputMode="numeric" value={amount} onChange={(e) => setAmount(Number(e.target.value.replace(/\D/g, '')) || 0)} />
          </Field>
          <Field label="Días que cubre">
            <input className="input" inputMode="numeric" value={days} onChange={(e) => setDays(Number(e.target.value.replace(/\D/g, '')) || 0)} />
          </Field>
        </div>
        <Field label="Medio">
          <select className="input" value={method} onChange={(e) => setMethod(e.target.value as MembershipMethod)}>
            {(Object.keys(METHOD) as MembershipMethod[]).map((k) => (
              <option key={k} value={k}>
                {METHOD[k]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Nota (opcional)">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej: comprobante 12345" />
        </Field>
        <div className="alert">
          Nuevo vencimiento: <strong>{formatDate(preview.to)}</strong> (cuenta desde {formatDate(preview.from)})
        </div>
        <button
          className="btn primary"
          disabled={busy || days <= 0}
          onClick={async () => {
            setBusy(true);
            try {
              await api.registerPayment(b.id, { amount, days, method, note });
              toast('Pago registrado');
              onDone(await api.getBusiness(b.id));
            } catch (e) {
              toast((e as Error).message, 'bad');
              setBusy(false);
            }
          }}
        >
          Registrar {money(amount)}
        </button>
      </div>
    </Modal>
  );
}

function DaysModal({ b, onClose, onDone }: { b: Business; onClose: () => void; onDone: (b: Business) => void }) {
  const toast = useToast();
  const [days, setDays] = useState(7);
  const [note, setNote] = useState('');
  return (
    <Modal title="Regalar días" onClose={onClose}>
      <div className="stack">
        <Field label="Días">
          <input className="input" inputMode="numeric" value={days} onChange={(e) => setDays(Number(e.target.value.replace(/\D/g, '')) || 0)} />
        </Field>
        <Field label="Motivo (opcional)">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej: piloto, compensación por corte" />
        </Field>
        <div className="alert">Nuevo vencimiento: {formatDate(extendPaidUntil(b, days).to)} · queda como “Cortesía”</div>
        <button
          className="btn primary"
          disabled={days <= 0}
          onClick={async () => {
            try {
              onDone(await api.giveDays(b.id, days, note));
              toast('Días regalados');
            } catch (e) {
              toast((e as Error).message, 'bad');
            }
          }}
        >
          Regalar {days} días
        </button>
      </div>
    </Modal>
  );
}

function PaymentsTab({ b }: { b: Business }) {
  const { data } = useAsync(() => api.listPayments(b.id), [b.id, b.paidUntil]);
  if (!data) return <Spinner />;
  return (
    <div className="table-wrap" style={{ maxWidth: 820 }}>
      <table>
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Medio</th>
            <th>Período</th>
            <th>Nota</th>
            <th className="num">Monto</th>
          </tr>
        </thead>
        <tbody>
          {data.map((p) => (
            <tr key={p.id}>
              <td>{formatDate(p.createdAt)}</td>
              <td>{METHOD[p.method]}</td>
              <td className="small">
                {formatDate(p.periodFrom)} → {formatDate(p.periodTo)}
              </td>
              <td className="small muted">{p.note}</td>
              <td className="num">{money(p.amount)}</td>
            </tr>
          ))}
          {data.length === 0 && (
            <tr>
              <td colSpan={5} className="muted">
                Sin pagos.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function CatalogTab({ b }: { b: Business }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [replace, setReplace] = useState(false);
  const rows = parseCatalog(text);
  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      <div className="card stack">
        <h3>Importar desde planilla</h3>
        <p className="muted small" style={{ margin: 0 }}>
          Copiá desde Excel o Google Sheets (o pegá un CSV) con las columnas: <strong>categoría, producto, descripción, precio</strong>. La primera fila puede ser el encabezado. Las variantes y fotos se cargan después desde el panel del
          comercio.
        </p>
        <textarea className="input" style={{ minHeight: 180, fontFamily: 'monospace', fontSize: 13 }} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Categoría\tProducto\tDescripción\tPrecio\nPizzas\tMuzzarella\tSalsa y muzza\t9500\nBebidas\tAgua 500 ml\t\t1500'} />
        <label className="check">
          <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Reemplazar el catálogo actual (borra productos y categorías existentes)
        </label>
        {rows.length > 0 && (
          <div className="table-wrap" style={{ maxHeight: 240, overflowY: 'auto' }}>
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
                    <td>{r.category}</td>
                    <td>{r.name}</td>
                    <td className="small muted">{r.description}</td>
                    <td className="num">{money(r.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <button
          className="btn primary"
          style={{ alignSelf: 'flex-start' }}
          disabled={!rows.length}
          onClick={async () => {
            if (replace && !confirm('Se va a borrar el catálogo actual. ¿Seguir?')) return;
            try {
              const n = await api.importCatalog(b.id, rows, replace);
              toast(`${n} productos importados`);
              setText('');
            } catch (e) {
              toast((e as Error).message, 'bad');
            }
          }}
        >
          Importar {rows.length || ''} productos
        </button>
      </div>
      <Link to={`/panel/productos?b=${b.id}`}>Editar productos, variantes y fotos desde su panel →</Link>
    </div>
  );
}

function EventsTab({ b }: { b: Business }) {
  const { data } = useAsync(() => api.listEvents(b.id), [b.id, b.paidUntil, b.status, b.plan]);
  if (!data) return <Spinner />;
  return (
    <div className="table-wrap" style={{ maxWidth: 820 }}>
      <table>
        <tbody>
          {data.map((e) => (
            <tr key={e.id}>
              <td className="small" style={{ width: 130 }}>
                {formatDateTime(e.createdAt)}
              </td>
              <td>
                <span className="badge">{e.type}</span>
              </td>
              <td>{e.detail}</td>
            </tr>
          ))}
          {data.length === 0 && (
            <tr>
              <td className="muted">Sin movimientos.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function AccessTab({ b, setB }: { b: Business; setB: (b: Business) => void }) {
  const toast = useToast();
  const nav = useNavigate();
  const [pw, setPw] = useState('');
  const [slug, setSlug] = useState(b.slug);
  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      <div className="card stack">
        <h3>Usuario del dueño</h3>
        <div>
          Email: <strong>{b.ownerEmail || '—'}</strong>
        </div>
        <div className="row">
          <input className="input" style={{ maxWidth: 260 }} placeholder="Nueva contraseña (8+ caracteres)" value={pw} onChange={(e) => setPw(e.target.value)} />
          <button
            className="btn"
            disabled={pw.length < 8}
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
          </button>
        </div>
      </div>
      <div className="card stack">
        <h3>Link de la tienda</h3>
        <div className="row">
          <input className="input" style={{ maxWidth: 260 }} value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} />
          <button
            className="btn"
            disabled={slug === b.slug}
            onClick={async () => {
              if (!confirm('Cambiar el link rompe los QR y links que ya compartió. ¿Seguir?')) return;
              try {
                setB(await api.adminUpdateBusiness(b.id, { slug }));
                toast('Link actualizado');
              } catch (e) {
                toast((e as Error).message, 'bad');
              }
            }}
          >
            Guardar link
          </button>
        </div>
      </div>
      <div className="card stack">
        <h3>Plantilla</h3>
        <p className="muted small" style={{ margin: 0 }}>
          Solo es una etiqueta para ordenar tus clientes por rubro; no cambia lo que ya está cargado.
        </p>
        <select className="input" style={{ maxWidth: 260 }} value={b.template} onChange={async (e) => setB(await api.adminUpdateBusiness(b.id, { template: e.target.value }))}>
          {TEMPLATES.map((t) => (
            <option key={t.key} value={t.key}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      <div className="card stack">
        <h3>Usar como base para otro cliente</h3>
        <p className="muted small" style={{ margin: 0 }}>
          Crea un cliente nuevo copiando el diseño, la configuración y el catálogo de {b.name}.
        </p>
        <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => nav(`/admin/comercios/nuevo?from=${b.id}`)}>
          Duplicar este cliente
        </button>
      </div>
    </div>
  );
}
