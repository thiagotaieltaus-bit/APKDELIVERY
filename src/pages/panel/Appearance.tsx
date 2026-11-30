import { ImageIcon, LayoutGrid, Palette, Save, Type } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { Button, Field, ImageInput, Segmented, useToast } from '../../components/ui';
import type { FontKey, Theme } from '../../lib/types';
import { FONTS } from '../store/theme';
import { usePanel } from './Panel';

export const PALETTES: { name: string; primary: string; secondary: string }[] = [
  { name: 'Azul', primary: '#2563eb', secondary: '#0f172a' },
  { name: 'Rojo', primary: '#dc2626', secondary: '#1c1917' },
  { name: 'Naranja', primary: '#ea580c', secondary: '#431407' },
  { name: 'Verde', primary: '#15803d', secondary: '#14532d' },
  { name: 'Violeta', primary: '#7c3aed', secondary: '#2e1065' },
  { name: 'Rosa', primary: '#db2777', secondary: '#500724' },
  { name: 'Negro', primary: '#111827', secondary: '#be185d' },
  { name: 'Café', primary: '#92400e', secondary: '#1c1917' },
];

export default function Appearance() {
  const { business: b, setBusiness } = usePanel();
  const toast = useToast();
  const [theme, setTheme] = useState<Theme>(b.theme);
  const [logo, setLogo] = useState(b.logoUrl);
  const [cover, setCover] = useState(b.coverUrl);
  const [busy, setBusy] = useState(false);
  const [frameKey, setFrameKey] = useState(0);

  async function save() {
    setBusy(true);
    try {
      setBusiness(await api.updateBusiness(b.id, { theme, logoUrl: logo, coverUrl: cover }));
      setFrameKey((k) => k + 1);
      toast('Apariencia guardada');
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title="Apariencia" sub="Un solo diseño, adaptado a tu marca. No hace falta tocar código." />
      <div className="row" style={{ alignItems: 'flex-start', gap: '1.5rem' }}>
        <div className="stack grow" style={{ minWidth: 280, maxWidth: 520 }}>
          <section className="card stack anim-in">
            <Head icon={<ImageIcon />} tone="blue" title="Imágenes" />
            <ImageInput businessId={b.id} label="Logo (cuadrado)" value={logo} onChange={setLogo} maxSide={400} />
            <ImageInput businessId={b.id} label="Portada (horizontal)" value={cover} onChange={setCover} maxSide={1600} wide />
          </section>
          <section className="card stack anim-in">
            <Head icon={<Palette />} tone="violet" title="Colores" />
            <div className="row">
              {PALETTES.map((p) => (
                <button
                  key={p.name}
                  className={`swatch ${theme.primary === p.primary && theme.secondary === p.secondary ? 'on' : ''}`}
                  title={p.name}
                  style={{ background: `linear-gradient(135deg, ${p.primary} 50%, ${p.secondary} 50%)` }}
                  onClick={() => setTheme({ ...theme, primary: p.primary, secondary: p.secondary })}
                />
              ))}
            </div>
            <div className="row">
              <label className="row small">
                Principal <input type="color" className="swatch" value={theme.primary} onChange={(e) => setTheme({ ...theme, primary: e.target.value })} />
              </label>
              <label className="row small">
                Secundario <input type="color" className="swatch" value={theme.secondary} onChange={(e) => setTheme({ ...theme, secondary: e.target.value })} />
              </label>
            </div>
          </section>
          <section className="card stack anim-in">
            <Head icon={<Type />} tone="orange" title="Tipografía y estilo" />
            <Field label="Tipografía">
              <select className="input" value={theme.font} onChange={(e) => setTheme({ ...theme, font: e.target.value as FontKey })}>
                {(Object.keys(FONTS) as FontKey[]).map((k) => (
                  <option key={k} value={k} style={{ fontFamily: FONTS[k].css }}>
                    {FONTS[k].label}
                  </option>
                ))}
              </select>
            </Field>
            <div style={{ fontFamily: FONTS[theme.font].css, fontSize: '1.3rem', fontWeight: 700 }}>{b.name}</div>
            <div className="field">
              <span>Estilo de productos</span>
              <Segmented
                value={theme.cardStyle}
                onChange={(v: Theme['cardStyle']) => setTheme({ ...theme, cardStyle: v })}
                options={[
                  { value: 'grid', label: <><LayoutGrid /> Tarjetas</> },
                  { value: 'list', label: 'Lista compacta' },
                ]}
              />
            </div>
          </section>
          <Button variant="primary" size="lg" onClick={save} loading={busy}>
            {!busy && <Save className="i-pop" />} {busy ? 'Guardando…' : 'Guardar apariencia'}
          </Button>
        </div>
        <div className="stack" style={{ alignItems: 'center' }}>
          <span className="muted small">Vista previa (se actualiza al guardar)</span>
          <div className="phone-frame">
            <iframe key={frameKey} title="Vista previa de la tienda" src={`/${b.slug}`} />
          </div>
        </div>
      </div>
    </>
  );
}

function Head({ icon, tone, title }: { icon: React.ReactNode; tone: string; title: string }) {
  return (
    <div className="card-title">
      <div className={`icon-tile sm tone-${tone}`}>{icon}</div>
      <h3 style={{ margin: 0 }}>{title}</h3>
    </div>
  );
}
