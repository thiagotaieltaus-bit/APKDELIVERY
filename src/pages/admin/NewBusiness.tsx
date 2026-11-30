import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { Field, useAsync, useToast } from '../../components/ui';
import { slugify, validSlug } from '../../lib/domain';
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

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return toast('Falta el nombre', 'bad');
    if (!validSlug(slug)) return toast('El link debe tener entre 3 y 40 letras minúsculas, números o guiones', 'bad');
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast('Email inválido', 'bad');
    if (password.length < 8) return toast('La contraseña debe tener 8 caracteres o más', 'bad');
    setBusy(true);
    try {
      const b = isDup
        ? await api.duplicateBusiness(source.slice(4), name.trim(), slug, email.trim(), password)
        : await api.createBusiness({
            template: tplKey,
            name: name.trim(),
            slug,
            plan,
            whatsapp: whatsapp.replace(/\D/g, ''),
            theme: palette !== null ? { primary: PALETTES[palette].primary, secondary: PALETTES[palette].secondary } : undefined,
            trialDays,
            ownerEmail: email.trim(),
            ownerPassword: password,
            withSampleData: sample,
          });
      toast(`${b.name} creado`);
      nav(`/admin/comercios/${b.id}`, { state: { created: true, email: email.trim(), password } });
    } catch (err) {
      toast((err as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title="Nuevo cliente" sub="Elegí de qué parte, completá los datos y queda la tienda funcionando. Después ajustás todo desde su panel." />
      <form className="stack" style={{ maxWidth: 820 }} onSubmit={submit}>
        <section className="card stack">
          <h2>1. Punto de partida</h2>
          <div className="grid2">
            {TEMPLATES.map((t) => (
              <label key={t.key} className="card" style={{ cursor: 'pointer', boxShadow: 'none', borderColor: source === `tpl:${t.key}` ? 'var(--accent)' : undefined, borderWidth: source === `tpl:${t.key}` ? 2 : 1 }}>
                <div className="row">
                  <input type="radio" name="src" checked={source === `tpl:${t.key}`} onChange={() => setSource(`tpl:${t.key}`)} />
                  <span style={{ width: 14, height: 14, borderRadius: 4, background: t.theme.primary }} />
                  <strong>{t.name}</strong>
                </div>
                <div className="muted small" style={{ marginTop: 4 }}>
                  {t.description}
                </div>
              </label>
            ))}
          </div>
          <Field label="…o copiar un cliente existente (catálogo, diseño y configuración)">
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

        <section className="card stack">
          <h2>2. Datos del comercio</h2>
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
                <Field label="WhatsApp que recibe pedidos" hint="Con código de país: 5491123456789">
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
                <span>Colores (opcional, si no usa los de la plantilla)</span>
                <div className="row">
                  {PALETTES.map((p, i) => (
                    <button
                      type="button"
                      key={p.name}
                      className="swatch"
                      title={p.name}
                      style={{ background: `linear-gradient(135deg, ${p.primary} 50%, ${p.secondary} 50%)`, outline: palette === i ? '3px solid var(--accent)' : 'none' }}
                      onClick={() => setPalette(palette === i ? null : i)}
                    />
                  ))}
                </div>
              </div>
              <div className="grid2">
                <Field label="Días de prueba / cortesía" hint="0 = vence hoy y queda en gracia hasta que pague">
                  <input className="input" inputMode="numeric" value={trialDays} onChange={(e) => setTrialDays(Number(e.target.value.replace(/\D/g, '')) || 0)} />
                </Field>
                <label className="check" style={{ alignSelf: 'center' }}>
                  <input type="checkbox" checked={sample} onChange={(e) => setSample(e.target.checked)} />
                  Cargar productos de ejemplo de “{getTemplate(tplKey).name}”
                </label>
              </div>
            </>
          )}
          {isDup && dupSource && <div className="alert">Se copia todo de {dupSource.name}: plan, diseño, configuración y catálogo. Vence hoy (en gracia) hasta que registres el primer pago o le regales días.</div>}
        </section>

        <section className="card stack">
          <h2>3. Acceso del dueño</h2>
          <div className="grid2">
            <Field label="Email">
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Contraseña inicial" hint="Pasásela al cliente; la puede cambiar después.">
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" className="btn sm" onClick={() => setPassword(randomPassword())}>
                  Otra
                </button>
              </div>
            </Field>
          </div>
        </section>

        <button className="btn primary" style={{ minHeight: 48 }} disabled={busy}>
          {busy ? 'Creando…' : 'Crear cliente'}
        </button>
      </form>
    </>
  );
}
