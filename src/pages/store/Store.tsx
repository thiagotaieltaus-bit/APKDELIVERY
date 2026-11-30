import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api';
import { Field, Modal, Spinner, useAsync } from '../../components/ui';
import {
  DAY_NAMES,
  OrderError,
  PAYMENT_LABEL,
  hoursSummary,
  isOpenNow,
  money,
  orderWhatsAppText,
  priceOrder,
  trackingUrl,
  uid,
  validateCustomer,
  waLink,
} from '../../lib/domain';
import type { Business, Order, OrderInput, PaymentMethodKey, Product, PublicStore } from '../../lib/types';
import { themeStyle } from './theme';
import './store.css';

interface CartLine {
  key: string;
  productId: string;
  quantity: number;
  choices: string[];
  note: string;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* almacenamiento bloqueado: el carrito vive solo en memoria */
  }
}

function linePrice(p: Product | undefined, l: CartLine): number {
  if (!p) return 0;
  const extra = p.options.flatMap((g) => g.choices).filter((c) => l.choices.includes(c.id)).reduce((s, c) => s + c.price, 0);
  return (p.price + extra) * l.quantity;
}

export default function StorePage() {
  const { slug = '' } = useParams();
  const { data, loading, error } = useAsync(() => api.getStore(slug), [slug]);

  useEffect(() => {
    if (data?.business) document.title = data.business.name;
  }, [data]);

  if (loading) return <Spinner />;
  if (error) return <div className="unavailable card">No pudimos cargar la tienda. {error}</div>;
  if (!data)
    return (
      <div className="unavailable">
        <h1>Tienda no encontrada</h1>
        <p className="muted">Revisá que el link esté bien escrito.</p>
        <Link to="/">Ir al inicio</Link>
      </div>
    );
  if (data.state === 'suspended' || data.state === 'cancelled')
    return (
      <div className="store" style={themeStyle(data.business.theme)}>
        <div className="unavailable card">
          <h1>{data.business.name}</h1>
          <p className="muted">Esta tienda está temporalmente no disponible.</p>
        </div>
      </div>
    );
  return <StoreView store={data} />;
}

function StoreView({ store }: { store: PublicStore }) {
  const { business: b, categories, products } = store;
  const cartKey = `pp_cart_${b.slug}`;
  const [cart, setCart] = useState<CartLine[]>(() => readJson(cartKey, []));
  const [open, setOpen] = useState<Product | null>(null);
  const [showCart, setShowCart] = useState(false);
  const [showHours, setShowHours] = useState(false);
  const [done, setDone] = useState<{ order: Order; premium: boolean } | null>(() => {
    try {
      // La confirmación sobrevive si el celular recarga la página al volver de WhatsApp (hasta 30 min).
      const v = JSON.parse(sessionStorage.getItem(`pp_last_${b.slug}`) ?? 'null');
      return v && Date.now() - v.at < 30 * 60000 ? v : null;
    } catch {
      return null;
    }
  });
  const [activeCat, setActiveCat] = useState<string>('');
  const isOpen = isOpenNow(b.settings);

  useEffect(() => writeJson(cartKey, cart), [cart, cartKey]);

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  // Saca del carrito lo que ya no existe o quedó sin stock.
  useEffect(() => {
    setCart((c) => c.filter((l) => byId.get(l.productId)?.inStock));
  }, [byId]);

  const sections = useMemo(() => {
    const list = categories
      .map((c) => ({ id: c.id, name: c.name, items: products.filter((p) => p.categoryId === c.id) }))
      .filter((s) => s.items.length);
    const orphan = products.filter((p) => !p.categoryId || !categories.some((c) => c.id === p.categoryId));
    if (orphan.length) list.push({ id: 'otros', name: 'Otros', items: orphan });
    return list;
  }, [categories, products]);

  const count = cart.reduce((s, l) => s + l.quantity, 0);
  const subtotal = cart.reduce((s, l) => s + linePrice(byId.get(l.productId), l), 0);

  if (done)
    return (
      <div className="store" style={themeStyle(b.theme)}>
        <Done
          business={b}
          order={done.order}
          premium={done.premium}
          onBack={() => {
            sessionStorage.removeItem(`pp_last_${b.slug}`);
            setDone(null);
          }}
        />
      </div>
    );

  return (
    <div className="store" style={themeStyle(b.theme)}>
      <div className="store-cover" style={b.coverUrl ? { backgroundImage: `url(${b.coverUrl})` } : undefined} />
      <div className="store-wrap">
        <div className="store-head">
          {b.logoUrl ? <img className="store-logo" src={b.logoUrl} alt={`Logo de ${b.name}`} /> : <div className="store-logo">{b.name.slice(0, 1)}</div>}
          <div className="store-title">
            <h1>{b.name}</h1>
          </div>
        </div>
        {b.tagline && <p className="muted" style={{ margin: '10px 0 0' }}>{b.tagline}</p>}
        <div className="store-info">
          <span className={`badge ${isOpen ? 'ok' : 'bad'}`}>{isOpen ? 'Abierto' : 'Cerrado'}</span>
          {b.settings.useHours && <button onClick={() => setShowHours(true)}>Ver horarios</button>}
          {b.address && <span>📍 {b.address}</span>}
          {b.settings.delivery.enabled && <span>🛵 Envío{b.settings.delivery.zones.length ? ' por zonas' : b.settings.delivery.fee ? ` ${money(b.settings.delivery.fee)}` : ' sin cargo'}</span>}
          {b.settings.delivery.pickup && <span>🏪 Retiro en el local</span>}
          {b.instagram && (
            <a href={`https://instagram.com/${b.instagram.replace('@', '')}`} target="_blank" rel="noreferrer">
              @{b.instagram.replace('@', '')}
            </a>
          )}
        </div>
        {!isOpen && (
          <div className="alert warn" style={{ marginTop: 10 }}>
            Ahora estamos cerrados. Podés mirar el {b.settings.labels.catalog.toLowerCase()} y pedir cuando abramos.
          </div>
        )}

        {sections.length > 1 && (
          <nav className="store-cats" aria-label="Categorías">
            {sections.map((s) => (
              <button
                key={s.id}
                className={activeCat === s.id ? 'on' : ''}
                onClick={() => {
                  setActiveCat(s.id);
                  document.getElementById(`cat-${s.id}`)?.scrollIntoView({ behavior: 'smooth' });
                }}
              >
                {s.name}
              </button>
            ))}
          </nav>
        )}

        {sections.length === 0 && <div className="empty">Todavía no hay productos cargados.</div>}
        {sections.map((s) => (
          <section key={s.id} id={`cat-${s.id}`} className="store-section">
            <h2>{s.name}</h2>
            <div className={b.theme.cardStyle === 'list' ? 'p-list' : 'p-grid'}>
              {s.items.map((p) => (
                <button key={p.id} className="p-card" onClick={() => setOpen(p)} disabled={!p.inStock}>
                  <div className="img">{p.imageUrl ? <img src={p.imageUrl} alt="" loading="lazy" /> : p.name.slice(0, 1)}</div>
                  <div className="body">
                    <div className="name">{p.name}</div>
                    {p.description && <div className="desc">{p.description}</div>}
                    <div className="price">{p.inStock ? <>{p.options.some((g) => g.choices.some((c) => c.price !== 0)) ? 'Desde ' : ''}{money(p.price + minDelta(p))}</> : <span className="badge bad">Sin stock</span>}</div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        ))}
        <p className="muted small" style={{ textAlign: 'center', marginTop: 30 }}>
          Pedidos online por <Link to="/">nuestra plataforma</Link>
        </p>
      </div>

      {count > 0 && (
        <div className="cart-bar">
          <button className="btn primary" onClick={() => setShowCart(true)}>
            <span>Ver pedido · {count}</span>
            <span>{money(subtotal)}</span>
          </button>
        </div>
      )}

      {open && (
        <ProductModal
          product={open}
          canAdd={isOpen}
          onClose={() => setOpen(null)}
          onAdd={(line) => {
            setCart((c) => [...c, line]);
            setOpen(null);
          }}
        />
      )}
      {showCart && (
        <CheckoutModal
          store={store}
          cart={cart}
          isOpen={isOpen}
          setCart={setCart}
          onClose={() => setShowCart(false)}
          onDone={(res) => {
            setCart([]);
            setShowCart(false);
            try {
              sessionStorage.setItem(`pp_last_${b.slug}`, JSON.stringify({ ...res, at: Date.now() }));
            } catch {
              /* noop */
            }
            setDone(res);
            window.scrollTo(0, 0);
            // Intento abrir WhatsApp directo; si el navegador lo bloquea, queda el botón.
            window.open(waLink(b.whatsapp, orderWhatsAppText(b, res.order, res.premium)), '_blank');
          }}
        />
      )}
      {showHours && (
        <Modal title="Horarios" onClose={() => setShowHours(false)}>
          <table>
            <tbody>
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <tr key={d}>
                  <td>{DAY_NAMES[d]}</td>
                  <td className="num">{hoursSummary(b.settings, d)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Modal>
      )}
    </div>
  );
}

function minDelta(p: Product): number {
  // Precio "desde": suma el mínimo de cada grupo obligatorio.
  return p.options.filter((g) => g.required && g.choices.length).reduce((s, g) => s + Math.min(...g.choices.map((c) => c.price)), 0);
}

function ProductModal({ product: p, canAdd, onClose, onAdd }: { product: Product; canAdd: boolean; onClose: () => void; onAdd: (l: CartLine) => void }) {
  const [choices, setChoices] = useState<string[]>(() => p.options.filter((g) => g.type === 'single' && g.required && g.choices[0]).map((g) => g.choices[0].id));
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const line: CartLine = { key: uid(), productId: p.id, quantity: qty, choices, note };
  const total = linePrice(p, line);

  return (
    <Modal title={p.name} onClose={onClose}>
      {p.imageUrl && <img src={p.imageUrl} alt="" style={{ borderRadius: 12, marginBottom: 10, maxHeight: 260, width: '100%', objectFit: 'cover' }} />}
      {p.description && <p className="muted">{p.description}</p>}
      {p.options.map((g) => {
        const picked = g.choices.filter((c) => choices.includes(c.id)).length;
        return (
          <div key={g.id} className="opt-group">
            <div className="title">
              <span>{g.name}</span>
              <span className="badge">{g.required ? 'Obligatorio' : g.type === 'multi' && g.max ? `Hasta ${g.max}` : 'Opcional'}</span>
            </div>
            {g.choices.map((c) => {
              const checked = choices.includes(c.id);
              return (
                <label key={c.id} className="opt">
                  <span className="row">
                    <input
                      type={g.type === 'single' ? 'radio' : 'checkbox'}
                      name={g.id}
                      checked={checked}
                      disabled={g.type === 'multi' && !checked && g.max > 0 && picked >= g.max}
                      onChange={() => {
                        setErr('');
                        setChoices((s) => {
                          if (g.type === 'single') return [...s.filter((x) => !g.choices.some((cc) => cc.id === x)), c.id];
                          return checked ? s.filter((x) => x !== c.id) : [...s, c.id];
                        });
                      }}
                    />
                    {c.name}
                  </span>
                  {c.price !== 0 && <span className="muted">{c.price > 0 ? '+' : '−'}{money(Math.abs(c.price))}</span>}
                </label>
              );
            })}
          </div>
        );
      })}
      <div className="opt-group">
        <Field label="Aclaraciones (opcional)">
          <input className="input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Ej: sin cebolla" />
        </Field>
      </div>
      {err && <div className="alert bad">{err}</div>}
      <div className="spread" style={{ marginTop: 12 }}>
        <div className="qty">
          <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Menos">
            −
          </button>
          <span>{qty}</span>
          <button onClick={() => setQty((q) => Math.min(99, q + 1))} aria-label="Más">
            +
          </button>
        </div>
        <button
          className="btn primary grow"
          disabled={!canAdd}
          onClick={() => {
            const missing = p.options.find((g) => g.required && !g.choices.some((c) => choices.includes(c.id)));
            if (missing) return setErr(`Elegí ${missing.name.toLowerCase()}.`);
            onAdd(line);
          }}
        >
          {canAdd ? `Agregar ${money(total)}` : 'Cerrado ahora'}
        </button>
      </div>
    </Modal>
  );
}

interface Customer {
  customerName: string;
  phone: string;
  address: string;
}

function CheckoutModal({
  store,
  cart,
  isOpen,
  setCart,
  onClose,
  onDone,
}: {
  store: PublicStore;
  cart: CartLine[];
  isOpen: boolean;
  setCart: (f: (c: CartLine[]) => CartLine[]) => void;
  onClose: () => void;
  onDone: (r: { order: Order; premium: boolean }) => void;
}) {
  const { business: b, products } = store;
  const s = b.settings;
  const saved = readJson<Customer>('pp_customer', { customerName: '', phone: '', address: '' });
  const payments = (Object.keys(PAYMENT_LABEL) as PaymentMethodKey[]).filter((k) => s.paymentMethods[k]);
  const [form, setForm] = useState<Omit<OrderInput, 'items'>>({
    customerName: saved.customerName,
    phone: saved.phone,
    fulfillment: s.delivery.enabled ? 'delivery' : 'pickup',
    address: saved.address,
    zoneId: s.delivery.zones[0]?.id ?? '',
    timeSlot: s.orderFields.timeSlot !== 'off' ? (s.timeSlots[0] ?? '') : '',
    paymentMethod: payments[0] ?? 'cash',
    notes: '',
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const byId = new Map(products.map((p) => [p.id, p]));
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const input: OrderInput = { ...form, items: cart.map((l) => ({ productId: l.productId, quantity: l.quantity, choices: l.choices, note: l.note })) };
  let preview: ReturnType<typeof priceOrder> | null = null;
  let previewErr = '';
  try {
    preview = priceOrder(products, s, input);
  } catch (e) {
    previewErr = (e as Error).message;
  }

  async function submit() {
    setErr('');
    try {
      validateCustomer(s, input);
      priceOrder(products, s, input);
    } catch (e) {
      return setErr((e as Error).message);
    }
    setBusy(true);
    try {
      writeJson('pp_customer', { customerName: form.customerName, phone: form.phone, address: form.address });
      const res = await api.createOrder(b.slug, input);
      onDone(res);
    } catch (e) {
      setErr(e instanceof OrderError || e instanceof Error ? e.message : 'No se pudo enviar el pedido.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Tu pedido" onClose={onClose}>
      {cart.map((l) => {
        const p = byId.get(l.productId);
        if (!p) return null;
        const chosen = p.options.flatMap((g) => g.choices).filter((c) => l.choices.includes(c.id));
        return (
          <div key={l.key} className="cart-line">
            <div className="grow">
              <div style={{ fontWeight: 700 }}>{p.name}</div>
              {chosen.length > 0 && <div className="muted small">{chosen.map((c) => c.name).join(', ')}</div>}
              {l.note && <div className="muted small">Nota: {l.note}</div>}
              <div className="qty" style={{ marginTop: 6 }}>
                <button onClick={() => setCart((c) => c.flatMap((x) => (x.key === l.key ? (x.quantity > 1 ? [{ ...x, quantity: x.quantity - 1 }] : []) : [x])))} aria-label="Menos">
                  −
                </button>
                <span>{l.quantity}</span>
                <button onClick={() => setCart((c) => c.map((x) => (x.key === l.key ? { ...x, quantity: Math.min(99, x.quantity + 1) } : x)))} aria-label="Más">
                  +
                </button>
              </div>
            </div>
            <strong>{money(linePrice(p, l))}</strong>
          </div>
        );
      })}
      {cart.length === 0 && <div className="empty">El carrito está vacío.</div>}

      {cart.length > 0 && (
        <div className="stack" style={{ marginTop: 14 }}>
          {s.delivery.enabled && s.delivery.pickup && (
            <div className="seg">
              <button className={form.fulfillment === 'delivery' ? 'on' : ''} onClick={() => set('fulfillment', 'delivery')}>
                🛵 Envío
              </button>
              <button className={form.fulfillment === 'pickup' ? 'on' : ''} onClick={() => set('fulfillment', 'pickup')}>
                🏪 Retiro
              </button>
            </div>
          )}
          <Field label="Nombre">
            <input className="input" autoComplete="name" value={form.customerName} onChange={(e) => set('customerName', e.target.value)} />
          </Field>
          <Field label="Teléfono (WhatsApp)">
            <input className="input" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="11 2345 6789" />
          </Field>
          {form.fulfillment === 'delivery' && (
            <>
              {s.delivery.zones.length > 0 && (
                <Field label="Zona de envío">
                  <select className="input" value={form.zoneId} onChange={(e) => set('zoneId', e.target.value)}>
                    {s.delivery.zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name} — {money(z.fee)}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label="Dirección">
                <input className="input" autoComplete="street-address" value={form.address} onChange={(e) => set('address', e.target.value)} placeholder="Calle, número, piso" />
              </Field>
            </>
          )}
          {s.orderFields.timeSlot !== 'off' && s.timeSlots.length > 0 && (
            <Field label={`Horario${s.orderFields.timeSlot === 'optional' ? ' (opcional)' : ''}`}>
              <select className="input" value={form.timeSlot} onChange={(e) => set('timeSlot', e.target.value)}>
                {s.orderFields.timeSlot === 'optional' && <option value="">Sin preferencia</option>}
                {s.timeSlots.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Medio de pago">
            <select className="input" value={form.paymentMethod} onChange={(e) => set('paymentMethod', e.target.value as PaymentMethodKey)}>
              {payments.map((k) => (
                <option key={k} value={k}>
                  {PAYMENT_LABEL[k]}
                </option>
              ))}
            </select>
          </Field>
          {form.paymentMethod === 'transfer' && s.transferAlias && (
            <div className="alert">
              Alias para transferir: <strong>{s.transferAlias}</strong>
            </div>
          )}
          {s.orderFields.notes !== 'off' && (
            <Field label={`Notas${s.orderFields.notes === 'optional' ? ' (opcional)' : ''}`}>
              <textarea className="input" value={form.notes} maxLength={500} onChange={(e) => set('notes', e.target.value)} placeholder="Timbre, referencias, cambio…" />
            </Field>
          )}
          <div className="totals card" style={{ boxShadow: 'none' }}>
            {preview ? (
              <>
                <div>
                  <span>Subtotal</span>
                  <span>{money(preview.subtotal)}</span>
                </div>
                {form.fulfillment === 'delivery' && (
                  <div>
                    <span>Envío</span>
                    <span>{preview.deliveryFee ? money(preview.deliveryFee) : 'Sin cargo'}</span>
                  </div>
                )}
                <div className="big">
                  <span>Total</span>
                  <span>{money(preview.total)}</span>
                </div>
              </>
            ) : (
              <span className="muted">{previewErr}</span>
            )}
          </div>
          {err && <div className="alert bad">{err}</div>}
          <button className="btn primary block" style={{ minHeight: 50 }} disabled={busy || !isOpen} onClick={submit}>
            {!isOpen ? 'Cerrado ahora' : busy ? 'Enviando…' : `${s.labels.cta} por WhatsApp`}
          </button>
          <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
            Se abrirá WhatsApp con tu pedido listo para enviar.
          </p>
        </div>
      )}
    </Modal>
  );
}

function Done({ business: b, order, premium, onBack }: { business: Business; order: Order; premium: boolean; onBack: () => void }) {
  const link = waLink(b.whatsapp, orderWhatsAppText(b, order, premium));
  return (
    <div className="unavailable card stack">
      <div style={{ fontSize: 44 }}>✅</div>
      <h1>Pedido #{order.number} registrado</h1>
      <p className="muted">
        Último paso: <strong>enviá el mensaje por WhatsApp</strong> para que {b.name} lo reciba.
      </p>
      <a className="btn wa block" style={{ minHeight: 52 }} href={link} target="_blank" rel="noreferrer">
        Enviar pedido por WhatsApp
      </a>
      {premium && (
        <a className="btn block" href={trackingUrl(b.slug, order.trackingToken)}>
          Seguir mi pedido
        </a>
      )}
      <button className="btn ghost" onClick={onBack}>
        Volver a la tienda
      </button>
    </div>
  );
}
