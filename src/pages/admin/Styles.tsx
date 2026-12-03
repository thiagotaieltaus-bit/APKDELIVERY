import { Check, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../api';
import { useConfirm } from '../../components/Confirm';
import { HelpNote } from '../../components/Help';
import { PageHead } from '../../components/Layout';
import { StyleThumb } from '../../components/LivePreview';
import { Button, PageSkeleton, Segmented, useAsync, useToast } from '../../components/ui';
import { BUILTIN_STYLES, STYLE_CATEGORIES, allStyles } from '../../lib/styles';
import type { PlatformSettings, StylePreset } from '../../lib/types';
import { FONTS, fullTheme } from '../store/theme';

const LAYOUT: Record<string, string> = { grid: 'Tarjetas', list: 'Lista', magazine: 'Foto grande', compact: 'Compacta', menu: 'Carta' };

/** Biblioteca de estilos: renombrar los de fábrica y administrar los guardados. */
export default function Styles() {
  const toast = useToast();
  const confirm = useConfirm();
  const platform = useAsync(() => api.getPlatform(), []);
  const [cat, setCat] = useState('todos');
  if (!platform.data) return <PageSkeleton rows={3} />;
  const p = platform.data;
  const styles = allStyles(p.styles).filter((s) => cat === 'todos' || s.category === cat);

  async function persist(next: PlatformSettings, msg: string) {
    try {
      platform.setData(await api.updatePlatform(next));
      toast(msg);
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  }

  function rename(s: StylePreset, name: string) {
    const n = name.trim();
    if (!n || n === s.name) return;
    if (s.custom) persist({ ...p, styles: { ...p.styles, custom: p.styles.custom.map((c) => (c.id === s.id ? { ...c, name: n } : c)) } }, 'Nombre actualizado');
    else persist({ ...p, styles: { ...p.styles, names: { ...p.styles.names, [s.id]: n } } }, 'Nombre actualizado');
  }

  return (
    <>
      <PageHead title="Estilos" sub={`${allStyles(p.styles).length} estilos: solo cambian cómo se ve la tienda (colores, letra, tarjetas). El rubro define qué vende y cómo trabaja.`} actions={<Segmented value={cat} onChange={setCat} options={[{ value: 'todos', label: 'Todos' }, ...STYLE_CATEGORIES.map((c) => ({ value: c.key, label: c.label }))]} />} />
      <HelpNote title="Tu biblioteca de estilos">
        Para crear uno nuevo: entrá al panel de un cliente → <strong>Apariencia</strong>, armá el diseño que te guste y tocá <strong>Guardar como estilo</strong>. Acá podés cambiarles el nombre o borrar los tuyos. Los de fábrica no se borran, pero sí se pueden renombrar.
      </HelpNote>
      <div className="grid3">
        {styles.map((s, i) => (
          <StyleItem
            key={s.id}
            s={s}
            i={i}
            renamed={!s.custom && BUILTIN_STYLES.find((b) => b.id === s.id)?.name !== s.name}
            onRename={(n) => rename(s, n)}
            onRestore={() => {
              const names = { ...p.styles.names };
              delete names[s.id];
              persist({ ...p, styles: { ...p.styles, names } }, 'Nombre original restaurado');
            }}
            onDelete={async () => (await confirm({ title: `¿Borrar el estilo “${s.name}”?`, text: 'Las tiendas que lo usan no cambian.', confirmLabel: 'Borrar', danger: true })) && persist({ ...p, styles: { ...p.styles, custom: p.styles.custom.filter((c) => c.id !== s.id) } }, 'Estilo borrado')}
          />
        ))}
      </div>
    </>
  );
}

function StyleItem({ s, i, renamed, onRename, onRestore, onDelete }: { s: StylePreset; i: number; renamed: boolean; onRename: (n: string) => void; onRestore: () => void; onDelete: () => void }) {
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(s.name);
  const t = fullTheme(s.theme);
  return (
    <div className="card stack anim-in" style={{ '--i': Math.min(i, 10), gap: '0.6rem' } as React.CSSProperties}>
      <StyleThumb theme={s.theme} />
      {edit ? (
        <form
          className="row nowrap"
          onSubmit={(e) => {
            e.preventDefault();
            onRename(name);
            setEdit(false);
          }}
        >
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <Button variant="primary" iconOnly type="submit" aria-label="Guardar nombre">
            <Check />
          </Button>
        </form>
      ) : (
        <div className="spread nowrap">
          <h3 className="truncate" style={{ margin: 0 }}>
            {s.name}
          </h3>
          <div className="row nowrap" style={{ gap: 2 }}>
            <Button size="sm" variant="ghost" iconOnly onClick={() => setEdit(true)} aria-label="Cambiar nombre" title="Cambiar nombre">
              <Pencil />
            </Button>
            {renamed && (
              <Button size="sm" variant="ghost" iconOnly onClick={onRestore} aria-label="Restaurar nombre" title="Restaurar nombre original">
                <RotateCcw />
              </Button>
            )}
            {s.custom && (
              <Button size="sm" variant="ghost" iconOnly onClick={onDelete} aria-label="Borrar estilo" title="Borrar estilo">
                <Trash2 />
              </Button>
            )}
          </div>
        </div>
      )}
      <div className="row" style={{ gap: 6 }}>
        <span className={`badge ${s.custom ? 'violet' : ''}`}>{s.custom ? 'Tuyo' : STYLE_CATEGORIES.find((c) => c.key === s.category)?.label}</span>
        <span className="chip">{LAYOUT[t.cardStyle]}</span>
        <span className="chip" style={{ fontFamily: FONTS[t.font].head }}>{FONTS[t.font].label}</span>
      </div>
      {s.description && <p className="muted small" style={{ margin: 0 }}>{s.description}</p>}
    </div>
  );
}
