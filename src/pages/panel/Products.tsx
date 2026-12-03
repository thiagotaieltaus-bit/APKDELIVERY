import { ArrowDown, ArrowUp, Boxes, FolderTree, Lock, Package, Plus, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { LivePreview, WithPreview } from '../../components/LivePreview';
import { useConfirm, useUnsavedChanges } from '../../components/Confirm';
import { Help, HelpNote } from '../../components/Help';
import { Button, EmptyState, Field, ImageInput, Modal, PageSkeleton, Switch, Thumb, useAsync, useToast } from '../../components/ui';
import { uid } from '../../lib/domain';
import { durationLabel, isBooking } from '../../lib/booking';
import type { Category, OptionGroup, Product } from '../../lib/types';
import { usePanel } from './Panel';

export default function Products() {
  const { business: b, premium } = usePanel();
  const booking = isBooking(b.settings);
  const toast = useToast();
  const cats = useAsync(() => api.listCategories(b.id), [b.id]);
  const prods = useAsync(() => api.listProducts(b.id), [b.id]);
  const [editing, setEditing] = useState<Product | null>(null);
  const [showCats, setShowCats] = useState(false);
  const [q, setQ] = useState('');
  const listPatch = useMemo(() => ({ products: prods.data, categories: cats.data }), [prods.data, cats.data]);

  if (!cats.data || !prods.data) return <PageSkeleton />;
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
    ...(booking ? { durationMin: 30 } : {}),
  });

  return (
    <>
      <PageHead
        title={booking ? 'Servicios y precios' : 'Menú y precios'}
        sub={`${prods.data.length} productos en ${categories.length} categorías${premium ? ` · ${prods.data.filter((p) => p.trackStock).length} con control de stock` : ''}`}
        actions={
          <>
            <Button variant="primary" onClick={() => setEditing(newProduct(categories[0]?.id ?? null))}>
              <Plus className="i-spin" /> Nuevo producto
            </Button>
            <Button onClick={() => setShowCats(true)} title="Crear, renombrar, ordenar u ocultar categorías">
              <FolderTree /> Nueva categoría
            </Button>
          </>
        }
      />
      <WithPreview slug={b.slug} patch={listPatch}>
      <HelpNote title="Tus productos">
        Cambiá el precio directo en la lista y apretá Enter. Con los interruptores marcás “sin stock” u ocultás un producto. Tocá cualquier parte de la fila para editar foto, descripción, variantes y el control de stock por unidades: mientras lo editás ves cómo queda en el teléfono.
      </HelpNote>
      <div className="input-icon anim-in" style={{ maxWidth: 360, marginBottom: 16 }}>
        <Search />
        <input className="input" placeholder="Buscar producto…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {prods.data.length === 0 && (
        <EmptyState icon={<Package />} title="Todavía no cargaste productos" text="Creá el primero o pedile al administrador que importe tu menú desde una planilla." action={<Button variant="primary" onClick={() => setEditing(newProduct(categories[0]?.id ?? null))}><Plus /> Crear producto</Button>} />
      )}
      <div className="stack">
        {groups.map((g, gi) => (
          <div key={g.cat?.id ?? 'none'} className="anim-in" style={{ '--i': gi } as React.CSSProperties}>
            <div className="spread" style={{ margin: '8px 0' }}>
              <h3 style={{ margin: 0 }}>
                {g.cat?.name ?? 'Sin categoría'} {g.cat && !g.cat.active && <span className="badge">Oculta</span>}
              </h3>
              <Button size="sm" variant="ghost" onClick={() => setEditing(newProduct(g.cat?.id ?? null))}>
                <Plus /> Agregar acá
              </Button>
            </div>
            <div className="table-wrap">
              <table style={{ minWidth: 560 }}>
                <thead>
                  <tr>
                    <th style={{ width: 56 }}>Foto</th>
                    <th>Producto</th>
                    <th style={{ width: 124 }}>Precio</th>
                    <th style={{ width: 128 }}>Stock</th>
                    <th style={{ width: 108 }}>En la tienda</th>
                  </tr>
                </thead>
                <tbody>
                  {g.items.map((p) => (
                    <tr
                      key={p.id}
                      className="clickable"
                      title="Tocá para editar"
                      onClick={(e) => {
                        // Toda la fila abre la edición, salvo el precio y los interruptores.
                        if ((e.target as HTMLElement).closest('input, label, button, a, .no-row-click')) return;
                        setEditing(p);
                      }}
                    >
                      <td style={{ width: 56 }}>
                        <Thumb src={p.imageUrl} name={p.name} size={52} />
                      </td>
                      <td>
                        <button className="btn ghost" style={{ padding: 0, minHeight: 0, fontWeight: 700 }} onClick={() => setEditing(p)}>
                          {p.name || 'Sin nombre'}
                        </button>
                        <div className="muted small truncate" style={{ maxWidth: 360 }}>{p.options.length ? p.options.map((o) => o.name).join(' · ') : p.description}</div>
                      </td>
                      <td style={{ width: 124 }}>
                        <PriceInput value={p.price} onSave={(price) => quick(p, { price })} />
                      </td>
                      <td style={{ width: 128, whiteSpace: 'nowrap' }}>
                        {premium && p.trackStock ? (
                          <StockInput value={p.stock ?? 0} onSave={(stock) => quick(p, { stock })} />
                        ) : (
                          <Switch checked={p.inStock} color="var(--green)" onChange={(v) => quick(p, { inStock: v })} label={<span className="small">{p.inStock ? 'Hay stock' : <span style={{ color: 'var(--bad)' }}>Sin stock</span>}</span>} />
                        )}
                      </td>
                      <td style={{ width: 108, whiteSpace: 'nowrap' }}>
                        <Switch checked={p.active} onChange={(v) => quick(p, { active: v })} label={<span className="small">{p.active ? 'Visible' : 'Oculto'}</span>} />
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
      </WithPreview>
      {editing && (
        <ProductEditor
          product={editing}
          slug={b.slug}
          premium={premium}
          allProducts={prods.data}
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
    <div className="money-input">
      <span>$</span>
      <input
        className="input tabular"
        inputMode="numeric"
        value={v}
        aria-label="Precio"
        onChange={(e) => setV(e.target.value.replace(/\D/g, ''))}
        onBlur={() => Number(v) !== value && onSave(Number(v) || 0)}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
    </div>
  );
}

/** Unidades disponibles (control de stock): se edita en la lista; en 0 la tienda lo muestra agotado. */
function StockInput({ value, onSave }: { value: number; onSave: (v: number) => void }) {
  const [v, setV] = useState(String(value));
  const n = Number(v) || 0;
  return (
    <div className={`money-input suffix stock-input ${n === 0 ? 'zero' : n <= 5 ? 'low' : ''}`} title={n === 0 ? 'Agotado: no se puede pedir' : n <= 5 ? 'Quedan pocas unidades' : 'Unidades disponibles'}>
      <input
        className="input tabular"
        inputMode="numeric"
        value={v}
        aria-label="Unidades en stock"
        onChange={(e) => setV(e.target.value.replace(/\D/g, ''))}
        onBlur={() => n !== value && onSave(n)}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      <span>unid.</span>
    </div>
  );
}

function ProductEditor({
  product,
  slug,
  premium,
  allProducts,
  categories,
  onClose,
  onSaved,
  onDeleted,
}: {
  product: Product;
  slug: string;
  premium: boolean;
  allProducts: Product[];
  categories: Category[];
  onClose: () => void;
  onSaved: (p: Product) => void;
  onDeleted: (id: string) => void;
}) {
  const booking = isBooking(usePanel().business.settings);
  const [p, setP] = useState<Product>(structuredClone(product));
  const patch = useMemo(() => {
    const draft = { ...p, name: p.name || 'Producto nuevo' };
    const exists = allProducts.some((x) => x.id === p.id);
    return { products: exists ? allProducts.map((x) => (x.id === p.id ? draft : x)) : [...allProducts, draft], categories };
  }, [p, allProducts, categories]);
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

  const confirm = useConfirm();
  const dirty = JSON.stringify(p) !== JSON.stringify(product);
  useUnsavedChanges(dirty);

  // Se puede guardar a medias: los grupos u opciones sin nombre no se muestran en la tienda
  // y quedan como pendiente en el Inicio.
  async function save() {
    if (!p.name.trim()) return toast('Poné al menos el nombre del producto', 'bad');
    setBusy(true);
    try {
      const options = p.options.map((g) => ({ ...g, name: g.name.trim() || 'Opciones' }));
      onSaved(await api.saveProduct({ ...p, name: p.name.trim(), options }));
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={isNew ? 'Nuevo producto' : 'Editar producto'}
      onClose={onClose}
      xwide
      canClose={() =>
        !dirty ||
        confirm({ title: 'Tenés cambios sin guardar', text: 'Si cerrás ahora, se pierden los cambios de este producto.', confirmLabel: 'Cerrar sin guardar', cancelLabel: 'Seguir editando', danger: true })
      }
    >
      <div className="editor-split">
      <div className="stack">
        <div className="grid2">
          <Field label="Nombre">
            <input className="input" value={p.name} onChange={(e) => set('name', e.target.value)} autoFocus />
          </Field>
          <Field label={booking ? 'Precio ($)' : 'Precio base ($)'}>
            <div className="money-input">
              <span>$</span>
              <input className="input tabular" inputMode="numeric" value={p.price} onChange={(e) => set('price', Number(e.target.value.replace(/\D/g, '')) || 0)} />
            </div>
          </Field>
        </div>
        {booking && (
          <Field label="Duración del turno" hint="Con esto se calculan los horarios libres. Si eligen 2 servicios, se suman.">
            <div className="duration-pick">
              {[15, 20, 30, 45, 60, 90, 120].map((m) => (
                <button key={m} type="button" className={`chip-btn ${p.durationMin === m ? 'on' : ''}`} onClick={() => set('durationMin', m)}>
                  {durationLabel(m)}
                </button>
              ))}
              <div className="money-input suffix" style={{ width: 110 }}>
                <input className="input tabular" inputMode="numeric" value={p.durationMin || ''} placeholder="Otro" onChange={(e) => set('durationMin', Number(e.target.value.replace(/\D/g, '')) || 0)} aria-label="Duración en minutos" />
                <span>min</span>
              </div>
            </div>
          </Field>
        )}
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
        <div className="row" style={{ gap: '1.5rem' }}>
          <Switch checked={p.inStock} color="var(--green)" onChange={(v) => set('inStock', v)} label="Hay stock" />
          <Switch checked={p.active} onChange={(v) => set('active', v)} label="Visible en la tienda" />
        </div>
        <div className="stock-box">
          <div className="row nowrap" style={{ gap: 10 }}>
            <Boxes size={18} />
            <strong className="grow">Control de stock por unidades</strong>
            {!premium && (
              <span className="badge premium">
                <Lock /> Premium
              </span>
            )}
          </div>
          <p className="muted small" style={{ margin: '4px 0 8px' }}>
            Cargás cuántas unidades tenés y cada pedido las descuenta solo. Al llegar a 0 se muestra “Agotado” y no se puede pedir. Si cancelás o borrás un pedido, las unidades vuelven. Es opcional: usalo solo en los productos que quieras.
          </p>
          <div className="row" style={{ gap: '1.2rem' }}>
            <Switch checked={premium && !!p.trackStock} onChange={(v) => premium && set('trackStock', v)} label="Contar unidades" />
            {premium && p.trackStock && (
              <Field label="Unidades disponibles">
                <div className="money-input suffix stock-input">
                  <input className="input tabular" inputMode="numeric" value={p.stock ?? 0} onChange={(e) => set('stock', Number(e.target.value.replace(/\D/g, '')) || 0)} />
                  <span>unid.</span>
                </div>
              </Field>
            )}
          </div>
        </div>

        <div>
          <h3 className="row" style={{ marginBottom: 4 }}>
            Variantes y adicionales <Help>El precio de cada opción se suma al precio base. Puede ser negativo (ej. “Chica −$2.500”) o cero.</Help>
          </h3>
          <p className="muted small" style={{ margin: '0 0 10px' }}>
            Preguntas que el cliente responde al agregar el producto. Ej: <b>Tamaño</b> (elige una: Chica, Grande), <b>Extras</b> (elige varias: Huevo, Cheddar), Talle, Color.
          </p>
          <div className="stack">
            {p.options.map((g, gi) => (
              <div key={g.id} className="opt-group">
                <div className="opt-head">
                  <span className="opt-n">{gi + 1}</span>
                  <input className="input" placeholder="Pregunta o grupo (ej. Tamaño)" value={g.name} onChange={(e) => setGroup(g.id, { name: e.target.value })} aria-label="Nombre del grupo" />
                  <Button size="sm" variant="ghost" iconOnly onClick={() => set('options', p.options.filter((x) => x.id !== g.id))} aria-label="Quitar grupo" title="Quitar este grupo">
                    <Trash2 />
                  </Button>
                </div>
                <div className="opt-rules">
                  <div className="segmented sm" role="radiogroup" aria-label="Cuántas puede elegir">
                    <button type="button" role="radio" aria-checked={g.type === 'single'} className={g.type === 'single' ? 'on' : ''} onClick={() => setGroup(g.id, { type: 'single' })}>
                      Elige una
                    </button>
                    <button type="button" role="radio" aria-checked={g.type === 'multi'} className={g.type === 'multi' ? 'on' : ''} onClick={() => setGroup(g.id, { type: 'multi' })}>
                      Puede elegir varias
                    </button>
                  </div>
                  {g.type === 'multi' && (
                    <label className="row nowrap small">
                      hasta
                      <input className="input" style={{ width: 56, height: 32 }} inputMode="numeric" value={g.max || ''} placeholder="∞" onChange={(e) => setGroup(g.id, { max: Number(e.target.value.replace(/\D/g, '')) || 0 })} aria-label="Máximo de opciones" />
                    </label>
                  )}
                  <label className="check small opt-req">
                    <input type="checkbox" checked={g.required} onChange={(e) => setGroup(g.id, { required: e.target.checked })} />
                    <span>
                      <b>Obligatorio</b>
                      <span className="muted"> · el cliente tiene que elegir sí o sí antes de agregarlo</span>
                    </span>
                  </label>
                </div>
                <div className="opt-tree">
                  {g.choices.map((c) => (
                    <div key={c.id} className="opt-choice">
                      <span className={`opt-mark ${g.type}`} aria-hidden />
                      <input className="input" placeholder="Opción (ej. Grande)" value={c.name} onChange={(e) => setGroup(g.id, { choices: g.choices.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)) })} aria-label="Nombre de la opción" />
                      <div className="money-input opt-price" title="Cuánto suma al precio base (puede ser negativo)">
                        <span>+$</span>
                        <input
                          className="input tabular"
                          inputMode="numeric"
                          value={c.price || ''}
                          placeholder="0"
                          aria-label="Precio extra"
                          onChange={(e) => {
                            const n = Number(e.target.value.replace(/[^\d-]/g, ''));
                            setGroup(g.id, { choices: g.choices.map((x) => (x.id === c.id ? { ...x, price: Number.isFinite(n) ? n : 0 } : x)) });
                          }}
                        />
                      </div>
                      <Button size="sm" variant="ghost" iconOnly onClick={() => setGroup(g.id, { choices: g.choices.filter((x) => x.id !== c.id) })} aria-label="Quitar opción">
                        <X />
                      </Button>
                    </div>
                  ))}
                  <button className="opt-add" type="button" onClick={() => setGroup(g.id, { choices: [...g.choices, { id: uid(), name: '', price: 0 }] })}>
                    <Plus /> Agregar opción
                  </button>
                </div>
                <div className="opt-sample" aria-hidden>
                  Así lo ve el cliente: <b>{g.name || 'Grupo'}</b> · {g.type === 'single' ? 'Elegí 1' : g.max ? `Elegí hasta ${g.max}` : 'Elegí las que quieras'}
                  {g.required ? <span className="opt-badge">Obligatorio</span> : <span className="opt-badge soft">Opcional</span>}
                </div>
              </div>
            ))}
            <button
              className="btn sm"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => set('options', [...p.options, { id: uid(), name: '', type: 'single', required: true, max: 0, choices: [{ id: uid(), name: '', price: 0 }] }])}
            >
              <Plus /> {p.options.length ? 'Agregar otro grupo' : 'Agregar variantes (tamaño, extras…)'}
            </button>
          </div>
        </div>

        <div className="spread" style={{ marginTop: 8 }}>
          {!isNew ? (
            <button
              className="btn danger"
              onClick={async () => {
                if (!(await confirm({ title: `¿Eliminar “${product.name}”?`, text: 'Se borra de la tienda. Esto no se puede deshacer.', confirmLabel: 'Eliminar', danger: true }))) return;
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
              {busy ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </div>
      </div>
      <aside className="editor-preview">
        <LivePreview slug={slug} patch={patch} compact focusId={p.name.trim() ? p.id : undefined} />
      </aside>
      </div>
    </Modal>
  );
}

function CategoryManager({ categories, businessId, onClose, onChange }: { categories: Category[]; businessId: string; onClose: () => void; onChange: (c: Category[]) => void }) {
  const [name, setName] = useState('');
  const toast = useToast();
  const confirm = useConfirm();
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
            <Button size="sm" iconOnly onClick={() => swap(i, i - 1)} disabled={i === 0} aria-label="Subir">
              <ArrowUp />
            </Button>
            <Button size="sm" iconOnly onClick={() => swap(i, i + 1)} disabled={i === sorted.length - 1} aria-label="Bajar">
              <ArrowDown />
            </Button>
            <Switch checked={c.active} onChange={(v) => save({ ...c, active: v })} />
            <button
              className="btn sm icon danger"
              onClick={async () => {
                if (!(await confirm({ title: `¿Eliminar la categoría “${c.name}”?`, text: 'Sus productos no se borran: quedan en “Sin categoría”.', confirmLabel: 'Eliminar', danger: true }))) return;
                await api.deleteCategory(c.id);
                onChange(categories.filter((x) => x.id !== c.id));
              }}
            >
              <Trash2 />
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
          <input className="input grow" style={{ width: 'auto' }} placeholder="Nombre de la nueva categoría" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <button className="btn primary">Agregar</button>
        </form>
      </div>
    </Modal>
  );
}
