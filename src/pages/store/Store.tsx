import {
  ArrowLeft,
  ChevronRight,
  CalendarDays,
  Banknote,
  Bike,
  Check,
  Clock,
  Copy,
  CreditCard,
  Instagram,
  Landmark,
  MapPin,
  MessageCircle,
  Minus,
  PackageSearch,
  Plus,
  Search,
  ShoppingBag,
  Tag,
  Store as StoreIcon,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api';
import { bookingDays, bookingOf, durationLabel, freeSlots, isBooking, localToISO, serviceMinutes, weekdayOf } from '../../lib/booking';
import { SuccessCheck } from '../../components/Illustrations';
import { WhatsAppIcon } from '../../components/WhatsApp';
import { Button, Field, Modal, useAsync } from '../../components/ui';
import {
  DAY_NAMES,
  addDays,
  todayISO,
  turnoLabel,
  PAYMENT_HINT,
  applyPromotions,
  available,
  instagramUrl,
  instagramUser,
  promoAppliesTo,
  promoBadge,
  promoLive,
  promoText,
  stockLeft,
  PAYMENT_LABEL,
  hoursSummary,
  closureToday,
  formatDayMonth,
  isOpenNow,
  upcomingClosures,
  money,
  nextOpenLabel,
  orderWhatsAppText,
  priceOrder,
  trackingUrl,
  uid,
  validateCustomer,
  waLink,
  normalizePhone,
  prettyPhone,
  isMobile,
  waAppLink,
  HEADER_DEFAULTS,
} from '../../lib/domain';
import type { Business, BusinessSettings, Category, Order, OrderInput, OrderItem, PaymentMethodKey, Product, Promotion, PublicStore } from '../../lib/types';

/** Cambios sin guardar que manda el panel para la vista previa en vivo. */
export interface PreviewPatch {
  business?: Partial<Business>;
  products?: Product[];
  categories?: Category[];
}
export const PREVIEW_MSG = 'geskko-preview';
import { themeClass, themeStyle } from './theme';
import './store.css';

interface CartLine {
  key: string;
  productId: string;
  quantity: number;
  choices: string[];
  note: string;
}

/** Promos de producto vigentes (Premium) y la que se muestra en cada producto. */
function livePromos(store: PublicStore): Promotion[] {
  return store.premium ? (store.business.settings.promotions ?? []).filter((x) => promoLive(x)) : [];
}
function productPromo(promos: Promotion[], p: Product): Promotion | null {
  return promos.find((x) => promoAppliesTo(x, p)) ?? null;
}
/** Líneas del carrito como ítems de pedido (mismo precio que calcula priceOrder). */
function cartItems(cart: CartLine[], byId: Map<string, Product>): OrderItem[] {
  return cart.flatMap((l) => {
    const p = byId.get(l.productId);
    if (!p) return [];
    const unit = linePrice(p, { choices: l.choices, quantity: 1 });
    return [{ productId: p.id, name: p.name, quantity: l.quantity, unitPrice: unit, choices: [], lineTotal: unit * l.quantity, note: '' }];
  });
}

/** Precio con la promo de porcentaje aplicada (para tachar el precio original). */
function promoPrice(promo: Promotion | null, price: number): number | null {
  return promo?.kind === 'percent' ? price - Math.floor((price * promo.percent) / 100) : null;
}

const PAY_ICON: Record<PaymentMethodKey, typeof Banknote> = { cash: Banknote, transfer: Landmark, mercadopago: Wallet, card: CreditCard };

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

function linePrice(p: Product | undefined, l: Pick<CartLine, 'choices' | 'quantity'>): number {
  if (!p) return 0;
  const extra = p.options
    .flatMap((g) => g.choices)
    .filter((c) => l.choices.includes(c.id))
    .reduce((s, c) => s + c.price, 0);
  return (p.price + extra) * l.quantity;
}

function minDelta(p: Product): number {
  return p.options.filter((g) => g.required && g.choices.length).reduce((s, g) => s + Math.min(...g.choices.map((c) => c.price)), 0);
}

export default function StorePage() {
  const { slug = '' } = useParams();
  const { data: raw, loading, error } = useAsync(() => api.getStore(slug), [slug]);
  const preview = new URLSearchParams(location.search).has('preview');
  const [patch, setPatch] = useState<PreviewPatch | null>(null);

  // Vista previa: el panel manda los cambios sin guardar y se ven al instante.
  useEffect(() => {
    if (!preview) return;
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.data?.type !== PREVIEW_MSG) return;
      setPatch(e.data.patch as PreviewPatch);
    };
    window.addEventListener('message', on);
    window.parent?.postMessage({ type: `${PREVIEW_MSG}-ready` }, location.origin);
    return () => window.removeEventListener('message', on);
  }, [preview]);

  const data = useMemo<PublicStore | null | undefined>(() => {
    if (!raw || !patch) return raw;
    const pb = patch.business ?? {};
    return {
      ...raw,
      business: { ...raw.business, ...pb, theme: { ...raw.business.theme, ...pb.theme }, settings: pb.settings ?? raw.business.settings },
      products: patch.products ? patch.products.filter((p) => p.active) : raw.products,
      categories: patch.categories ? patch.categories.filter((c) => c.active) : raw.categories,
    };
  }, [raw, patch]);

  useEffect(() => {
    if (!data?.business || preview) return;
    document.title = data.business.name;
    // La barra del navegador con el color de la tienda (y no la del modo oscuro del teléfono).
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const prev = meta?.content;
    if (meta && data.business.theme.primary) meta.content = data.business.theme.primary;
    return () => {
      if (meta && prev) meta.content = prev;
    };
  }, [data, preview]);

  if (loading) return <StoreSkeleton />;
  if (error)
    return (
      <div className="unavailable card">
        <h2>No pudimos cargar la tienda</h2>
        <p className="muted">{error}</p>
        <Button variant="primary" onClick={() => location.reload()}>
          Reintentar
        </Button>
      </div>
    );
  if (!data)
    return (
      <div className="unavailable anim-in">
        <div className="icon-tile tone-slate" style={{ margin: '0 auto 1rem', width: 56, height: 56 }}>
          <PackageSearch />
        </div>
        <h1>Tienda no encontrada</h1>
        <p className="muted">Revisá que el link esté bien escrito.</p>
        <Link className="btn" to="/">
          Ir al inicio
        </Link>
      </div>
    );
  if (data.state === 'suspended' || data.state === 'cancelled')
    return (
      <div className={themeClass(data.business.theme)} style={themeStyle(data.business.theme)}>
        <div className="unavailable card anim-pop">
          {data.business.logoUrl ? <img className="store-logo" style={{ margin: '0 auto 1rem' }} src={data.business.logoUrl} alt="" /> : <div className="store-logo" style={{ margin: '0 auto 1rem' }}>{data.business.name.slice(0, 1)}</div>}
          <h1>{data.business.name}</h1>
          <p className="muted" style={{ margin: 0 }}>
            Esta tienda está temporalmente no disponible.
          </p>
        </div>
      </div>
    );
  return <StoreView store={data} preview={preview} />;
}

/** Datos de la cabecera: solo los que el comercio dejó prendidos en "Horarios y datos". */
function StoreInfo({ business: b, show, booking, igUrl, onHours }: { business: Business; show: typeof HEADER_DEFAULTS; booking: boolean; igUrl: string; onHours: () => void }) {
  const [copied, setCopied] = useState(false);
  const s = b.settings;
  const wa = normalizePhone(b.whatsapp);
  const alias = s.paymentMethods.transfer ? (s.transferAlias ?? '').trim() : '';
  const chips: React.ReactNode[] = [];
  if (show.hours && s.useHours)
    chips.push(
      <button key="hours" className="store-chip" onClick={onHours}>
        <Clock /> Horarios
      </button>,
    );
  if (!booking && show.delivery && s.delivery.enabled)
    chips.push(
      <span key="delivery" className="store-chip">
        <Bike /> Envío{s.delivery.zones.length ? ' por zonas' : s.delivery.fee ? ` ${money(s.delivery.fee)}` : ' sin cargo'}
      </span>,
    );
  if (!booking && show.pickup && s.delivery.pickup)
    chips.push(
      <span key="pickup" className="store-chip">
        <StoreIcon /> Retiro en el local
      </span>,
    );
  if (show.address && b.address.trim())
    chips.push(
      <a key="address" className="store-chip" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.address)}`} target="_blank" rel="noreferrer">
        <MapPin /> {b.address}
      </a>,
    );
  if (show.whatsapp && wa.ok)
    chips.push(
      <a key="wa" className="store-chip" href={waLink(b.whatsapp, `Hola ${b.name}! `)} target="_blank" rel="noreferrer">
        <WhatsAppIcon size={14} /> {prettyPhone(b.whatsapp)}
      </a>,
    );
  if (show.alias && alias)
    chips.push(
      <button
        key="alias"
        className="store-chip"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(alias);
          } catch {
            /* sin portapapeles */
          }
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }}
        title="Copiar alias"
      >
        <Landmark /> {copied ? 'Alias copiado ✓' : `Alias: ${alias}`}
      </button>,
    );
  if (show.instagram && igUrl)
    chips.push(
      <a key="ig" className="store-chip ig" href={igUrl} target="_blank" rel="noreferrer" aria-label={`Instagram de ${b.name}`}>
        <Instagram /> @{instagramUser(b.instagram)}
      </a>,
    );
  if (!chips.length) return null;
  return <div className="store-chips">{chips}</div>;
}

function StoreSkeleton() {
  return (
    <div className="store">
      <div className="hero skeleton" style={{ borderRadius: 0 }} />
      <div className="store-wrap">
        <div className="store-card" style={{ animation: 'none' }}>
          <div className="skeleton" style={{ width: 84, height: 84, borderRadius: 22, marginTop: -44 }} />
          <div className="grow stack" style={{ gap: 8 }}>
            <div className="skeleton" style={{ height: 24, width: '55%' }} />
            <div className="skeleton" style={{ height: 14, width: '80%' }} />
          </div>
        </div>
        <div className="p-grid" style={{ marginTop: 24 }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ aspectRatio: '4/5', borderRadius: 18 }} />
          ))}
        </div>
      </div>
    </div>
  );
}

function StoreView({ store, preview = false }: { store: PublicStore; preview?: boolean }) {
  const { business: b, categories, products } = store;
  const cartKey = `pp_cart_${b.slug}${preview ? '_preview' : ''}`;
  const [cart, setCart] = useState<CartLine[]>(() => readJson(cartKey, []));
  const [open, setOpen] = useState<Product | null>(null);
  const [showCart, setShowCart] = useState(false);
  const [showHours, setShowHours] = useState(false);
  const [q, setQ] = useState('');
    const [bump, setBump] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [done, setDone] = useState<{ order: Order; premium: boolean } | null>(() => {
    if (preview) return null;
    try {
      const v = JSON.parse(sessionStorage.getItem(`pp_last_${b.slug}`) ?? 'null');
      return v && Date.now() - v.at < 30 * 60000 ? v : null;
    } catch {
      return null;
    }
  });
  const [activeCat, setActiveCat] = useState('');
  const navRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const spyLock = useRef(0);
  const ready = normalizePhone(b.whatsapp).ok; // sin WhatsApp no hay a dónde mandar el pedido
  const booking = isBooking(b.settings);
  // Con turnos se reserva para otro momento: se puede reservar aunque ahora esté cerrado.
  const isOpen = (booking || isOpenNow(b.settings)) && ready;
  const closure = closureToday(b.settings);
  const nextOpen = isOpen ? null : nextOpenLabel(b.settings);
  const premium = store.premium;
  const promos = useMemo(() => livePromos(store), [store]);
  const avail = (p: Product) => available(p, premium);
  const igUrl = instagramUrl(b.instagram);
  const show = { ...HEADER_DEFAULTS, ...b.settings.header };
  const loc = useLocation();
  const navigate = useNavigate();
  // Llegó desde Geskko (por ejemplo, "Probar la tienda de ejemplo"): botón para volver.
  const fromGeskko = !preview && (loc.state as { from?: string } | null)?.from === 'geskko';
  const [emptyCart, setEmptyCart] = useState(false);

  // Vista previa del panel: mostrar el producto que se está editando.
  useEffect(() => {
    if (!preview) return;
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.data?.type !== `${PREVIEW_MSG}-focus`) return;
      const el = document.querySelector<HTMLElement>(`[data-pid="${e.data.id}"]`);
      if (!el) return;
      // Solo se mueve la tienda (scrollIntoView movería también la pantalla del panel)
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - window.innerHeight / 2 + el.offsetHeight / 2, behavior: 'smooth' });
      el.classList.remove('focus-flash');
      void el.offsetWidth;
      el.classList.add('focus-flash');
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, [preview]);

  useEffect(() => writeJson(cartKey, cart), [cart, cartKey]);

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  useEffect(() => {
    setCart((c) => c.filter((l) => {
      const p = byId.get(l.productId);
      return p && available(p, store.premium);
    }));
  }, [byId, store.premium]);

  const sections = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (term) {
      const items = products.filter((p) => `${p.name} ${p.description}`.toLowerCase().includes(term));
      return [{ id: 'buscar', name: `Resultados para “${q.trim()}”`, items }];
    }
    const list = categories.map((c) => ({ id: c.id, name: c.name, items: products.filter((p) => p.categoryId === c.id) })).filter((s) => s.items.length);
    const orphan = products.filter((p) => !p.categoryId || !categories.some((c) => c.id === p.categoryId));
    if (orphan.length) list.push({ id: 'otros', name: 'Otros', items: orphan });
    return list;
  }, [categories, products, q]);

  // Barra fija con sombra al bajar + categoría activa según el scroll.
  useEffect(() => {
    const onScroll = () => setStuck((navRef.current?.getBoundingClientRect().top ?? 1) <= 0);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    const io = new IntersectionObserver(
      (entries) => {
        if (Date.now() < spyLock.current) return;
        const vis = entries.filter((e) => e.isIntersecting).sort((a, c) => a.boundingClientRect.top - c.boundingClientRect.top)[0];
        if (vis) setActiveCat(vis.target.id.replace('cat-', ''));
      },
      { rootMargin: '-130px 0px -50% 0px' },
    );
    document.querySelectorAll('.store-section').forEach((el) => io.observe(el));
    return () => {
      window.removeEventListener('scroll', onScroll);
      io.disconnect();
    };
  }, [sections]);

  useEffect(() => {
    const box = tabsRef.current;
    const tab = box?.querySelector<HTMLButtonElement>(`[data-cat="${activeCat}"]`);
    if (box && tab) box.scrollTo({ left: tab.offsetLeft - box.clientWidth / 2 + tab.clientWidth / 2, behavior: 'smooth' });
  }, [activeCat]);

  const qtyByProduct = useMemo(() => {
    const m = new Map<string, number>();
    cart.forEach((l) => m.set(l.productId, (m.get(l.productId) ?? 0) + l.quantity));
    return m;
  }, [cart]);
  const count = cart.reduce((s, l) => s + l.quantity, 0);
  const subtotal = cart.reduce((s, l) => s + linePrice(byId.get(l.productId), l), 0);
  const cartDiscount = premium ? applyPromotions(cartItems(cart, byId), products, promos.filter((x) => x.kind !== 'order'), 'cash').discount : 0;

  if (done)
    return (
      <div className={themeClass(b.theme)} style={themeStyle(b.theme)}>
        <Done
          business={b}
          order={done.order}
          premium={done.premium}
          onBack={() => {
            try {
              sessionStorage.removeItem(`pp_last_${b.slug}`);
            } catch {
              /* noop */
            }
            setDone(null);
          }}
        />
      </div>
    );

  function goTo(id: string) {
    setActiveCat(id);
    spyLock.current = Date.now() + 800;
    const el = document.getElementById(`cat-${id}`);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - (navRef.current?.offsetHeight ?? 72) - 6, behavior: 'smooth' });
  }

  return (
    <div className={themeClass(b.theme)} style={themeStyle(b.theme)}>
      <div className="hero">{b.coverUrl && <div className="img" style={{ backgroundImage: `url("${b.coverUrl}")` }} />}</div>
      {fromGeskko && (
        <button className="store-back" onClick={() => navigate(-1)}>
          <ArrowLeft /> Volver a Geskko
        </button>
      )}
      <div className="store-wrap">
        <div className="store-card">
          {b.logoUrl ? <img className="store-logo" src={b.logoUrl} alt={`Logo de ${b.name}`} /> : <div className="store-logo">{b.name.slice(0, 1)}</div>}
          <div className="grow">
            <div className="spread" style={{ alignItems: 'flex-start' }}>
              <h1 className="grow">{b.name}</h1>
              {booking ? (
                <span className="status-pill open">
                  <CalendarDays size={13} /> Turnos online
                </span>
              ) : (
                <span className={`status-pill ${isOpen ? 'open' : 'closed'}`}>
                  <span className="dot" /> {isOpen ? 'Abierto' : 'Cerrado'}
                </span>
              )}
            </div>
            {b.tagline && (
              <p className="muted" style={{ margin: 0, fontFamily: 'var(--font)' }}>
                {b.tagline}
              </p>
            )}
          </div>
          <StoreInfo business={b} show={show} booking={booking} igUrl={igUrl} onHours={() => setShowHours(true)} />
        </div>

        {!isOpen && (
          <div className="alert warn" style={{ marginTop: 14 }}>
            <Clock />
            <span>
              {!ready ? (
                <>
                  <strong>Esta tienda todavía no recibe pedidos.</strong> Podés mirar el {b.settings.labels.catalog.toLowerCase()} mientras tanto.
                </>
              ) : closure ? (
                <>
                  <strong>Hoy no atendemos{closure.reason ? `: ${closure.reason}` : ''}.</strong> {nextOpen ? `${nextOpen}. ` : ''}Podés mirar el {b.settings.labels.catalog.toLowerCase()} mientras tanto.
                </>
              ) : (
                <>
                  <strong>Ahora estamos cerrados.</strong> {nextOpen ? `${nextOpen}. ` : ''}Podés mirar el {b.settings.labels.catalog.toLowerCase()} mientras tanto.
                </>
              )}
            </span>
          </div>
        )}

        {promos.length > 0 && (
          <div className="promo-strip" aria-label="Promociones">
            {promos.map((x) => (
              <div key={x.id} className="promo-pill">
                <span className="pb">{x.kind === 'order' ? `${x.percent} %` : promoBadge(x)}</span>
                <span>
                  <strong>{x.name}</strong>
                  <small>{promoText(x)}</small>
                </span>
              </div>
            ))}
          </div>
        )}

        <div className={`store-nav ${stuck ? 'stuck' : ''}`} ref={navRef}>
          <div className="store-tools">
            <div className="store-search">
              <Search />
              <input className="input" placeholder={`Buscar en ${b.settings.labels.catalog.toLowerCase()}…`} aria-label="Buscar productos" value={q} onChange={(e) => setQ(e.target.value)} />
              {q && (
                <button className="btn ghost icon sm" onClick={() => setQ('')} aria-label="Borrar búsqueda">
                  <X />
                </button>
              )}
            </div>
            <button className={`nav-cart ${count ? 'has' : ''} ${bump ? 'bump' : ''}`} onClick={() => (count ? setShowCart(true) : setEmptyCart(true))} aria-label={count ? `Carrito: ${count} ${count === 1 ? 'producto' : 'productos'}` : 'Carrito vacío'} title="Carrito">
              <ShoppingBag />
              <span className="nc-label">{count ? money(subtotal - cartDiscount) : 'Carrito'}</span>
              {count > 0 && <b>{count}</b>}
            </button>
          </div>
          {!q && sections.length > 1 && (
            <div className="cat-tabs" ref={tabsRef} role="tablist" aria-label="Categorías">
              {sections.map((s) => (
                <button key={s.id} data-cat={s.id} role="tab" aria-selected={activeCat === s.id} className={activeCat === s.id ? 'on' : ''} onClick={() => goTo(s.id)}>
                  {s.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {sections.length === 0 && <div className="empty">Todavía no hay productos cargados.</div>}
        {sections.map((s) => (
          <section key={s.id} id={`cat-${s.id}`} className="store-section">
            <h2>
              {s.name} <small>{s.items.length}</small>
            </h2>
            {s.items.length === 0 && <div className="empty">No encontramos productos con esa búsqueda.</div>}
            {b.theme.cardStyle === 'menu' ? (
              <div className="p-menu">
                {s.items.map((p) => {
                  const inCart = qtyByProduct.get(p.id) ?? 0;
                  const from = p.options.some((g) => g.choices.some((c) => c.price !== 0));
                  const ok = avail(p);
                  const promo = productPromo(promos, p);
                  const left = stockLeft(p, premium);
                  const base = p.price + minDelta(p);
                  const off = promoPrice(promo, base);
                  return (
                    <button key={p.id} data-pid={p.id} className="m-item" onClick={() => setOpen(p)} disabled={!ok}>
                      <div className="grow">
                        <div className="m-line">
                          <span className="p-name">{p.name}</span>
                          {promo && ok && <span className="promo-tag inline">{promoBadge(promo)}</span>}
                          {inCart > 0 && <span className="badge info">{inCart}</span>}
                          <span className="dots" />
                          <span className="p-price">
                            {ok ? (
                              <>
                                {from ? 'desde ' : ''}
                                {off !== null && <s>{money(base)}</s>} {money(off ?? base)}
                              </>
                            ) : (
                              'Agotado'
                            )}
                          </span>
                        </div>
                        {p.description && <div className="p-desc">{p.description}</div>}
                        {booking && !!p.durationMin && <div className="p-dur"><Clock /> {durationLabel(p.durationMin)}</div>}
                        {ok && left !== null && left <= 5 && <div className="p-left">¡Quedan {left}!</div>}
                      </div>
                      {ok && (
                        <span className="p-add" aria-hidden>
                          <Plus />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
            <div className={{ list: 'p-list', magazine: 'p-mag', compact: 'p-compact', grid: 'p-grid' }[b.theme.cardStyle as string] ?? 'p-grid'}>
              {s.items.map((p, i) => {
                const inCart = qtyByProduct.get(p.id) ?? 0;
                const from = p.options.some((g) => g.choices.some((c) => c.price !== 0));
                const ok = avail(p);
                const promo = productPromo(promos, p);
                const left = stockLeft(p, premium);
                const base = p.price + minDelta(p);
                const off = promoPrice(promo, base);
                return (
                  <button key={p.id} data-pid={p.id} className="p-card" style={{ '--i': Math.min(i, 8) } as React.CSSProperties} onClick={() => setOpen(p)} disabled={!ok}>
                    <div className="p-img">
                      {p.imageUrl ? <img src={p.imageUrl} alt="" loading="lazy" /> : <div className="ph">{p.name.slice(0, 1)}</div>}
                      {inCart > 0 && <span className="in-cart">{inCart} en tu pedido</span>}
                      {promo && ok && <span className="promo-tag">{promoBadge(promo)}</span>}
                      {!ok && <span className="badge bad soldout">{p.inStock ? 'Agotado' : 'Sin stock'}</span>}
                    </div>
                    <div className="p-body">
                      <div className="p-name">{p.name}</div>
                      {p.description && <div className="p-desc">{p.description}</div>}
                      {booking && !!p.durationMin && <div className="p-dur"><Clock /> {durationLabel(p.durationMin)}</div>}
                      {ok && left !== null && left <= 5 && <div className="p-left">¡Quedan {left}!</div>}
                      <div className="p-foot">
                        <div className="p-price">
                          {from && <small>desde</small>}
                          {off !== null && <s>{money(base)}</s>}
                          {money(off ?? base)}
                        </div>
                        {ok && (
                          <span className="p-add" aria-hidden>
                            <Plus />
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            )}
          </section>
        ))}
        <p className="muted small" style={{ textAlign: 'center', marginTop: 36, fontFamily: 'var(--font)' }}>
          Tienda online creada con <Link to="/">Geskko</Link>
        </p>
      </div>

      {count > 0 && (
        <div className={`cart-bar ${bump ? 'bump' : ''}`}>
          <button onClick={() => setShowCart(true)}>
            <span className="bag">
              <ShoppingBag />
              <b>{count}</b>
            </span>
            <span>Ver mi pedido</span>
            <span className="total">
              {cartDiscount > 0 && <s>{money(subtotal)}</s>}
              {money(subtotal - cartDiscount)}
            </span>
          </button>
        </div>
      )}

      {open && (
        <ProductSheet
          product={open}
          promo={productPromo(promos, open)}
          left={stockLeft(open, premium)}
          inCart={qtyByProduct.get(open.id) ?? 0}
          products={products}
          canAdd={isOpen}
          closedLabel={ready ? nextOpen : "Todavía no recibe pedidos"}
          onClose={() => setOpen(null)}
          onAdd={(line) => {
            setCart((c) => {
              // Si ya existe la misma combinación, suma cantidades.
              const same = c.find((x) => x.productId === line.productId && x.note === line.note && x.choices.slice().sort().join() === line.choices.slice().sort().join());
              return same ? c.map((x) => (x === same ? { ...x, quantity: Math.min(99, x.quantity + line.quantity) } : x)) : [...c, line];
            });
            setOpen(null);
            setBump(true);
            setTimeout(() => setBump(false), 500);
          }}
        />
      )}
      {showCart && (
        <CheckoutSheet
          store={store}
          cart={cart}
          isOpen={isOpen}
          setCart={setCart}
          onClose={() => setShowCart(false)}
          onDone={(res, wa) => {
            setCart([]);
            setShowCart(false);
            try {
              sessionStorage.setItem(`pp_last_${b.slug}`, JSON.stringify({ ...res, at: Date.now() }));
            } catch {
              /* noop */
            }
            setDone(res);
            window.scrollTo(0, 0);
            const text = orderWhatsAppText(b, res.order, res.premium);
            if (preview) return;
            if (isMobile()) location.href = waAppLink(b.whatsapp, text); // abre la app instalada
            else if (wa) {
              if (!wa.closed) wa.location.href = waLink(b.whatsapp, text);
            } else location.href = waLink(b.whatsapp, text); // sin pestañas nuevas: se abre acá y al volver se ve el pedido
          }}
        />
      )}
      {emptyCart && (
        <Modal title="Tu pedido" onClose={() => setEmptyCart(false)}>
          <div className="empty-cart">
            <ShoppingBag />
            <strong>Todavía no agregaste nada</strong>
            <span className="muted">Tocá un producto para sumarlo a tu pedido. Acá vas a ver lo que elegiste y el total.</span>
            <Button variant="primary" onClick={() => setEmptyCart(false)}>
              Ver el {b.settings.labels.catalog.toLowerCase()}
            </Button>
          </div>
        </Modal>
      )}
      {showHours && (
        <Modal title="Horarios" icon={<div className="icon-tile sm tone-slate"><Clock /></div>} onClose={() => setShowHours(false)}>
          <div className="stack" style={{ gap: 0 }}>
            {[1, 2, 3, 4, 5, 6, 0].map((d) => {
              const today = new Date().getDay() === d;
              return (
                <div key={d} className="spread" style={{ padding: '0.6rem 0', borderBottom: '1px solid #f0f2f6', fontWeight: today ? 700 : 400 }}>
                  <span>
                    {DAY_NAMES[d]} {today && <span className="badge info">Hoy</span>}
                  </span>
                  <span className={hoursSummary(b.settings, d) === 'Cerrado' ? 'muted' : ''}>{hoursSummary(b.settings, d)}</span>
                </div>
              );
            })}
          </div>
                  {upcomingClosures(b.settings).length > 0 && (
            <div className="stack" style={{ gap: 6, marginTop: 14 }}>
              <strong className="small">Días sin atención</strong>
              {upcomingClosures(b.settings)
                .slice(0, 5)
                .map((c) => (
                  <div key={c.id} className="spread nowrap small">
                    <span style={{ textTransform: 'capitalize' }}>{formatDayMonth(c.date)}</span>
                    <span className="muted truncate">{c.reason}</span>
                  </div>
                ))}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

function ProductSheet({
  product: p,
  promo,
  left,
  inCart,
  products,
  canAdd,
  closedLabel,
  onClose,
  onAdd,
}: {
  product: Product;
  promo: Promotion | null;
  left: number | null;
  inCart: number;
  products: Product[];
  canAdd: boolean;
  closedLabel: string | null;
  onClose: () => void;
  onAdd: (l: CartLine) => void;
}) {
  const maxQty = left === null ? 99 : Math.max(0, left - inCart);
  const [choices, setChoices] = useState<string[]>(() => p.options.filter((g) => g.type === 'single' && g.required && g.choices[0]).map((g) => g.choices[0].id));
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const [missing, setMissing] = useState<string | null>(null);
  const total = linePrice(p, { choices, quantity: qty });
  const unit = linePrice(p, { choices, quantity: 1 });
  // Descuento que suma esta línea con la promo del producto (contando lo que ya está en el pedido).
  const disc = (n: number) => (promo && promo.kind !== 'order' && n > 0 ? applyPromotions([{ productId: p.id, name: p.name, quantity: n, unitPrice: unit, choices: [], lineTotal: unit * n, note: '' }], products, [promo], 'cash').discount : 0);
  const lineOff = disc(inCart + qty) - disc(inCart);
  const units = inCart + qty;
  const promoHint =
    promo?.kind === 'nxm' && units % promo.buy !== 0
      ? `Sumá ${promo.buy - (units % promo.buy)} más y ${promo.buy - promo.pay === 1 ? 'una te sale gratis' : `${promo.buy - promo.pay} te salen gratis`}.`
      : promo?.kind === 'second' && units % 2 === 1
        ? `Sumá 1 más y la 2da te sale ${promo.percent >= 100 ? 'gratis' : `${promo.percent} % más barata`}.`
        : '';

  function add() {
    const miss = p.options.find((g) => g.required && !g.choices.some((c) => choices.includes(c.id)));
    if (miss) {
      setMissing(miss.id);
      document.getElementById(`og-${miss.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    onAdd({ key: uid(), productId: p.id, quantity: qty, choices, note: note.trim() });
  }

  return (
    <Modal
      title={p.name}
      onClose={onClose}
      footer={
        <div className="row nowrap">
          <div className="qty">
            <button onClick={() => setQty((x) => Math.max(1, x - 1))} disabled={qty <= 1} aria-label="Menos">
              <Minus />
            </button>
            <span>{qty}</span>
            <button onClick={() => setQty((x) => Math.min(maxQty, x + 1))} disabled={qty >= maxQty} aria-label="Más">
              <Plus />
            </button>
          </div>
          <Button variant="primary" size="lg" className="grow" disabled={!canAdd || maxQty < 1} onClick={add}>
            {maxQty < 1 ? (
              'Ya tenés todas las unidades'
            ) : canAdd ? (
              <>
                <span>Agregar</span>
                <span className="tabular" style={{ marginLeft: 'auto' }}>
                  {lineOff > 0 && <s className="btn-old">{money(total)}</s>}
                  {money(total - lineOff)}
                </span>
              </>
            ) : (
              closedLabel ?? 'Cerrado ahora'
            )}
          </Button>
        </div>
      }
    >
      <div className="sheet-img">{p.imageUrl ? <img src={p.imageUrl} alt="" /> : null}</div>
      {p.description && <p className="muted">{p.description}</p>}
      <p className="strong tabular" style={{ fontSize: '1.15rem' }}>
        {promo?.kind === 'percent' ? (
          <>
            <s className="muted" style={{ fontWeight: 500 }}>{money(p.price)}</s> {money(p.price - Math.floor((p.price * promo.percent) / 100))}
          </>
        ) : (
          money(p.price)
        )}
      </p>
      {promo && (
        <div className="sheet-promo">
          <Tag />
          <div>
            <strong>{promo.name}</strong>
            <span>
              {promoText(promo)}.{' '}
              {lineOff > 0 ? `Ahorrás ${money(lineOff)} con esta cantidad.` : promoHint || 'Se descuenta sola en el pedido.'}
            </span>
          </div>
        </div>
      )}
      {left !== null && left <= 10 && <p className="p-left" style={{ margin: '0 0 10px' }}>Quedan {left} unidades{inCart ? ` (ya tenés ${inCart} en tu pedido)` : ''}.</p>}
      {p.options.filter((g) => g.choices.some((c) => c.name.trim())).map((g) => {
        const picked = g.choices.filter((c) => choices.includes(c.id)).length;
        const ok = g.required ? picked > 0 : true;
        return (
          <div key={g.id} id={`og-${g.id}`} className={`opt-group ${missing === g.id && !ok ? 'missing' : ''}`}>
            <div className="title">
              <div>
                {g.name}
                <small>{g.type === 'single' ? 'Elegí 1' : g.max ? `Elegí hasta ${g.max}` : 'Elegí los que quieras'}</small>
              </div>
              {g.required ? (
                <span className={`badge ${ok ? 'ok' : 'warn'}`}>{ok ? <Check /> : null}{ok ? 'Listo' : 'Obligatorio'}</span>
              ) : (
                <span className="badge">Opcional</span>
              )}
            </div>
            {g.choices.filter((c) => c.name.trim()).map((c) => {
              const checked = choices.includes(c.id);
              const disabled = g.type === 'multi' && !checked && g.max > 0 && picked >= g.max;
              return (
                <label key={c.id} className={`opt ${checked ? 'on' : ''} ${disabled ? 'disabled' : ''}`}>
                  <span className="row nowrap">
                    <input
                      type={g.type === 'single' ? 'radio' : 'checkbox'}
                      name={g.id}
                      checked={checked}
                      disabled={disabled}
                      onChange={() => {
                        setMissing(null);
                        setChoices((s) => {
                          if (g.type === 'single') return [...s.filter((x) => !g.choices.some((cc) => cc.id === x)), c.id];
                          return checked ? s.filter((x) => x !== c.id) : [...s, c.id];
                        });
                      }}
                    />
                    <span className={`ind ${g.type === 'multi' ? 'sq' : ''}`}>
                      <Check strokeWidth={3.5} />
                    </span>
                    {c.name}
                  </span>
                  {c.price !== 0 && <span className="muted tabular small">{c.price > 0 ? '+' : '−'} {money(Math.abs(c.price))}</span>}
                </label>
              );
            })}
          </div>
        );
      })}
      <Field label="Aclaraciones (opcional)">
        <input className="input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Ej: sin cebolla, bien cocida…" />
      </Field>
    </Modal>
  );
}

interface Customer {
  customerName: string;
  phone: string;
  address: string;
}

function CheckoutSheet({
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
  onDone: (r: { order: Order; premium: boolean }, wa: Window | null) => void;
}) {
  const { business: b, products } = store;
  const s = b.settings;
  const booking = isBooking(s);
  const saved = readJson<Customer>('pp_customer', { customerName: '', phone: '', address: '' });
  const payments = (Object.keys(PAYMENT_LABEL) as PaymentMethodKey[]).filter((k) => s.paymentMethods[k]);
  const [step, setStep] = useState<'cart' | 'data'>('cart');
  const [form, setForm] = useState<Omit<OrderInput, 'items'>>({
    customerName: saved.customerName,
    phone: saved.phone,
    fulfillment: s.delivery.enabled && !s.booking?.enabled ? 'delivery' : 'pickup',
    address: saved.address,
    zoneId: s.delivery.zones[0]?.id ?? '',
    timeSlot: s.orderFields.timeSlot !== 'off' ? (s.timeSlots[0] ?? '') : '',
    paymentMethod: payments[0] ?? 'cash',
    notes: '',
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const errRef = useRef<HTMLDivElement>(null);
  const byId = new Map(products.map((p) => [p.id, p]));
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setErr('');
    setForm((f) => ({ ...f, [k]: v }));
  };

  const input: OrderInput = { ...form, phone: booking ? form.phone : '', items: cart.map((l) => ({ productId: l.productId, quantity: l.quantity, choices: l.choices, note: l.note })) };
  let preview: ReturnType<typeof priceOrder> | null = null;
  let previewErr = '';
  try {
    preview = priceOrder(products, s, input, store.premium);
  } catch (e) {
    previewErr = (e as Error).message;
  }
  const subtotal = cart.reduce((sum, l) => sum + linePrice(byId.get(l.productId), l), 0);
  const promos = livePromos(store);
  // En el paso del carrito todavía no sabemos el medio de pago: se muestran solo las promos de producto.
  const cartPromo = promos.length ? applyPromotions(cartItems(cart, byId), products, promos.filter((x) => x.kind !== 'order'), form.paymentMethod) : { discount: 0, promotions: [] };
  const orderPromos = promos.filter((x) => x.kind === 'order');

  useEffect(() => {
    if (cart.length === 0) onClose();
  }, [cart.length, onClose]);

  function fail(msg: string) {
    setErr(msg);
    setTimeout(() => errRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 30);
  }

  async function submit() {
    setErr('');
    try {
      validateCustomer(s, input);
      priceOrder(products, s, input, store.premium);
    } catch (e) {
      return fail((e as Error).message);
    }
    setBusy(true);
    // WhatsApp se abre en una pestaña nueva en el mismo toque (si se abre después, el celular lo bloquea).
    // En la compu: pestaña nueva en el mismo toque (si se abre después, el navegador la bloquea).
    // En el celular: se abre la app de WhatsApp directo (ver onDone), sin pasar por la página web.
    const wa = new URLSearchParams(location.search).has('preview') || isMobile() ? null : window.open('', '_blank');
    try {
      writeJson('pp_customer', { customerName: form.customerName, phone: form.phone, address: form.address });
      const res = await api.createOrder(b.slug, input);
      onDone(res, wa);
    } catch (e) {
      wa?.close();
      fail(e instanceof Error ? e.message : 'No se pudo enviar el pedido.');
    } finally {
      setBusy(false);
    }
  }

  const minOk = form.fulfillment !== 'delivery' || subtotal >= s.delivery.minOrder;

  return (
    <Modal
      title={step === 'cart' ? (booking ? 'Tu reserva' : 'Tu pedido') : booking ? 'Elegí tu turno' : 'Tus datos'}
      onClose={onClose}
      footer={
        step === 'cart' ? (
          <Button variant="primary" size="lg" block onClick={() => setStep('data')} disabled={!isOpen}>
            {isOpen ? (
              <>
                {booking ? 'Elegir día y horario' : 'Finalizar pedido'} <span className="tabular" style={{ marginLeft: 'auto' }}>{money(subtotal - cartPromo.discount)}</span>
              </>
            ) : (
              'Cerrado ahora'
            )}
          </Button>
        ) : (
          <div className="row nowrap">
            <Button size="lg" iconOnly onClick={() => setStep('cart')} aria-label="Volver">
              <ArrowLeft />
            </Button>
            <Button variant="primary" size="lg" className="grow" loading={busy} disabled={!isOpen} onClick={submit}>
              {busy ? 'Enviando…' : (
                <>
                  <MessageCircle className="i-pop" /> {s.labels.cta} · <span className="tabular">{money(preview?.total ?? subtotal)}</span>
                </>
              )}
            </Button>
          </div>
        )
      }
    >
      <div className="steps">
        <div className={`s on`}>
          <b>1</b> {booking ? 'Servicios' : 'Pedido'}
        </div>
        <div className="line" style={{ '--w': step === 'data' ? '100%' : '0%' } as React.CSSProperties}>
          <i />
        </div>
        <div className={`s ${step === 'data' ? 'on' : ''}`}>
          <b>2</b> {booking ? 'Día y horario' : 'Datos y envío'}
        </div>
      </div>

      {step === 'cart' ? (
        <>
          {cart.map((l) => {
            const p = byId.get(l.productId);
            if (!p) return null;
            const chosen = p.options.flatMap((g) => g.choices).filter((c) => l.choices.includes(c.id));
            return (
              <div key={l.key} className="cart-line">
                {p.imageUrl ? <img className="ci" src={p.imageUrl} alt="" /> : <div className="ci thumb">{p.name.slice(0, 1)}</div>}
                <div className="grow">
                  <div className="spread nowrap" style={{ alignItems: 'flex-start' }}>
                    <div className="strong">{p.name}</div>
                    <strong className="tabular">{money(linePrice(p, l))}</strong>
                  </div>
                  {chosen.length > 0 && <div className="muted small">{chosen.map((c) => c.name).join(' · ')}</div>}
                  {l.note && <div className="muted small">“{l.note}”</div>}
                  <div className="row" style={{ marginTop: 8 }}>
                    <div className="qty sm">
                      <button onClick={() => setCart((c) => c.map((x) => (x.key === l.key ? { ...x, quantity: Math.max(1, x.quantity - 1) } : x)))} disabled={l.quantity <= 1} aria-label="Menos">
                        <Minus />
                      </button>
                      <span>{l.quantity}</span>
                      <button onClick={() => setCart((c) => c.map((x) => (x.key === l.key ? { ...x, quantity: Math.min(99, x.quantity + 1) } : x)))} aria-label="Más">
                        <Plus />
                      </button>
                    </div>
                    <button className="btn ghost sm" onClick={() => setCart((c) => c.filter((x) => x.key !== l.key))} aria-label="Quitar">
                      <Trash2 /> Quitar
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          <div className="totals" style={{ marginTop: 12 }}>
            {cartPromo.promotions.map((x) => (
              <div key={x.id} className="promo-line">
                <span>
                  <Tag /> {x.name}
                </span>
                <span>−{money(x.amount)}</span>
              </div>
            ))}
            <div className="big" style={{ border: 'none', margin: 0, padding: 0 }}>
              <span>Subtotal</span>
              <span>
                {cartPromo.discount > 0 && <s className="muted" style={{ fontWeight: 500, marginRight: 6 }}>{money(subtotal)}</s>}
                {money(subtotal - cartPromo.discount)}
              </span>
            </div>
          </div>
          {orderPromos.map((x) => (
            <p key={x.id} className="sheet-promo" style={{ marginTop: 10 }}>
              <Tag /> <strong>{x.name}:</strong> {promoText(x)}. Se aplica en el paso siguiente.
            </p>
          ))}
          {s.delivery.enabled && s.delivery.minOrder > 0 && subtotal < s.delivery.minOrder && (
            <p className="muted small" style={{ marginTop: 8 }}>
              El pedido mínimo para envío es {money(s.delivery.minOrder)}.{s.delivery.pickup ? ' Para retirar no hay mínimo.' : ''}
            </p>
          )}
        </>
      ) : (
        <div className="stack anim-in">
          {booking && (
            <BookingPicker
              slug={b.slug}
              settings={s}
              duration={serviceMinutes(input.items, products, bookingOf(s).stepMin)}
              value={form.appointment}
              onChange={(v) => set('appointment', v)}
            />
          )}
          {!booking && s.delivery.enabled && s.delivery.pickup && (
            <div className="pick-grid">
              <button type="button" className={`pick ${form.fulfillment === 'delivery' ? 'on' : ''}`} onClick={() => set('fulfillment', 'delivery')}>
                <Bike />
                <span>
                  Envío
                  <small>{s.delivery.zones.length ? 'Según la zona' : s.delivery.fee ? money(s.delivery.fee) : 'Sin cargo'}</small>
                </span>
              </button>
              <button type="button" className={`pick ${form.fulfillment === 'pickup' ? 'on' : ''}`} onClick={() => set('fulfillment', 'pickup')}>
                <StoreIcon />
                <span>
                  Retiro
                  <small>{b.address || 'En el local'}</small>
                </span>
              </button>
            </div>
          )}
          {booking ? (
            <div className="grid2">
              <Field label="Nombre">
                <input className="input" autoComplete="name" value={form.customerName} onChange={(e) => set('customerName', e.target.value)} placeholder="Tu nombre" />
              </Field>
              <Field label="Teléfono (WhatsApp)" hint="Para avisarte si hay algún cambio en tu turno.">
                <input className="input" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="11 2345 6789" />
              </Field>
            </div>
          ) : (
            <Field label="Tu nombre">
              <input className="input" autoComplete="name" value={form.customerName} onChange={(e) => set('customerName', e.target.value)} placeholder="Para saber de quién es el pedido" />
            </Field>
          )}
          {!booking && form.fulfillment === 'delivery' && (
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
                <input className="input" autoComplete="street-address" value={form.address} onChange={(e) => set('address', e.target.value)} placeholder="Calle, número, piso, depto." />
              </Field>
            </>
          )}
          {!booking && s.orderFields.timeSlot !== 'off' && s.timeSlots.length > 0 && (
            <div className="field">
              <span>Horario{s.orderFields.timeSlot === 'optional' ? ' (opcional)' : ''}</span>
              <div className="slot-chips">
                {s.timeSlots.map((t) => (
                  <button key={t} type="button" className={form.timeSlot === t ? 'on' : ''} onClick={() => set('timeSlot', form.timeSlot === t && s.orderFields.timeSlot === 'optional' ? '' : t)}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="field">
            <span>Medio de pago</span>
            <div className="pick-grid">
              {payments.map((k) => {
                const Ico = PAY_ICON[k];
                return (
                  <button key={k} type="button" className={`pick ${form.paymentMethod === k ? 'on' : ''}`} onClick={() => set('paymentMethod', k)}>
                    <Ico />
                    <span>
                      {PAYMENT_LABEL[k]}
                      <small>{booking && k === 'cash' ? 'Pagás en el local' : PAYMENT_HINT[k]}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          {form.paymentMethod === 'transfer' && s.transferAlias && (
            <div className="alias-box anim-in">
              <div>
                <div className="muted xs">Alias para transferir</div>
                <strong>{s.transferAlias}</strong>
              </div>
              <Button
                size="sm"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(s.transferAlias);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1600);
                  } catch {
                    /* sin portapapeles */
                  }
                }}
              >
                {copied ? <Check /> : <Copy />} {copied ? 'Copiado' : 'Copiar'}
              </Button>
            </div>
          )}
          {form.paymentMethod === 'transfer' && !s.transferAlias && (
            <div className="muted small anim-in">El comercio te pasa los datos para transferir por WhatsApp.</div>
          )}
          {form.paymentMethod === 'mercadopago' && (
            <div className="alias-box anim-in">
              <div>
                <div className="muted xs">Pagás con tarjeta de cualquier banco, dinero en cuenta o QR</div>
                <strong>{s.paymentLink ? 'Al confirmar te mostramos el link de pago' : 'El comercio te manda el link de pago por WhatsApp'}</strong>
              </div>
            </div>
          )}
          {s.orderFields.notes !== 'off' && (
            <Field label={`Notas${s.orderFields.notes === 'optional' ? ' (opcional)' : ''}`}>
              <textarea className="input" value={form.notes} maxLength={500} onChange={(e) => set('notes', e.target.value)} placeholder={booking ? "Algo que tengamos que saber (opcional)" : "Timbre, referencias, con cuánto pagás…"} />
            </Field>
          )}
          <div className="totals">
            <div>
              <span className="muted">Subtotal</span>
              <span>{money(preview?.subtotal ?? subtotal)}</span>
            </div>
            {preview?.promotions.map((x) => (
              <div key={x.id} className="promo-line">
                <span>
                  <Tag /> {x.name}
                </span>
                <span>−{money(x.amount)}</span>
              </div>
            ))}
            {form.fulfillment === 'delivery' && (
              <div>
                <span className="muted">Envío</span>
                <span>{preview ? (preview.deliveryFee ? money(preview.deliveryFee) : 'Sin cargo') : '—'}</span>
              </div>
            )}
            <div className="big">
              <span>Total</span>
              <span>{money(preview?.total ?? subtotal)}</span>
            </div>
          </div>
          {!minOk && previewErr && <div className="alert warn">{previewErr}</div>}
          {err && (
            <div className="alert bad" ref={errRef}>
              {err}
            </div>
          )}
          <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
            Al confirmar se abre WhatsApp con tu pedido listo para enviar.
          </p>
        </div>
      )}
    </Modal>
  );
}

function Done({ business: b, order, premium, onBack }: { business: Business; order: Order; premium: boolean; onBack: () => void }) {
  const mobile = isMobile();
  const text = orderWhatsAppText(b, order, premium);
  const link = mobile ? waAppLink(b.whatsapp, text) : waLink(b.whatsapp, text);
  return (
    <div className="done">
      <div style={{ display: 'grid', placeItems: 'center' }}>
        <SuccessCheck />
      </div>
      <h1 style={{ marginTop: 14, animation: 'fade-up .4s .2s both' }}>{order.appointmentAt ? `¡Turno #${order.number} reservado!` : `¡Pedido #${order.number} listo!`}</h1>
      {order.appointmentAt && (
        <p className="done-appt" style={{ animation: 'fade-up .4s .22s both' }}>
          <CalendarDays /> {turnoLabel(order.appointmentAt, order.appointmentMin ?? 0)}
        </p>
      )}
      <p className="muted" style={{ animation: 'fade-up .4s .25s both', fontFamily: 'var(--font)' }}>
        Abrimos WhatsApp con {order.appointmentAt ? 'tu reserva' : 'tu pedido'} ya escrito: <strong>solo tocá Enviar</strong> para que {b.name} lo reciba.
      </p>
      <div className="ticket">
        <div className="spread">
          <div>
            <div className="muted xs">{order.appointmentAt ? 'Turno' : 'Pedido'}</div>
            <strong>#{order.number}</strong>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="muted xs">{order.appointmentAt ? 'En el local' : order.fulfillment === 'delivery' ? 'Envío' : 'Retiro'}</div>
            <strong>{PAYMENT_LABEL[order.paymentMethod]}</strong>
          </div>
        </div>
        <div className="cut" />
        <div className="stack" style={{ gap: 6 }}>
          {order.items.map((it, i) => (
            <div key={i} className="spread nowrap small">
              <span className="truncate">
                {it.quantity} × {it.name}
              </span>
              <span className="tabular">{money(it.lineTotal)}</span>
            </div>
          ))}
          {(order.promotions ?? []).map((x) => (
            <div key={x.id} className="spread small" style={{ color: '#15803d' }}>
              <span>{x.name}</span>
              <span className="tabular">−{money(x.amount)}</span>
            </div>
          ))}
          {order.deliveryFee > 0 && (
            <div className="spread small">
              <span>Envío</span>
              <span className="tabular">{money(order.deliveryFee)}</span>
            </div>
          )}
          <div className="spread strong" style={{ fontSize: '1.1rem', marginTop: 4 }}>
            <span>Total</span>
            <span className="tabular">{money(order.total)}</span>
          </div>
        </div>
      </div>
      <div className="stack">
        <a className="btn wa lg block" href={link} target={mobile ? undefined : '_blank'} rel="noreferrer">
          <WhatsAppIcon size={20} /> {order.appointmentAt ? 'Enviar reserva por WhatsApp' : 'Enviar pedido por WhatsApp'}
        </a>
        <p className="muted xs" style={{ margin: '-4px 0 0', textAlign: 'center', fontFamily: 'var(--font)' }}>
          ¿No se abrió? Tocá el botón verde.
          {mobile && (
            <>
              {' '}
              Si no tenés la app,{' '}
              <a href={waLink(b.whatsapp, text)} target="_blank" rel="noreferrer">
                abrilo en la web
              </a>
              .
            </>
          )}
        </p>
        {order.paymentMethod === 'mercadopago' && /^https:\/\//i.test(b.settings.paymentLink ?? '') && (
          <a className="btn primary lg block" href={b.settings.paymentLink} target="_blank" rel="noreferrer">
            Pagar {money(order.total)} ahora
          </a>
        )}
        {premium && (
          <a className="track-cta" href={trackingUrl(b.slug, order.trackingToken)}>
            <span className="tc-txt">
              <strong>{order.appointmentAt ? 'Ver mi turno' : 'Seguir mi pedido'}</strong>
              <small>{order.appointmentAt ? 'El día, el horario y si hay algún cambio.' : order.fulfillment === 'delivery' ? 'Vas a ver cuando lo acepten, cuando salga y cuando llegue.' : 'Vas a ver cuando lo acepten y cuando esté listo para retirar.'}</small>
            </span>
            {!order.appointmentAt && (
              <span className="tc-steps" aria-hidden>
                <i className="on" />
                <b />
                <i />
                <b />
                <i />
                <b />
                <i />
              </span>
            )}
            <ChevronRight className="tc-go" />
          </a>
        )}
        <button className="btn ghost" onClick={onBack}>
          Volver a la tienda
        </button>
      </div>
    </div>
  );
}

/** Turnos: el cliente elige el día y uno de los horarios libres. */
function BookingPicker({ slug, settings, duration, value, onChange }: { slug: string; settings: BusinessSettings; duration: number; value?: { date: string; time: string }; onChange: (v: { date: string; time: string } | undefined) => void }) {
  const days = useMemo(() => bookingDays(settings), [settings]);
  const [day, setDay] = useState(value?.date ?? days[0] ?? '');
  // La respuesta viene marcada con su día: al cambiar de día nunca se usan los ocupados del día anterior.
  const busy = useAsync(async () => ({ day, list: day ? await api.bookingBusy(slug, localToISO(day, '00:00'), localToISO(addDays(day, 1), '00:00')) : [] }), [slug, day]);
  const slots = busy.data?.day === day ? freeSlots(settings, day, duration, busy.data.list) : null;
  const WD = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  if (!days.length) return <div className="alert warn">Por ahora no hay días disponibles para reservar.</div>;
  return (
    <div className="booking">
      <div className="field">
        <span>
          Día <small className="muted">· tu turno dura {durationLabel(duration)}</small>
        </span>
        <div className="day-pick" role="radiogroup" aria-label="Día del turno">
          {days.map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={day === d}
              className={day === d ? 'on' : ''}
              onClick={() => {
                setDay(d);
                if (value?.date !== d) onChange(undefined);
              }}
            >
              <small>{d === todayISO() ? 'Hoy' : WD[weekdayOf(d)]}</small>
              <b>{Number(d.slice(8, 10))}</b>
              <small>{['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][Number(d.slice(5, 7)) - 1]}</small>
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Horario</span>
        {!slots ? (
          <div className="muted small">Buscando horarios libres…</div>
        ) : slots.length === 0 ? (
          <div className="muted small">No quedan horarios libres este día. Probá con otro.</div>
        ) : (
          <div className="slot-chips" role="radiogroup" aria-label="Horario del turno">
            {slots.map((t) => (
              <button key={t} type="button" role="radio" aria-checked={value?.date === day && value.time === t} className={value?.date === day && value.time === t ? 'on' : ''} onClick={() => onChange({ date: day, time: t })}>
                {t}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
