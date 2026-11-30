import { useState } from 'react';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { Field, ImageInput, Modal, Spinner, Thumb, useAsync, useToast } from '../../components/ui';
import { money, uid } from '../../lib/domain';
import type { Category, OptionGroup, Product } from '../../lib/types';
import { usePanel } from './Panel';

export default function Products() {
  const { business: b } = usePanel();
  const toast = useToast();
  const cats = useAsync(() => api.listCategories(b.id), [b.id]);
  const prods = useAsync(() => api.listProducts(b.id), [b.id]);
  const [editing, setEditing] = useState<Product | null>(null);
  const [showCats, setShowCats] = useState(false);
  const [q, setQ] = useState('');

  if (!cats.data || !prods.data) return <Spinner />;
  const categories = cats.data;
  const products = prods.data.filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()));

  async function quick(p: Product, patch: Partial<Product>) {
    try {
      const saved = await api.saveProduct({ ...p, ...patch });
      prods.setData(prods.data!.map((x) => (x.id === p.id ? saved : x)));
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  }

  const groups = [...categories.map((c) => ({ cat: c as Category | null, items: products.filter((p) => p.categoryId === c.id) })), { cat: null, items: products.filter((p) => !p.categoryId || !categories.some((c) => c.id === p.categoryId)) }].filter(
    (g) => g.cat || g.items.length,
  );

  const newProduct = (categoryId: string | null): Product => ({
    id: uid(),
    businessId: b.id,
    categoryId,
    name: '',
    description: '',
    price: 0,
    imageUrl: '',
    active: true,
    inStock: true,
    position: prods.data!.length,
    options: [],
  });

  return (
    <>
      <PageHead
        title="Productos"
        sub={`${prods.data.length} productos en ${categories.length} categorías`}
        actions={
          <>
            <button className="btn" onClick={() => setShowCats(true)}>
              Categorías
            </button>
            <button className="btn primary" onClick={() => setEditing(newProduct(categories[0]?.id ?? null))}>
              + Producto
            </button>
          </>
        }
      />
      <input className="input" placeholder="Buscar producto…" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 360, marginBottom: 12 }} />
      <div className="stack">
        {groups.map((g) => (
          <div key={g.cat?.id ?? 'none'}>
            <div className="spread" style={{ margin: '8px 0' }}>
              <h3 style={{ margin: 0 }}>
                {g.cat?.name ?? 'Sin categoría'} {g.cat && !g.cat.active && <span className="badge">Oculta</span>}
              </h3>
              <button className="btn sm ghost" onClick={() => setEditing(newProduct(g.cat?.id ?? null))}>
                + Agregar acá
              </button>
            </div>
            <div className="table-wrap">
              <table>
                <tbody>
                  {g.items.map((p) => (
                    <tr key={p.id}>
                      <td style={{ width: 56 }}>
                        <Thumb src={p.imageUrl} name={p.name} />
                      </td>
                      <td>
                        <button className="btn ghost" style={{ padding: 0, minHeight: 0, fontWeight: 700 }} onClick={() => setEditing(p)}>
                          {p.name}
                        </button>
                        <div className="muted small">{p.options.length ? p.options.map((o) => o.name).join(' · ') : p.description.slice(0, 60)}</div>
                      </td>
                      <td style={{ width: 130 }}>
                        <PriceInput value={p.price} onSave={(price) => quick(p, { price })} />
                      </td>
                      <td style={{ width: 120 }}>
                        <label className="check small">
                          <input type="checkbox" checked={p.inStock} onChange={(e) => quick(p, { inStock: e.target.checked })} />
                          {p.inStock ? 'Hay stock' : <span style={{ color: 'var(--bad)' }}>Sin stock</span>}
                        </label>
                      </td>
                      <td style={{ width: 110 }}>
                        <label className="check small">
                          <input type="checkbox" checked={p.active} onChange={(e) => quick(p, { active: e.target.checked })} />
                          {p.active ? 'Visible' : 'Oculto'}
                        </label>
                      </td>
                    </tr>
                  ))}
                  {g.items.length === 0 && (
                    <tr>
                      <td className="muted small">Sin productos en esta categoría.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
      {editing && (
        <ProductEditor
          product={editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={(p) => {
            const exists = prods.data!.some((x) => x.id === p.id);
            prods.setData(exists ? prods.data!.map((x) => (x.id === p.id ? p : x)) : [...prods.data!, p]);
            setEditing(null);
            toast('Producto guardado');
          }}
          onDeleted={(id) => {
            prods.setData(prods.data!.filter((x) => x.id !== id));
            setEditing(null);
            toast('Producto eliminado');
          }}
        />
      )}
      {showCats && (
        <CategoryManager
          categories={categories}
          businessId={b.id}
          onClose={() => {
            setShowCats(false);
            prods.reload();
          }}
          onChange={(c) => cats.setData(c)}
        />
      )}
    </>
  );
}

function PriceInput({ value, onSave }: { value: number; onSave: (v: number) => void }) {
  const [v, setV] = useState(String(value));
  return (
    <input
      className="input"
      inputMode="numeric"
      value={v}
      aria-label="Precio"
      onChange={(e) => setV(e.target.value.replace(/\D/g, ''))}
      onBlur={() => Number(v) !== value && onSave(Number(v) || 0)}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

function ProductEditor({ product, categories, onClose, onSaved, onDeleted }: { product: Product; categories: Category[]; onClose: () => void; onSaved: (p: Product) => void; onDeleted: (id: string) => void }) {
  const [p, setP] = useState<Product>(structuredClone(product));
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const isNew = !product.name;
  const set = <K extends keyof Product>(k: K, v: Product[K]) => setP((x) => ({ ...x, [k]: v }));

  function setGroup(id: string, patch: Partial<OptionGroup>) {
    set(
      'options',
      p.options.map((g) => (g.id === id ? { ...g, ...patch } : g)),
    );
  }

  async function save() {
    if (!p.name.trim()) return toast('Poné un nombre', 'bad');
    for (const g of p.options) {
      if (!g.name.trim() || g.choices.length === 0 || g.choices.some((c) => !c.name.trim())) return toast('Cada grupo de opciones necesita nombre y al menos una opción con nombre', 'bad');
    }
    setBusy(true);
    try {
      onSaved(await api.saveProduct({ ...p, name: p.name.trim() }));
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={isNew ? 'Nuevo producto' : 'Editar producto'} onClose={onClose} wide>
      <div className="stack">
        <div className="grid2">
          <Field label="Nombre">
            <input className="input" value={p.name} onChange={(e) => set('name', e.target.value)} autoFocus />
          </Field>
          <Field label="Precio base">
            <input className="input" inputMode="numeric" value={p.price} onChange={(e) => set('price', Number(e.target.value.replace(/\D/g, '')) || 0)} />
          </Field>
        </div>
        <Field label="Descripción">
          <textarea className="input" value={p.description} onChange={(e) => set('description', e.target.value)} />
        </Field>
        <div className="grid2">
          <Field label="Categoría">
            <select className="input" value={p.categoryId ?? ''} onChange={(e) => set('categoryId', e.target.value || null)}>
              <option value="">Sin categoría</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <ImageInput businessId={p.businessId} label="Foto" value={p.imageUrl} onChange={(url) => set('imageUrl', url)} />
        </div>
        <div className="row">
          <label className="check">
            <input type="checkbox" checked={p.inStock} onChange={(e) => set('inStock', e.target.checked)} /> Hay stock
          </label>
          <label className="check">
            <input type="checkbox" checked={p.active} onChange={(e) => set('active', e.target.checked)} /> Visible en la tienda
          </label>
        </div>

        <div>
          <h3>Variantes y adicionales</h3>
          <p className="muted small">Ej: Tamaño (elige una), Extras (elige varias), Talle, Color, Peso.</p>
          <div className="stack">
            {p.options.map((g) => (
              <div key={g.id} className="opt-editor">
                <div className="inline-input" style={{ gridTemplateColumns: '1fr 150px auto' }}>
                  <input className="input" placeholder="Nombre del grupo (ej. Tamaño)" value={g.name} onChange={(e) => setGroup(g.id, { name: e.target.value })} />
                  <select className="input" value={g.type} onChange={(e) => setGroup(g.id, { type: e.target.value as OptionGroup['type'] })}>
                    <option value="single">Elige una</option>
                    <option value="multi">Elige varias</option>
                  </select>
                  <button className="btn sm danger" onClick={() => set('options', p.options.filter((x) => x.id !== g.id))}>
                    Quitar
                  </button>
                </div>
                <div className="row">
                  <label className="check small">
                    <input type="checkbox" checked={g.required} onChange={(e) => setGroup(g.id, { required: e.target.checked })} /> Obligatorio
                  </label>
                  {g.type === 'multi' && (
                    <label className="row small">
                      Máximo
                      <input className="input" style={{ width: 70 }} inputMode="numeric" value={g.max} onChange={(e) => setGroup(g.id, { max: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
                      <span className="muted">(0 = sin límite)</span>
                    </label>
                  )}
                </div>
                {g.choices.map((c) => (
                  <div key={c.id} className="inline-input">
                    <input className="input" placeholder="Opción" value={c.name} onChange={(e) => setGroup(g.id, { choices: g.choices.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)) })} />
                    <input
                      className="input"
                      placeholder="+ precio"
                      inputMode="numeric"
                      value={c.price}
                      title="Diferencia de precio (puede ser negativa)"
                      onChange={(e) => {
                        const n = Number(e.target.value.replace(/[^\d-]/g, ''));
                        setGroup(g.id, { choices: g.choices.map((x) => (x.id === c.id ? { ...x, price: Number.isFinite(n) ? n : 0 } : x)) });
                      }}
                    />
                    <button className="btn sm ghost" onClick={() => setGroup(g.id, { choices: g.choices.filter((x) => x.id !== c.id) })} aria-label="Quitar opción">
                      ✕
                    </button>
                  </div>
                ))}
                <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setGroup(g.id, { choices: [...g.choices, { id: uid(), name: '', price: 0 }] })}>
                  + Opción
                </button>
              </div>
            ))}
            <button
              className="btn sm"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => set('options', [...p.options, { id: uid(), name: '', type: 'single', required: true, max: 0, choices: [{ id: uid(), name: '', price: 0 }] }])}
            >
              + Grupo de opciones
            </button>
          </div>
        </div>

        <div className="spread" style={{ marginTop: 8 }}>
          {!isNew ? (
            <button
              className="btn danger"
              onClick={async () => {
                if (!confirm(`¿Eliminar "${product.name}"?`)) return;
                await api.deleteProduct(product.id);
                onDeleted(product.id);
              }}
            >
              Eliminar
            </button>
          ) : (
            <span />
          )}
          <div className="row">
            <button className="btn" onClick={onClose}>
              Cancelar
            </button>
            <button className="btn primary" onClick={save} disabled={busy}>
              {busy ? 'Guardando…' : `Guardar · ${money(p.price)}`}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function CategoryManager({ categories, businessId, onClose, onChange }: { categories: Category[]; businessId: string; onClose: () => void; onChange: (c: Category[]) => void }) {
  const [name, setName] = useState('');
  const toast = useToast();
  const sorted = [...categories].sort((a, b) => a.position - b.position);

  async function save(c: Category) {
    try {
      const s = await api.saveCategory(c);
      const exists = categories.some((x) => x.id === s.id);
      onChange(exists ? categories.map((x) => (x.id === s.id ? s : x)) : [...categories, s]);
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  }

  async function swap(i: number, j: number) {
    const a = sorted[i];
    const b = sorted[j];
    if (!a || !b) return;
    const [na, nb] = [
      { ...a, position: b.position },
      { ...b, position: a.position },
    ];
    if (na.position === nb.position) nb.position++;
    await api.saveCategory(na);
    await api.saveCategory(nb);
    onChange(categories.map((x) => (x.id === a.id ? na : x.id === b.id ? nb : x)));
  }

  return (
    <Modal title="Categorías" onClose={onClose}>
      <div className="stack">
        {sorted.map((c, i) => (
          <div key={c.id} className="row">
            <input className="input grow" style={{ width: 'auto' }} defaultValue={c.name} onBlur={(e) => e.target.value.trim() && e.target.value !== c.name && save({ ...c, name: e.target.value.trim() })} />
            <button className="btn sm" onClick={() => swap(i, i - 1)} disabled={i === 0} aria-label="Subir">
              ↑
            </button>
            <button className="btn sm" onClick={() => swap(i, i + 1)} disabled={i === sorted.length - 1} aria-label="Bajar">
              ↓
            </button>
            <label className="check small">
              <input type="checkbox" checked={c.active} onChange={(e) => save({ ...c, active: e.target.checked })} /> Visible
            </label>
            <button
              className="btn sm danger"
              onClick={async () => {
                if (!confirm(`¿Eliminar la categoría "${c.name}"? Sus productos quedan sin categoría.`)) return;
                await api.deleteCategory(c.id);
                onChange(categories.filter((x) => x.id !== c.id));
              }}
            >
              ✕
            </button>
          </div>
        ))}
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            save({ id: uid(), businessId, name: name.trim(), position: (sorted.at(-1)?.position ?? -1) + 1, active: true });
            setName('');
          }}
        >
          <input className="input grow" style={{ width: 'auto' }} placeholder="Nueva categoría" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn primary">Agregar</button>
        </form>
      </div>
    </Modal>
  );
}
