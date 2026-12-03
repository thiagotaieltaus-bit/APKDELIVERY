import { BookmarkPlus, Check, ImageIcon, LayoutGrid, LayoutList, List, Newspaper, Palette, RotateCcw, Save, Sparkles, Grid3x3, SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api';
import { Help, HelpNote } from '../../components/Help';
import { PageHead } from '../../components/Layout';
import { StyleThumb, WithPreview } from '../../components/LivePreview';
import { Button, Field, ImageInput, Modal, Segmented, useAsync, useAuth, useToast } from '../../components/ui';
import { STYLE_CATEGORIES, allStyles, sameTheme } from '../../lib/styles';
import type { CardStyle, FontKey, PlatformSettings, StylePreset, Theme } from '../../lib/types';
import { uid } from '../../lib/domain';
import { FONTS, fullTheme } from '../store/theme';
import { usePanel } from './Panel';

export const PALETTES: { name: string; primary: string; secondary: string }[] = [
  { name: 'Azul', primary: '#2563eb', secondary: '#0f172a' },
  { name: 'Rojo', primary: '#dc2626', secondary: '#1c1917' },
  { name: 'Naranja', primary: '#ea580c', secondary: '#431407' },
  { name: 'Amarillo', primary: '#facc15', secondary: '#0a0a0a' },
  { name: 'Verde', primary: '#15803d', secondary: '#14532d' },
  { name: 'Violeta', primary: '#7c3aed', secondary: '#2e1065' },
  { name: 'Rosa', primary: '#db2777', secondary: '#500724' },
  { name: 'Negro', primary: '#111111', secondary: '#111111' },
  { name: 'Café', primary: '#92400e', secondary: '#1c1917' },
];

const LAYOUTS: { value: CardStyle; label: string; icon: React.ReactNode }[] = [
  { value: 'grid', label: 'Tarjetas', icon: <LayoutGrid /> },
  { value: 'list', label: 'Lista', icon: <LayoutList /> },
  { value: 'magazine', label: 'Foto grande', icon: <Newspaper /> },
  { value: 'compact', label: 'Compacta', icon: <Grid3x3 /> },
  { value: 'menu', label: 'Carta', icon: <List /> },
];

export default function Appearance() {
  const { business: b, setBusiness } = usePanel();
  const { session } = useAuth();
  const toast = useToast();
  const platform = useAsync(() => api.getPlatform(), []);
  const [theme, setTheme] = useState<Theme>(fullTheme(b.theme));
  const [logo, setLogo] = useState(b.logoUrl);
  const [cover, setCover] = useState(b.coverUrl);
  const [busy, setBusy] = useState(false);
  const [cat, setCat] = useState(STYLE_CATEGORIES.some((c) => c.key === b.template) ? b.template : 'generico');
  const [saveAs, setSaveAs] = useState(false);
  const isAdmin = session?.role === 'superadmin';

  const styles = useMemo(() => allStyles(platform.data?.styles), [platform.data]);
  const dirty = !sameTheme(theme, fullTheme(b.theme)) || logo !== b.logoUrl || cover !== b.coverUrl;
  const set = <K extends keyof Theme>(k: K, v: Theme[K]) => setTheme((t) => ({ ...t, [k]: v }));
  const patch = useMemo(() => ({ business: { theme, logoUrl: logo, coverUrl: cover } }), [theme, logo, cover]);

  // Aviso si se va con cambios sin guardar.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  async function save() {
    setBusy(true);
    try {
      setBusiness(await api.updateBusiness(b.id, { theme, logoUrl: logo, coverUrl: cover }));
      toast('Apariencia publicada en la tienda');
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  }

  const list = styles.filter((s) => s.category === cat);

  return (
    <>
      <PageHead
        title="Apariencia"
        sub="Elegí un estilo y ajustalo a tu gusto. Lo ves en vivo en el teléfono."
        actions={
          <>
            {dirty && (
              <Button
                variant="ghost"
                onClick={() => {
                  setTheme(fullTheme(b.theme));
                  setLogo(b.logoUrl);
                  setCover(b.coverUrl);
                }}
              >
                <RotateCcw /> Descartar
              </Button>
            )}
            {isAdmin && (
              <Button onClick={() => setSaveAs(true)}>
                <BookmarkPlus /> Guardar como estilo
              </Button>
            )}
            <Button variant="primary" loading={busy} disabled={!dirty} onClick={save}>
              {!busy && <Save className="i-pop" />} {dirty ? 'Guardar cambios' : 'Guardado'}
            </Button>
          </>
        }
      />
      <WithPreview slug={b.slug} patch={patch}>
        <div className="stack-lg">
          <HelpNote title="Cómo funciona">
            Tocá un estilo para probarlo: el teléfono de la derecha se actualiza al instante. Después ajustá colores, letra y tamaños. Nada se publica hasta que tocás <strong>Guardar cambios</strong>.
          </HelpNote>

          <section className="card stack anim-in">
            <div className="spread">
              <div className="card-title">
                <div className="icon-tile sm tone-violet">
                  <Sparkles />
                </div>
                <h3 style={{ margin: 0 }}>Estilos</h3>
                <Help>Son combinaciones listas de colores, letra, bordes y diseño. Podés usar los de cualquier rubro.</Help>
              </div>
              <Segmented value={cat} onChange={setCat} options={STYLE_CATEGORIES.map((c) => ({ value: c.key, label: c.label }))} />
            </div>
            <div className="style-grid">
              {list.map((st) => {
                const on = sameTheme(theme, st.theme);
                return (
                  <button key={st.id} type="button" className={`style-card ${on ? 'on' : ''}`} onClick={() => setTheme(fullTheme(st.theme))} title={st.description}>
                    <StyleThumb theme={st.theme} />
                    <span className="spread nowrap">
                      <span className="nm truncate">{st.name}</span>
                      {on ? <span className="badge info"><Check /> En uso</span> : st.custom ? <span className="badge violet">Tuyo</span> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="card anim-in" style={{ '--i': 1 } as React.CSSProperties}>
            <div className="card-title" style={{ marginBottom: 6 }}>
              <div className="icon-tile sm tone-blue">
                <SlidersHorizontal />
              </div>
              <h3 style={{ margin: 0 }}>Ajustá a tu gusto</h3>
            </div>
            <div className="opt-row">
              <span>
                Colores <Help>El principal se usa en botones y precios; el secundario en barras y textos destacados.</Help>
              </span>
              <div className="stack" style={{ gap: 8 }}>
                <div className="row" style={{ gap: 6 }}>
                  {PALETTES.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      className={`swatch ${theme.primary === p.primary && theme.secondary === p.secondary ? 'on' : ''}`}
                      title={p.name}
                      aria-label={`Colores ${p.name}`}
                      style={{ background: `linear-gradient(135deg, ${p.primary} 50%, ${p.secondary} 50%)`, width: 34, height: 34 }}
                      onClick={() => setTheme((t) => ({ ...t, primary: p.primary, secondary: p.secondary }))}
                    />
                  ))}
                </div>
                <div className="row">
                  <label className="row small">
                    Principal <input type="color" className="swatch" style={{ width: 34, height: 34 }} value={theme.primary} onChange={(e) => set('primary', e.target.value)} />
                  </label>
                  <label className="row small">
                    Secundario <input type="color" className="swatch" style={{ width: 34, height: 34 }} value={theme.secondary} onChange={(e) => set('secondary', e.target.value)} />
                  </label>
                </div>
              </div>
            </div>
            <div className="opt-row">
              <span>Tipografía</span>
              <select className="input" value={theme.font} onChange={(e) => set('font', e.target.value as FontKey)} style={{ fontFamily: FONTS[theme.font].head, maxWidth: 300 }}>
                {(Object.keys(FONTS) as FontKey[]).map((k) => (
                  <option key={k} value={k}>
                    {FONTS[k].label}
                  </option>
                ))}
              </select>
            </div>
            <div className="opt-row">
              <span>
                Diseño de productos <Help>Tarjetas: fotos en grilla. Lista: foto chica al costado. Foto grande: una columna con la foto protagonista. Compacta: muchos productos a la vista. Carta: sin fotos, como un menú impreso.</Help>
              </span>
              <Segmented value={theme.cardStyle} onChange={(v) => set('cardStyle', v)} options={LAYOUTS.map((l) => ({ value: l.value, label: <>{l.icon} {l.label}</> }))} />
            </div>
            <div className="opt-row">
              <span>Tamaño de imagen</span>
              <Segmented value={theme.imageSize ?? 'm'} onChange={(v) => set('imageSize', v)} options={[{ value: 's', label: 'Chica' }, { value: 'm', label: 'Mediana' }, { value: 'l', label: 'Grande' }]} />
            </div>
            <div className="opt-row">
              <span>Bordes</span>
              <Segmented value={theme.radius ?? 'md'} onChange={(v) => set('radius', v)} options={[{ value: 'none', label: 'Rectos' }, { value: 'sm', label: 'Suaves' }, { value: 'md', label: 'Redondeados' }, { value: 'lg', label: 'Muy redondeados' }]} />
            </div>
            <div className="opt-row">
              <span>Botones</span>
              <Segmented value={theme.buttons ?? 'rounded'} onChange={(v) => set('buttons', v)} options={[{ value: 'square', label: 'Cuadrados' }, { value: 'rounded', label: 'Redondeados' }, { value: 'pill', label: 'Píldora' }]} />
            </div>
            <div className="opt-row">
              <span>Fondo</span>
              <Segmented value={theme.surface ?? 'light'} onChange={(v) => set('surface', v)} options={[{ value: 'light', label: 'Claro' }, { value: 'cream', label: 'Crema' }, { value: 'dark', label: 'Oscuro' }]} />
            </div>
            <div className="opt-row">
              <span>
                Portada <Help>Grande: imagen alta con el logo encima. Compacta: deja más lugar a los productos. Centrada: logo y nombre al medio.</Help>
              </span>
              <Segmented value={theme.hero ?? 'cover'} onChange={(v) => set('hero', v)} options={[{ value: 'cover', label: 'Grande' }, { value: 'compact', label: 'Compacta' }, { value: 'centered', label: 'Centrada' }]} />
            </div>
            <div className="opt-row">
              <span>
                Animaciones <Help>“Ninguna” deja todo quieto; “Sutiles” solo suaviza los cambios; “Completas” agrega movimiento al pasar el mouse.</Help>
              </span>
              <Segmented value={theme.motion ?? 'subtle'} onChange={(v) => set('motion', v)} options={[{ value: 'none', label: 'Ninguna' }, { value: 'subtle', label: 'Sutiles' }, { value: 'full', label: 'Completas' }]} />
            </div>
          </section>

          <section className="card stack anim-in" style={{ '--i': 2 } as React.CSSProperties}>
            <div className="card-title">
              <div className="icon-tile sm tone-orange">
                <ImageIcon />
              </div>
              <h3 style={{ margin: 0 }}>Imágenes</h3>
              <Help>Se comprimen solas antes de subirse, así la tienda carga rápido.</Help>
            </div>
            <div className="grid2">
              <ImageInput businessId={b.id} label="Logo (cuadrado)" value={logo} onChange={setLogo} maxSide={400} />
              <ImageInput businessId={b.id} label="Portada (horizontal)" value={cover} onChange={setCover} maxSide={1600} wide />
            </div>
          </section>
          <div className="card-title muted small">
            <Palette size={16} /> Partiste del estilo: <strong>{styles.find((s) => s.id === theme.presetId)?.name ?? 'personalizado'}</strong>
          </div>
        </div>
      </WithPreview>
      {saveAs && platform.data && (
        <SaveStyleModal
          platform={platform.data}
          theme={theme}
          defaultCategory={cat}
          onClose={() => setSaveAs(false)}
          onSaved={(p, preset) => {
            platform.setData(p);
            setTheme((t) => ({ ...t, presetId: preset.id }));
            setCat(preset.category);
            setSaveAs(false);
            toast(`Estilo “${preset.name}” guardado`);
          }}
        />
      )}
    </>
  );
}

function SaveStyleModal({ platform, theme, defaultCategory, onClose, onSaved }: { platform: PlatformSettings; theme: Theme; defaultCategory: string; onClose: () => void; onSaved: (p: PlatformSettings, s: StylePreset) => void }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [category, setCategory] = useState(defaultCategory);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title="Guardar como estilo"
      icon={<div className="icon-tile sm tone-violet"><BookmarkPlus /></div>}
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          block
          size="lg"
          loading={busy}
          disabled={!name.trim()}
          onClick={async () => {
            setBusy(true);
            const preset: StylePreset = { id: `mio-${uid().slice(0, 8)}`, name: name.trim(), category, description: description.trim(), theme: { ...theme, presetId: undefined }, custom: true };
            preset.theme.presetId = preset.id;
            try {
              const p = await api.updatePlatform({ ...platform, styles: { ...platform.styles, custom: [...platform.styles.custom, preset] } });
              onSaved(p, preset);
            } catch (e) {
              toast((e as Error).message, 'bad');
              setBusy(false);
            }
          }}
        >
          Guardar estilo
        </Button>
      }
    >
      <div className="stack">
        <StyleThumb theme={theme} />
        <Field label="Nombre del estilo">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej: Parrilla rústica" autoFocus />
        </Field>
        <Field label="Rubro">
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            {STYLE_CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Descripción (opcional)">
          <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <HelpNote>Queda disponible para todos tus clientes en Apariencia. Lo podés renombrar o borrar desde “Estilos” en el panel de control.</HelpNote>
      </div>
    </Modal>
  );
}
