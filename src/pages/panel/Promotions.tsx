import { CalendarDays, Copy, Pencil, Percent, Plus, Receipt, Tag, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { api } from '../../api';
import { useConfirm } from '../../components/Confirm';
import { Help } from '../../components/Help';
import { PageHead } from '../../components/Layout';
import { LivePreview, WithPreview } from '../../components/LivePreview';
import { Button, EmptyState, Field, Modal, PageSkeleton, Segmented, Switch, useAsync, useToast } from '../../components/ui';
import { DAY_NAMES, PAYMENT_LABEL, money, promoBadge, promoLive, promoText, todayISO, uid } from '../../lib/domain';
import type { BusinessSettings, Category, PaymentMethodKey, Product, PromoKind, Promotion } from '../../lib/types';
import { PremiumOnly, usePanel } from './Panel';

const KINDS: { kind: PromoKind; title: string; example: string; icon: typeof Tag; preset: Partial<Promotion> }[] = [
  { kind: 'nxm', title: 'Lleva N, paga M', example: '2x1, 3x2', icon: Copy, preset: { buy: 2, pay: 1, name: '2x1' } },
  { kind: 'second', title: '2da unidad', example: '2da al 50 %', icon: Tag, preset: { percent: 50, name: '2da al 50 %' } },
  { kind: 'percent', title: '% en productos', example: '20 % off en bebidas', icon: Percent, preset: { percent: 20, name: '20 % de descuento' } },
  { kind: 'order', title: '% en todo el pedido', example: '10 % pagando en efectivo', icon: Receipt, preset: { percent: 10, payment: 'cash', name: '10 % pagando en efectivo' } },
];

const blank = (kind: PromoKind): Promotion => ({
  id: uid(),
  name: '',
  kind,
  active: true,
  percent: 10,
  buy: 2,
  pay: 1,
  productIds: [],
  categoryIds: [],
  minSubtotal: 0,
  payment: '',
  days: [],
  until: '',
  ...KINDS.find((k) => k.kind === kind)!.preset,
});

export default function Promotions() {
  const { business: b, setBusiness, premium, products } = usePanel();
  const cats = useAsync(() => api.listCategories(b.id), [b.id]);
  const toast = useToast();
  const confirm = useConfirm();
  const [edit, setEdit] = useState<Promotion | null>(null);
  const [pick, setPick] = useState(false);
  const promos = b.settings.promotions ?? [];

  const listPatch = useMemo(() => ({ business: { settings: b.settings } }), [b.settings]);
  if (!premium) return <PremiumOnly what="Las promociones" />;
  if (!products || !cats.data) return <PageSkeleton />;

  async function save(list: Promotion[], msg: string) {
    try {
      setBusiness(await api.updateBusiness(b.id, { settings: { ...b.settings, promotions: list } }));
      toast(msg);
      return true;
    } catch (e) {
      toast((e as Error).message, 'bad');
      return false;
    }
  }

  const scopeText = (p: Promotion) => {
    if (p.kind === 'order') return 'Todo el pedido';
    if (!p.productIds.length && !p.categoryIds.length) return 'Todos los productos';
    const names = [
      ...cats.data!.filter((c) => p.categoryIds.includes(c.id)).map((c) => `${c.name} (categoría)`),
      ...products.filter((x) => p.productIds.includes(x.id)).map((x) => x.name),
    ];
    return names.length > 3 ? `${names.slice(0, 3).join(', ')} y ${names.length - 3} más` : names.join(', ') || 'Ningún producto';
  };

  return (
    <>
      <PageHead
        title="Promociones"
        sub="Se aplican solas en el carrito, se muestran en tu tienda y figuran en el pedido de WhatsApp."
        actions={
          <Button variant="primary" onClick={() => setPick(true)}>
            <Plus /> Nueva promoción
          </Button>
        }
      />
      <WithPreview slug={b.slug} patch={listPatch}>
      {promos.length === 0 ? (
        <div className="card anim-in">
          <EmptyState
            icon={<Tag />}
            title="Todavía no tenés promociones"
            text="Armá un 2x1, una 2da unidad al 50 % o un descuento pagando en efectivo. Tus clientes lo ven en la tienda y el descuento se calcula solo."
            action={
              <Button variant="primary" onClick={() => setPick(true)}>
                <Plus /> Crear la primera
              </Button>
            }
          />
        </div>
      ) : (
        <div className="promo-list anim-in">
          {promos.map((p) => {
            const live = promoLive(p);
            const expired = !!p.until && p.until < todayISO();
            return (
              <div key={p.id} className={`promo-card ${p.active ? '' : 'off'}`}>
                <div className="promo-badge">{promoBadge(p)}</div>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="row nowrap" style={{ gap: 8 }}>
                    <strong className="truncate">{p.name}</strong>
                    {expired ? <span className="badge">Vencida</span> : live ? <span className="badge ok">Activa hoy</span> : p.active ? <span className="badge">Hoy no aplica</span> : <span className="badge">Pausada</span>}
                  </div>
                  <div className="small muted">{promoText(p)}</div>
                  <div className="xs muted">Aplica a: {scopeText(p)}</div>
                </div>
                <div className="row nowrap">
                  <Switch checked={p.active} onChange={(v) => save(promos.map((x) => (x.id === p.id ? { ...x, active: v } : x)), v ? 'Promoción activada' : 'Promoción pausada')} />
                  <Button iconOnly variant="ghost" aria-label={`Editar ${p.name}`} onClick={() => setEdit(p)}>
                    <Pencil />
                  </Button>
                  <Button
                    iconOnly
                    variant="ghost"
                    aria-label={`Eliminar ${p.name}`}
                    onClick={async () => {
                      if (await confirm({ title: `¿Eliminar “${p.name}”?`, text: 'Deja de aplicarse en la tienda. Los pedidos ya hechos no cambian.', confirmLabel: 'Eliminar', danger: true }))
                        save(promos.filter((x) => x.id !== p.id), 'Promoción eliminada');
                    }}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <p className="muted small" style={{ marginTop: 14 }}>
        Cada producto recibe la mejor promoción que le corresponda (no se suman dos en el mismo producto). Las de “todo el pedido” se aplican después, sobre lo que queda.
      </p>
      </WithPreview>

      {pick && (
        <Modal title="¿Qué promoción querés armar?" onClose={() => setPick(false)} wide>
          <div className="kind-grid">
            {KINDS.map((k) => (
              <button
                key={k.kind}
                className="kind-card"
                onClick={() => {
                  setPick(false);
                  setEdit(blank(k.kind));
                }}
              >
                <k.icon />
                <strong>{k.title}</strong>
                <span className="muted small">Ej: {k.example}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
      {edit && (
        <PromoEditor
          promo={edit}
          slug={b.slug}
          settings={b.settings}
          products={products}
          categories={cats.data}
          isNew={!promos.some((p) => p.id === edit.id)}
          onClose={() => setEdit(null)}
          onSave={async (p) => {
            const exists = promos.some((x) => x.id === p.id);
            if (await save(exists ? promos.map((x) => (x.id === p.id ? p : x)) : [...promos, p], exists ? 'Promoción guardada' : 'Promoción creada')) setEdit(null);
          }}
        />
      )}
    </>
  );
}

function PromoEditor({ promo, slug, settings, products, categories, isNew, onClose, onSave }: { promo: Promotion; slug: string; settings: BusinessSettings; products: Product[]; categories: Category[]; isNew: boolean; onClose: () => void; onSave: (p: Promotion) => void }) {
  const [p, setP] = useState(promo);
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();
  const set = (patch: Partial<Promotion>) => setP((x) => ({ ...x, ...patch }));
  const [scope, setScope] = useState<'all' | 'some'>(promo.productIds.length || promo.categoryIds.length ? 'some' : 'all');
  const dirty = JSON.stringify(p) !== JSON.stringify(promo) || isNew;
  const example = useMemo(() => exampleText(p, products), [p, products]);
  // En el teléfono se ve la promoción como quedaría (activa), junto con las demás.
  const patch = useMemo(() => {
    const draft = { ...p, active: true, name: p.name || 'Tu promoción', ...(scope === 'all' || p.kind === 'order' ? { productIds: [], categoryIds: [] } : {}) };
    const list = settings.promotions ?? [];
    return { business: { settings: { ...settings, promotions: list.some((x) => x.id === p.id) ? list.map((x) => (x.id === p.id ? draft : x)) : [...list, draft] } } };
  }, [p, scope, settings]);
  const focusId = p.kind !== 'order' ? (products.find((x) => p.productIds.includes(x.id) || (x.categoryId && p.categoryIds.includes(x.categoryId)))?.id ?? undefined) : undefined;

  const error =
    !p.name.trim()
      ? 'Poné un nombre (lo ve el cliente).'
      : p.kind === 'nxm' && !(p.buy >= 2 && p.pay >= 1 && p.pay < p.buy)
        ? 'En "lleva N, paga M", M tiene que ser menor que N.'
        : p.kind !== 'nxm' && !(p.percent > 0 && p.percent <= 100)
          ? 'El porcentaje va de 1 a 100.'
          : p.kind !== 'order' && scope === 'some' && !p.productIds.length && !p.categoryIds.length
            ? 'Elegí al menos un producto o categoría.'
            : '';

  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const int = (v: string, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));

  return (
    <Modal
      title={isNew ? 'Nueva promoción' : 'Editar promoción'}
      xwide
      onClose={onClose}
      canClose={() => (!dirty || isNew ? true : confirm({ title: 'Tenés cambios sin guardar', text: 'Si cerrás ahora, se pierden los cambios de esta promoción.', confirmLabel: 'Cerrar sin guardar', cancelLabel: 'Seguir editando', danger: true }))}
      footer={
        <div className="row nowrap" style={{ justifyContent: 'space-between', width: '100%' }}>
          <span className="small" style={{ color: 'var(--bad)' }}>{error}</span>
          <div className="row nowrap">
            <Button onClick={onClose}>Cancelar</Button>
            <Button
              variant="primary"
              disabled={!!error}
              loading={busy}
              onClick={async () => {
                setBusy(true);
                await onSave({ ...p, name: p.name.trim(), ...(scope === 'all' || p.kind === 'order' ? { productIds: [], categoryIds: [] } : {}) });
                setBusy(false);
              }}
            >
              Guardar cambios
            </Button>
          </div>
        </div>
      }
    >
      <div className="editor-split">
      <div className="stack">
        <Field label="Nombre (lo ve el cliente)">
          <input className="input" value={p.name} maxLength={50} onChange={(e) => set({ name: e.target.value })} placeholder="Ej: 2x1 en empanadas" autoFocus />
        </Field>

        {p.kind === 'nxm' ? (
          <div className="grid2">
            <Field label="Lleva">
              <input className="input" type="number" min={2} max={10} value={p.buy} onChange={(e) => set({ buy: int(e.target.value, 10) })} />
            </Field>
            <Field label="Paga">
              <input className="input" type="number" min={1} max={9} value={p.pay} onChange={(e) => set({ pay: int(e.target.value, 9) })} />
            </Field>
          </div>
        ) : (
          <Field label={p.kind === 'second' ? 'Descuento en la 2da unidad (%)' : 'Descuento (%)'} hint={p.kind === 'second' ? '100 % = la segunda es gratis.' : undefined}>
            <div className="money-input suffix" style={{ maxWidth: 200 }}>
              <input className="input" type="number" min={1} max={100} value={p.percent} onChange={(e) => set({ percent: int(e.target.value, 100) })} />
              <span>%</span>
            </div>
          </Field>
        )}

        {p.kind === 'order' ? (
          <div className="grid2">
            <Field label="Compra mínima (opcional)">
              <div className="money-input">
                <span>$</span>
                <input className="input" type="number" min={0} value={p.minSubtotal || ''} placeholder="0" onChange={(e) => set({ minSubtotal: int(e.target.value, 10000000) })} />
              </div>
            </Field>
            <Field label="Solo pagando con">
              <select className="input" value={p.payment} onChange={(e) => set({ payment: e.target.value as '' | PaymentMethodKey })}>
                <option value="">Cualquier medio de pago</option>
                {(Object.keys(PAYMENT_LABEL) as PaymentMethodKey[]).map((k) => (
                  <option key={k} value={k}>
                    {PAYMENT_LABEL[k]}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        ) : (
          <div className="stack" style={{ gap: 8 }}>
            <span className="label-text">
              ¿A qué productos? <Help>Si elegís una categoría, entran todos sus productos (también los que agregues después).</Help>
            </span>
            <Segmented
              value={scope}
              onChange={setScope}
              options={[
                { value: 'all', label: 'Todos los productos' },
                { value: 'some', label: 'Elegir productos o categorías' },
              ]}
            />
            {scope === 'some' && (
              <div className="pick-list">
                {categories.map((c) => (
                  <div key={c.id}>
                    <label className="pick cat">
                      <input type="checkbox" checked={p.categoryIds.includes(c.id)} onChange={() => set({ categoryIds: toggle(p.categoryIds, c.id) })} />
                      <span>Toda la categoría “{c.name}”</span>
                    </label>
                    {products
                      .filter((x) => x.categoryId === c.id)
                      .map((x) => (
                        <label key={x.id} className="pick">
                          <input type="checkbox" disabled={p.categoryIds.includes(c.id)} checked={p.categoryIds.includes(c.id) || p.productIds.includes(x.id)} onChange={() => set({ productIds: toggle(p.productIds, x.id) })} />
                          <span className="grow">{x.name}</span>
                          <span className="muted small">{money(x.price)}</span>
                        </label>
                      ))}
                  </div>
                ))}
                {products
                  .filter((x) => !x.categoryId || !categories.some((c) => c.id === x.categoryId))
                  .map((x) => (
                    <label key={x.id} className="pick">
                      <input type="checkbox" checked={p.productIds.includes(x.id)} onChange={() => set({ productIds: toggle(p.productIds, x.id) })} />
                      <span className="grow">{x.name}</span>
                      <span className="muted small">{money(x.price)}</span>
                    </label>
                  ))}
              </div>
            )}
          </div>
        )}

        <div className="stack" style={{ gap: 8 }}>
          <span className="label-text">
            <CalendarDays size={15} /> ¿Qué días? <span className="muted">(sin marcar = todos los días)</span>
          </span>
          <div className="day-chips">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button key={d} type="button" className={p.days.includes(d) ? 'on' : ''} aria-pressed={p.days.includes(d)} onClick={() => set({ days: p.days.includes(d) ? p.days.filter((x) => x !== d) : [...p.days, d] })}>
                {DAY_NAMES[d].slice(0, 3)}
              </button>
            ))}
          </div>
        </div>
        <Field label="Último día (opcional)">
          <input className="input" type="date" value={p.until} min={todayISO()} onChange={(e) => set({ until: e.target.value })} style={{ maxWidth: 220 }} />
        </Field>
        {example && !error && (
          <div className="alert ok">
            <Tag />
            <span>
              <strong>Así se ve:</strong> {example}
            </span>
          </div>
        )}
      </div>
      <aside className="editor-preview">
        <LivePreview slug={slug} patch={patch} compact focusId={focusId} />
      </aside>
      </div>
    </Modal>
  );
}

function exampleText(p: Promotion, products: Product[]): string {
  const prod = products.find((x) => p.productIds.includes(x.id) || (x.categoryId && p.categoryIds.includes(x.categoryId))) ?? products[0];
  const price = prod?.price ?? 10000;
  const name = prod?.name ?? 'un producto';
  if (p.kind === 'nxm') return `llevando ${p.buy} × ${name} (${money(price)} c/u) pagás ${money(price * p.pay)} en vez de ${money(price * p.buy)}.`;
  if (p.kind === 'second') return `2 × ${name}: ${money(price * 2)} − ${money(Math.floor((price * p.percent) / 100))} = ${money(price * 2 - Math.floor((price * p.percent) / 100))}.`;
  if (p.kind === 'percent') return `${name}: ${money(price)} → ${money(price - Math.floor((price * p.percent) / 100))}.`;
  const base = Math.max(p.minSubtotal, 20000);
  return `un pedido de ${money(base)}${p.payment ? ` pagado con ${PAYMENT_LABEL[p.payment].toLowerCase()}` : ''} queda en ${money(base - Math.floor((base * p.percent) / 100))}.`;
}
