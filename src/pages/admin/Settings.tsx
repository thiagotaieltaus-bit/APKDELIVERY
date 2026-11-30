import { useEffect, useState } from 'react';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { Field, Spinner, useAsync, useToast } from '../../components/ui';
import type { Plan, PlatformSettings } from '../../lib/types';

export default function Settings() {
  const toast = useToast();
  const { data } = useAsync(() => Promise.all([api.getPlatform(), api.listPlans()]), []);
  const [p, setP] = useState<PlatformSettings | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  useEffect(() => {
    if (data) {
      setP(data[0]);
      setPlans(data[1]);
    }
  }, [data]);
  if (!p) return <Spinner />;
  const num = (v: string) => Number(v.replace(/\D/g, '')) || 0;

  return (
    <>
      <PageHead title="Planes y ajustes" />
      <div className="stack" style={{ maxWidth: 820 }}>
        <section className="card stack">
          <h2>Tu marca</h2>
          <div className="grid2">
            <Field label="Nombre de la plataforma">
              <input className="input" value={p.brandName} onChange={(e) => setP({ ...p, brandName: e.target.value })} />
            </Field>
            <Field label="Tu WhatsApp (para comprobantes y consultas)">
              <input className="input" value={p.adminWhatsapp} onChange={(e) => setP({ ...p, adminWhatsapp: e.target.value })} />
            </Field>
            <Field label="Tu alias para cobrar cuotas">
              <input className="input" value={p.transferAlias} onChange={(e) => setP({ ...p, transferAlias: e.target.value })} />
            </Field>
            <Field label="Costo de instalación">
              <input className="input" inputMode="numeric" value={p.setupFee} onChange={(e) => setP({ ...p, setupFee: num(e.target.value) })} />
            </Field>
            <Field label="Días por cuota">
              <input className="input" inputMode="numeric" value={p.periodDays} onChange={(e) => setP({ ...p, periodDays: num(e.target.value) })} />
            </Field>
            <Field label="Días de gracia para clientes nuevos">
              <input className="input" inputMode="numeric" value={p.defaultGraceDays} onChange={(e) => setP({ ...p, defaultGraceDays: num(e.target.value) })} />
            </Field>
          </div>
          <button
            className="btn primary"
            style={{ alignSelf: 'flex-start' }}
            onClick={async () => {
              try {
                setP(await api.updatePlatform(p));
                toast('Ajustes guardados');
              } catch (e) {
                toast((e as Error).message, 'bad');
              }
            }}
          >
            Guardar ajustes
          </button>
        </section>

        {plans.map((plan, i) => (
          <section key={plan.code} className="card stack">
            <h2>Plan {plan.name}</h2>
            <div className="grid2">
              <Field label="Nombre">
                <input className="input" value={plan.name} onChange={(e) => setPlans(plans.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              </Field>
              <Field label="Precio mensual">
                <input className="input" inputMode="numeric" value={plan.priceMonthly} onChange={(e) => setPlans(plans.map((x, j) => (j === i ? { ...x, priceMonthly: num(e.target.value) } : x)))} />
              </Field>
            </div>
            <Field label="Descripción">
              <input className="input" value={plan.description} onChange={(e) => setPlans(plans.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
            </Field>
            <Field label="Qué incluye (uno por línea, se muestra en la página de venta)">
              <textarea className="input" value={plan.features.join('\n')} onChange={(e) => setPlans(plans.map((x, j) => (j === i ? { ...x, features: e.target.value.split('\n') } : x)))} />
            </Field>
            <button
              className="btn primary"
              style={{ alignSelf: 'flex-start' }}
              onClick={async () => {
                try {
                  await api.updatePlan({ ...plan, features: plan.features.map((f) => f.trim()).filter(Boolean) });
                  toast(`Plan ${plan.name} guardado`);
                } catch (e) {
                  toast((e as Error).message, 'bad');
                }
              }}
            >
              Guardar plan
            </button>
          </section>
        ))}
      </div>
    </>
  );
}
