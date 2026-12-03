import { Check, Crown, Mail, MessageCircle, Save, Store, Wallet } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '../../api';
import { Help, HelpNote } from '../../components/Help';
import { Switch } from '../../components/ui';
import { useUnsavedChanges } from '../../components/Confirm';
import { PageHead } from '../../components/Layout';
import { Button, Field, PageSkeleton, useAsync, useToast } from '../../components/ui';
import { money } from '../../lib/domain';
import type { Plan, PlatformSettings } from '../../lib/types';

export default function Settings() {
  const toast = useToast();
  const { data } = useAsync(() => Promise.all([api.getPlatform(), api.listPlans()]), []);
  const [p, setP] = useState<PlatformSettings | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState('');
  useEffect(() => {
    if (data) {
      setP(data[0]);
      setPlans(data[1]);
      setSaved(JSON.stringify([data[0], data[1]]));
    }
  }, [data]);
  const dirty = !!p && saved !== '' && JSON.stringify([p, plans]) !== saved;
  useUnsavedChanges(dirty);
  if (!p) return <PageSkeleton />;
  const num = (v: string) => Number(v.replace(/\D/g, '')) || 0;
  const setPlan = (i: number, patch: Partial<Plan>) => setPlans(plans.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  async function saveAll() {
    if (!p) return;
    setBusy(true);
    try {
      const saved = await api.updatePlatform({ ...p, adminWhatsapp: p.adminWhatsapp.replace(/\D/g, '') });
      const savedPlans: Plan[] = [];
      for (const plan of plans) savedPlans.push(await api.updatePlan({ ...plan, features: plan.features.map((f) => f.trim()).filter(Boolean) }));
      setP(saved);
      setPlans(savedPlans);
      setSaved(JSON.stringify([saved, savedPlans]));
      toast('Ajustes guardados');
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead
        title="Planes y ajustes"
        sub="Tu marca, cómo te pagan y qué ofrece cada plan."
        actions={
          <Button variant="primary" loading={busy} onClick={saveAll}>
            {!busy && <Save />} {dirty ? 'Guardar cambios' : 'Todo guardado'}
          </Button>
        }
      />
      <div className="settings-split">
        <div className="stack-lg">
          <HelpNote title="Guía">A la derecha ves una maqueta de dónde aparece cada dato. Los números de colores te indican qué campo cambia cada parte.</HelpNote>

          <section className="card stack">
            <h2 className="row" style={{ margin: 0 }}>
              <Tag n={1} /> Tu marca y contacto
            </h2>
            <div className="grid2">
              <Field label="Nombre de la plataforma">
                <input className="input" value={p.brandName} onChange={(e) => setP({ ...p, brandName: e.target.value })} />
              </Field>
              <Field label="Email de contacto" hint="Aparece en la página de venta y en los textos legales.">
                <input className="input" type="email" value={p.contactEmail} onChange={(e) => setP({ ...p, contactEmail: e.target.value })} />
              </Field>
            </div>
          </section>

          <section className="card stack">
            <h2 className="row" style={{ margin: 0 }}>
              <Tag n={2} /> Cómo te pagan
              <Help>Estos datos los ven tus clientes (los comercios) en “Plan y pago” cuando tienen que pagarte la cuota.</Help>
            </h2>
            <div className="grid2">
              <Field label="Tu WhatsApp" hint="Con código de país, sin + ni espacios. Ej: 5491123456789">
                <input className="input" inputMode="tel" value={p.adminWhatsapp} onChange={(e) => setP({ ...p, adminWhatsapp: e.target.value })} />
              </Field>
              <Field label="Tu alias para cobrar cuotas">
                <input className="input" value={p.transferAlias} onChange={(e) => setP({ ...p, transferAlias: e.target.value })} />
              </Field>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <Switch
                  checked={p.mpEnabled}
                  onChange={(v) => setP({ ...p, mpEnabled: v })}
                  label={
                    <span className="row nowrap" style={{ gap: 6 }}>
                      <strong>Cobrar cuotas con Mercado Pago</strong>
                      <Help>Muestra el botón “Pagar con Mercado Pago” a tus clientes (tarjetas de cualquier banco, dinero en cuenta o efectivo). Antes cargá tu credencial en Supabase: ver docs/MERCADO-PAGO.md.</Help>
                    </span>
                  }
                />
                <small className="muted">La transferencia con “Informar pago” está siempre disponible, para quien paga desde Ualá, MODO, Naranja X, su banco u otra app.</small>
              </div>
              <Field label="Costo de instalación" hint="Se muestra debajo de los planes.">
                <input className="input" inputMode="numeric" value={p.setupFee} onChange={(e) => setP({ ...p, setupFee: num(e.target.value) })} />
              </Field>
              <Field label="Días que cubre cada cuota">
                <input className="input" inputMode="numeric" value={p.periodDays} onChange={(e) => setP({ ...p, periodDays: num(e.target.value) })} />
              </Field>
              <Field label="Días de gracia (clientes nuevos)" hint="Días que la tienda sigue andando después de vencer.">
                <input className="input" inputMode="numeric" value={p.defaultGraceDays} onChange={(e) => setP({ ...p, defaultGraceDays: num(e.target.value) })} />
              </Field>
              <Field label="Prueba de Premium (clientes nuevos del Básico)" hint="Días con todas las funciones Premium. 0 = sin prueba.">
                <input className="input" inputMode="numeric" value={p.premiumTrialDays} onChange={(e) => setP({ ...p, premiumTrialDays: Math.min(60, num(e.target.value)) })} />
              </Field>
              <div className="field">
                <span>Descuento por pagar varios meses juntos</span>
                <div className="prepay-edit">
                  {['3', '6', '12'].map((m) => (
                    <label key={m}>
                      <small className="muted">{m} meses</small>
                      <div className="money-input suffix">
                        <input className="input" inputMode="numeric" value={p.prepayDiscounts?.[m] ?? 0} onChange={(e) => setP({ ...p, prepayDiscounts: { ...p.prepayDiscounts, [m]: Math.min(50, num(e.target.value)) } })} />
                        <span>%</span>
                      </div>
                    </label>
                  ))}
                </div>
                <small className="muted">Se aplica en Mercado Pago y en el monto sugerido al informar una transferencia. Máximo 50 %.</small>
              </div>
            </div>
          </section>

          {plans.map((plan, i) => (
            <section key={plan.code} className="card stack">
              <h2 className="row" style={{ margin: 0 }}>
                <Tag n={3 + i} /> Plan {plan.name}
              </h2>
              <div className="grid2">
                <Field label="Nombre">
                  <input className="input" value={plan.name} onChange={(e) => setPlan(i, { name: e.target.value })} />
                </Field>
                <Field label="Precio mensual">
                  <input className="input" inputMode="numeric" value={plan.priceMonthly} onChange={(e) => setPlan(i, { priceMonthly: num(e.target.value) })} />
                </Field>
              </div>
              <Field label="Descripción corta">
                <input className="input" value={plan.description} onChange={(e) => setPlan(i, { description: e.target.value })} />
              </Field>
              <Field label="Qué incluye (uno por línea)">
                <textarea className="input" value={plan.features.join('\n')} onChange={(e) => setPlan(i, { features: e.target.value.split('\n') })} />
              </Field>
            </section>
          ))}
        </div>

        <aside className="settings-mock">
          <div className="mock-label">Así se ve</div>
          <Mock title="Página de venta">
            <div className="mk-nav">
              <span className="row nowrap" style={{ gap: 6 }}>
                <span className="brand-mark" style={{ width: 22, height: 22, borderRadius: 7, fontSize: 11 }}>
                  {(p.brandName || 'G').slice(0, 1)}
                </span>
                <strong className="truncate">{p.brandName || 'Tu marca'}</strong>
                <Tag n={1} />
              </span>
            </div>
            <div className="mk-plans">
              {plans.map((plan, i) => (
                <div key={plan.code} className={`mk-plan ${plan.code === 'premium' ? 'featured' : ''}`}>
                  <div className="row nowrap" style={{ gap: 4 }}>
                    {plan.code === 'premium' && <Crown size={12} color="#7c3aed" />}
                    <strong className="truncate">{plan.name || '—'}</strong>
                    <Tag n={3 + i} />
                  </div>
                  <div className="mk-price">
                    {money(plan.priceMonthly)}
                    <span>/mes</span>
                  </div>
                  {plan.features
                    .filter((f) => f.trim())
                    .slice(0, 3)
                    .map((f) => (
                      <div key={f} className="mk-feat">
                        <Check size={11} /> <span className="truncate">{f}</span>
                      </div>
                    ))}
                </div>
              ))}
            </div>
            <div className="mk-foot">
              Instalación {money(p.setupFee)} <Tag n={2} />
              <span className="row nowrap" style={{ gap: 4, marginLeft: 'auto' }}>
                <Mail size={11} /> <span className="truncate">{p.contactEmail || 'tu email'}</span> <Tag n={1} />
              </span>
            </div>
          </Mock>
          <Mock title="Plan y pago (lo ve cada comercio)">
            <div className="row nowrap small" style={{ gap: 6, marginBottom: 6 }}>
              <Wallet size={14} /> <strong>Cómo pagar</strong> <Tag n={2} />
            </div>
            <div className="mk-alias">
              Transferí {money(plans.find((x) => x.code === 'basic')?.priceMonthly ?? 0)} a <code>{p.transferAlias || 'tu.alias'}</code>
            </div>
            <div className="mk-wa">
              <MessageCircle size={13} /> Enviar comprobante a +{p.adminWhatsapp.replace(/\D/g, '') || '549…'}
            </div>
            <div className="muted xs" style={{ marginTop: 6 }}>
              Cada pago extiende {p.periodDays} días · {p.defaultGraceDays} días de gracia
            </div>
          </Mock>
          <Mock title="Pie de cada tienda">
            <div className="row nowrap small muted" style={{ justifyContent: 'center', gap: 6 }}>
              <Store size={13} /> Tienda online creada con <strong style={{ color: 'var(--blue)' }}>{p.brandName || 'Tu marca'}</strong> <Tag n={1} />
            </div>
          </Mock>
        </aside>
      </div>
    </>
  );
}

function Tag({ n }: { n: number }) {
  return <span className="mk-tag">{n}</span>;
}

function Mock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mock">
      <div className="mock-title">{title}</div>
      <div className="mock-body">{children}</div>
    </div>
  );
}
