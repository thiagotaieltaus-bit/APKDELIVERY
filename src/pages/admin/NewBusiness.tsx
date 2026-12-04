import { Check, Copy, KeyRound, LayoutTemplate, RefreshCw, Rocket, Store as StoreIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useUnsavedChanges } from '../../components/Confirm';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import { HelpNote } from '../../components/Help';
import { OwnerSetupError } from '../../api/api';
import { PageHead } from '../../components/Layout';
import { Button, Field, useAsync, useToast } from '../../components/ui';
import { normalizePhone, slugify, validSlug } from '../../lib/domain';
import { PhoneCheck } from '../../components/WhatsApp';
import { TEMPLATES, getTemplate } from '../../lib/templates';
import type { PlanCode } from '../../lib/types';
import { PALETTES } from '../panel/Appearance';

function randomPassword() {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => a[n % a.length]).join('');
}

/** Alta de cliente: parte de una plantilla de rubro (o de otro cliente) y queda lista para editar. */
export default function NewBusiness() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const businesses = useAsync(() => api.listBusinesses(), []);
  const [source, setSource] = useState<string>(params.get('from') ? `biz:${params.get('from')}` : `tpl:${params.get('template') ?? 'generico'}`);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [whatsapp, setWhatsapp] = useState('');
  const [plan, setPlan] = useState<PlanCode>('basic');
  const [palette, setPalette] = useState<number | null>(null);
  const [trialDays, setTrialDays] = useState(30);
  const [sample, setSample] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState(randomPassword);
  const [busy, setBusy] = useState(false);

  const isDup = source.startsWith('biz:');
  const tplKey = isDup ? '' : source.slice(4);
  const dupSource = isDup ? businesses.data?.find((s) => s.business.id === source.slice(4))?.business : undefined;

  const done = useRef(false);
  useUnsavedChanges(() => !done.current && !!(name.trim() || whatsapp.trim() || email.trim()));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return toast('Falta el nombre', 'bad');
    if (!validSlug(slug)) return toast('El link debe tener entre 3 y 40 letras minúsculas, números o guiones', 'bad');
    // El usuario del dueño es opcional: se puede crear después desde la ficha.
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) return toast('El email no es válido (o dejalo vacío y lo cargás después)', 'bad');
    if (email.trim() && password.length < 8) return toast('La contraseña debe tener 8 caracteres o más', 'bad');
    setBusy(true);
    try {
      const b = isDup
        ? await api.duplicateBusiness(source.slice(4), name.trim(), slug, email.trim(), password)
        : await api.createBusiness({
            template: tplKey,
            name: name.trim(),
            slug,
            plan,
            whatsapp: normalizePhone(whatsapp).ok ? normalizePhone(whatsapp).digits : whatsapp.replace(/\D/g, ''),
            theme: palette !== null ? { primary: PALETTES[palette].primary, secondary: PALETTES[palette].secondary } : undefined,
            trialDays,
            ownerEmail: email.trim(),
            ownerPassword: password,
            withSampleData: sample,
          });
      toast(`${b.name} creado`);
      done.current = true;
      nav(`/admin/comercios/${b.id}`, { state: email.trim() ? { created: true, email: email.trim(), password } : { noOwner: true } });
    } catch (err) {
      if (err instanceof OwnerSetupError) {
        toast('La tienda se creó, pero falta el usuario del dueño', 'bad');
        done.current = true;
        nav(`/admin/comercios/${err.businessId}`, { state: { ownerError: err.message, email: email.trim(), password } });
        return;
      }
      toast((err as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title="Nuevo cliente" sub="Elegí de qué parte, completá los datos y queda la tienda funcionando. Después ajustás todo desde su panel." />
      <form className="stack" style={{ maxWidth: 820 }} onSubmit={submit}>
        <section className="card stack anim-in">
          <StepTitle n={1} icon={<LayoutTemplate />} title="Rubro" sub="Define textos, productos de ejemplo y si toma pedidos o da turnos. El estilo (cómo se ve) se cambia después." />
          <div className="grid2">
            {TEMPLATES.map((t) => (
              <label key={t.key} className={`choice ${source === `tpl:${t.key}` ? 'on' : ''}`}>
                <input type="radio" name="src" checked={source === `tpl:${t.key}`} onChange={() => setSource(`tpl:${t.key}`)} />
                <span className="tick">
                  <Check strokeWidth={3} />
                </span>
                <div className="tpl-cover" style={{ backgroundImage: `url("${t.cover}")` }}>
                  {t.catalog[0]?.products[0]?.image && <img src={t.catalog[0].products[0].image} alt="" />}
                </div>
                <strong>{t.name}</strong>
                <span className="muted small">{t.description}</span>
              </label>
            ))}
          </div>
          <HelpNote title="¿Rubro o copia?">El rubro arranca con productos de ejemplo del rubro. Copiar un cliente sirve cuando el nuevo es parecido a uno que ya armaste: se copian diseño, horarios y catálogo.</HelpNote>
          <Field label="…o copiar un cliente existente (diseño, configuración y catálogo)">
            <select className="input" value={isDup ? source : ''} onChange={(e) => setSource(e.target.value || 'tpl:generico')}>
              <option value="">— No copiar —</option>
              {businesses.data?.map((s) => (
                <option key={s.business.id} value={`biz:${s.business.id}`}>
                  {s.business.name} (/{s.business.slug})
                </option>
              ))}
            </select>
          </Field>
        </section>

        <section className="card stack anim-in">
          <StepTitle n={2} icon={<StoreIcon />} title="Datos del comercio" sub="Con esto ya queda la tienda online con su link." />
          <div className="grid2">
            <Field label="Nombre">
              <input
                className="input"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!slugTouched) setSlug(slugify(e.target.value));
                }}
                placeholder="La Pizzería de Juan"
              />
            </Field>
            <Field label="Link de la tienda" hint={`${location.origin}/${slug || 'link'}`}>
              <input
                className="input"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(slugify(e.target.value));
                }}
              />
            </Field>
          </div>
          {!isDup && (
            <>
              <div className="grid2">
                <Field label="WhatsApp que recibe pedidos" hint={<PhoneCheck value={whatsapp} />}>
                  <input className="input" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
                </Field>
                <Field label="Plan">
                  <select className="input" value={plan} onChange={(e) => setPlan(e.target.value as PlanCode)}>
                    <option value="basic">Básico</option>
                    <option value="premium">Premium</option>
                  </select>
                </Field>
              </div>
              <div className="field">
                <span>Colores (opcional, si no usa los del rubro)</span>
                <div className="row">
                  {PALETTES.map((p, i) => (
                    <button
                      type="button"
                      key={p.name}
                      className={`swatch ${palette === i ? 'on' : ''}`}
                      title={p.name}
                      style={{ background: `linear-gradient(135deg, ${p.primary} 50%, ${p.secondary} 50%)` }}
                      onClick={() => setPalette(palette === i ? null : i)}
                    />
                  ))}
                </div>
              </div>
              <div className="grid2">
                <Field label="Días gratis de prueba" hint="Durante esos días la tienda funciona sin pagar (figura como “Período gratis”). 0 = vence hoy.">
                  <input className="input" inputMode="numeric" value={trialDays} onChange={(e) => setTrialDays(Number(e.target.value.replace(/\D/g, '')) || 0)} />
                </Field>
                <label className="check" style={{ alignSelf: 'center' }}>
                  <input type="checkbox" checked={sample} onChange={(e) => setSample(e.target.checked)} />
                  Cargar productos de ejemplo de “{getTemplate(tplKey).name}”
                </label>
              </div>
            </>
          )}
          {isDup && dupSource && <div className="alert"><Copy />Se copia todo de {dupSource.name}: plan, diseño, configuración y catálogo. Vence hoy (en gracia) hasta que registres el primer pago o le regales días.</div>}
        </section>

        <section className="card stack anim-in">
          <StepTitle n={3} icon={<KeyRound />} title="Acceso del dueño (opcional)" sub="Con este usuario entra a su panel. Si todavía no lo tenés, dejalo vacío y lo creás después desde la ficha." />
          <div className="grid2">
            <Field label="Email">
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Contraseña inicial" hint="Pasásela al cliente; la puede cambiar después.">
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
                <Button type="button" iconOnly title="Generar otra" aria-label="Generar otra contraseña" onClick={() => setPassword(randomPassword())}>
                  <RefreshCw className="i-spin" />
                </Button>
              </div>
            </Field>
          </div>
        </section>

        <Button variant="primary" size="lg" loading={busy} type="submit">
          {!busy && <Rocket className="i-pop" />} {busy ? 'Creando la tienda…' : 'Crear cliente'}
        </Button>
      </form>
    </>
  );
}

function StepTitle({ n, icon, title, sub }: { n: number; icon: React.ReactNode; title: string; sub: string }) {
  return (
    <div className="row nowrap" style={{ alignItems: 'flex-start' }}>
      <div className="icon-tile tone-blue" style={{ position: 'relative' }}>
        {icon}
        <span className="step-badge">{n}</span>
      </div>
      <div>
        <h2 style={{ margin: 0 }}>{title}</h2>
        <div className="muted small">{sub}</div>
      </div>
    </div>
  );
}
