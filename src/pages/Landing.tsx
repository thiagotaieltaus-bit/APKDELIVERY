import { ArrowRight, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Crown, Gift, Mail, MessageCircle, Pencil, Smartphone, Sparkles, Store } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { StoreMock, WhatsAppMock } from '../components/LandingMocks';
import { DemoBanner, useAsync, useAuth } from '../components/ui';
import { WhatsAppIcon } from '../components/WhatsApp';
import { DEFAULT_PREPAY, money, prepayPrice, waLink } from '../lib/domain';
import './landing.css';

/** Tienda que se muestra como ejemplo: la primera de estas que exista y esté activa. */
const DEMO_SLUGS = ['pizzeria-demo', 'la-pizzeria-demo', 'demo'];
/** Ejemplo de turnos. */
const BOOKING_SLUGS = ['barberia-demo'];
async function findDemo(slugs = DEMO_SLUGS): Promise<string | null> {
  for (const slug of slugs) {
    try {
      const st = await api.getStore(slug);
      if (st && st.products.length) return slug;
    } catch {
      /* sigue con la próxima */
    }
  }
  return null;
}

interface Slide {
  img: string;
  tag: string;
  t: string;
  d: string;
}

/** Lo que trae cada plan, en una lista corta. */
const BASIC_PTS: [string, string][] = [
  ['Tienda online con tu marca', 'tu logo, tus colores y tus productos con foto'],
  ['El pedido llega completo a tu WhatsApp', 'productos, total, dirección y forma de pago'],
  ['Envío por zona, retiro y monto mínimo', 'el total lo calcula el sistema'],
  ['Cambiás precios y productos vos', 'desde el celular, se ve al instante'],
  ['Horarios, feriados y cerrar hoy', 'con un toque, con el motivo a la vista'],
  ['Link y QR para compartir', 'en tu Instagram, por WhatsApp o en el mostrador'],
];
const BASIC_SLIDES: Slide[] = [
  { img: 'tienda', tag: 'Lo que ve tu cliente', t: 'Tu tienda, con tu marca', d: 'Se abre desde un link, sin descargar nada.' },
  { img: 'carrito', tag: 'El pedido', t: 'Sale completo y sin errores', d: 'Envío, horario y medio de pago. Te llega a tu WhatsApp.' },
  { img: 'panel-productos', tag: 'Tu panel', t: 'Lo manejás vos solo', d: 'Precios, fotos y productos en segundos, desde el celular.' },
];

const PREMIUM_PTS: [string, string][] = [
  ['Tablero de pedidos en vivo', 'nuevo, aceptado, en camino y entregado'],
  ['Vista Cocina y vista Reparto', 'qué preparar sumado, dirección y cuánto cobrar'],
  ['Tu cliente sigue su pedido', 'una página con el estado al instante'],
  ['Avisos por WhatsApp en un toque', 'mensajes listos y ticket para imprimir'],
  ['Promociones y control de stock', '2x1, descuentos por día y “¡Quedan 3!”'],
  ['Ventas y Excel', 'cuánto vendiste, qué se vende más y para tu contador'],
];
const PREMIUM_SLIDES: Slide[] = [
  { img: 'tablero', tag: 'Tablero en vivo', t: 'Todos los pedidos, ordenados', d: 'Con un toque pasan de paso y el cliente lo ve al instante.' },
  { img: 'promos', tag: 'Promociones', t: 'Promos que se aplican solas', d: '2x1, segunda al 50 % o descuento por pagar en efectivo.' },
  { img: 'ventas', tag: 'Ventas', t: 'Cuánto vendiste, día por día', d: 'Medios de pago, productos más pedidos y Excel.' },
];

const TURNOS_PTS: [string, string][] = [
  ['Tus servicios con precio y duración', 'cortes, lavados, barba, color'],
  ['Reservan solos, a cualquier hora', 'eligen servicio, día y un horario libre'],
  ['Nunca se pisan dos turnos', 'los horarios ocupados desaparecen solos'],
  ['Agenda del día en tu panel', 'y la reserva te llega por WhatsApp'],
  ['Vos ponés las reglas', 'horarios, cuántos atienden a la vez y anticipación'],
  ['Tu marca y tu link', 'para tu Instagram y tu WhatsApp'],
];
const TURNOS_SLIDES: Slide[] = [
  { img: 'turnos-tienda', tag: 'Tus servicios', t: 'Servicios con su precio', d: 'Cortes, lavados y combos, con lo que dura cada uno.' },
  { img: 'turnos', tag: 'La reserva', t: 'Eligen día y horario libre', d: 'Solo ven los horarios disponibles. Nada de idas y vueltas.' },
  { img: 'turnos-agenda', tag: 'Tu agenda', t: 'Todos los turnos del día', d: 'Quién viene, a qué hora y qué se hace.' },
];

const FAQ: [string, string][] = [
  ['¿Cuánto cuesta armar la tienda?', 'Nada. Te la armamos sin cargo con tu menú, tus fotos y tu marca. Solo pagás la mensualidad del plan.'],
  ['¿Después la puedo manejar yo solo?', 'Sí. Desde tu celular cambiás precios, agregás productos con foto, ponés promociones y abrís o cerrás la tienda. No dependés de nadie.'],
  ['¿Tengo una barbería (o uñas, masajes). ¿Me sirve?', 'Sí, con Turnos online: es una app aparte, pensada para agendar. Tus clientes eligen el servicio, el día y un horario libre; cada servicio tiene su duración y no se pisan dos turnos. La reserva te llega por WhatsApp y la ves en tu agenda.'],
  ['¿Necesito WhatsApp Business?', 'No. Funciona con el WhatsApp común o con Business. El pedido te llega como un mensaje normal, con todo escrito.'],
  ['¿Cobran comisión por pedido?', 'No. Pagás solo la mensualidad, vendas lo que vendas.'],
  ['¿Mis clientes tienen que descargar una app?', 'No. Entran a tu link desde el celular o la compu. Si quieren, la agregan a la pantalla de inicio.'],
  ['¿Cómo es la prueba de Premium?', 'Si elegís el plan Básico, los primeros 7 días tenés todas las funciones Premium. Después seguís con el Básico, salvo que quieras quedarte con Premium.'],
  ['¿Puedo pagar varios meses juntos?', 'Sí. Pagando 3, 6 o 12 meses juntos tenés descuento. Con Mercado Pago, transferencia o cualquier app.'],
  ['¿Qué pasa si me atraso con el pago?', 'Tenés unos días de gracia y la tienda sigue andando. Si no se paga, se pausa sin borrar nada y vuelve sola cuando pagás.'],
];

export default function Landing() {
  const { session } = useAuth();
  const { data } = useAsync(() => Promise.all([api.getPlatform(), api.listPlans(), findDemo(), findDemo(BOOKING_SLUGS)]), []);
  const platform = data?.[0];
  const plans = data?.[1] ?? [];
  const demo = data?.[2] ?? null;
  const bookingDemo = data?.[3] ?? null;
  const brand = platform?.brandName || 'Geskko';
  const wa = platform?.adminWhatsapp;
  const trialDays = platform?.premiumTrialDays ?? 7;
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  const contact = (text: string) => (wa ? waLink(wa, text) : undefined);
  // El botón fijo se esconde donde ya hay botones propios: arriba de todo y en los precios.
  const [sticky, setSticky] = useState(false);
  useEffect(() => {
    const seen = new Set<Element>();
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)));
      setSticky(seen.size === 0);
    });
    document.querySelectorAll('.lp-hero .lp-ctas, #planes, .lp-final').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [plans.length]);

  return (
    <div className="lp">
      <DemoBanner />
      <header className="lp-nav">
        <div className="lp-wrap lp-nav-in">
          <Link to="/" className="lp-brand">
            <span className="brand-mark">{brand.slice(0, 1)}</span>
            {brand}
          </Link>
          <nav>
            <button type="button" className="lp-link hide-sm" onClick={() => go('basico')}>
              Tienda
            </button>
            <button type="button" className="lp-link hide-sm" onClick={() => go('turnos')}>
              Turnos
            </button>
            <button type="button" className="lp-link hide-sm" onClick={() => go('planes')}>
              Precios
            </button>
            <Link className="lp-link" to={session ? (session.role === 'superadmin' ? '/admin' : '/panel') : '/login'}>
              {session ? 'Mi panel' : 'Ingresar'}
            </Link>
          </nav>
        </div>
      </header>

      {/* ---------- Hero ---------- */}
      <section className="lp-hero">
        <div className="lp-wrap lp-hero-grid">
          <div className="lp-hero-head">
            <span className="lp-pill">
              <WhatsAppIcon size={15} color="#25d366" /> Para hamburgueserías, pizzerías, rotiserías, barberías y más
            </span>
            <h1>
              Gestioná tus pedidos <span className="lp-wa-word">por WhatsApp</span>.
            </h1>
          </div>
          <div className="lp-hero-rest">
            <p className="lp-lead">Tus clientes eligen en tu tienda online y el pedido te llega completo a tu WhatsApp: productos, total, dirección y forma de pago.</p>
            <ul className="lp-checks">
              <li>
                <Check /> <span><b>Armado sin cargo:</b> solo pagás la mensualidad</span>
              </li>
              <li>
                <Check /> <span><b>Lo manejás vos solo</b> desde el celular</span>
              </li>
              <li>
                <Check /> <span>Sin comisiones por pedido</span>
              </li>
            </ul>
            <div className="lp-ctas">
              {wa && (
                <a className="lp-btn wa" href={contact(`Hola, quiero mi tienda en ${brand}`)} target="_blank" rel="noreferrer">
                  <WhatsAppIcon size={19} /> Quiero mi tienda
                </a>
              )}
              <button type="button" className="lp-btn ghost" onClick={() => go('basico')}>
                Ver cómo funciona <ArrowRight size={17} />
              </button>
            </div>
          </div>

          <div className="lp-hero-visual" aria-label="La tienda en el celular del cliente y el pedido que llega por WhatsApp">
            <figure className="lp-ph a">
              <StoreMock />
              <figcaption>
                <b>1</b> Tu cliente arma el pedido
              </figcaption>
            </figure>
            <svg className="lp-arrow" viewBox="0 0 80 40" aria-hidden>
              <path d="M4 30 C 26 4, 52 4, 72 22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="4 5" />
              <path d="M64 24 L73 23 L70 14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <figure className="lp-ph b">
              <WhatsAppMock />
              <figcaption>
                <b>2</b> Te llega así a tu WhatsApp
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* ---------- Cómo empezar ---------- */}
      <section className="lp-wrap lp-steps">
        <div className="lp-step">
          <span className="lp-step-ic">
            <MessageCircle />
          </span>
          <div>
            <strong>1. Nos escribís</strong>
            <p>Nos pasás tu menú o catálogo, tu logo y tus precios. Si no tenés fotos, te ayudamos.</p>
          </div>
        </div>
        <div className="lp-step">
          <span className="lp-step-ic">
            <Store />
          </span>
          <div>
            <strong>2. Te armamos la tienda gratis</strong>
            <p>Con tu marca y tus colores, en el día. El armado no tiene costo.</p>
          </div>
        </div>
        <div className="lp-step">
          <span className="lp-step-ic">
            <Pencil />
          </span>
          <div>
            <strong>3. Recibís pedidos y la manejás vos</strong>
            <p>Compartís el link y listo. Precios, productos y horarios los cambiás vos cuando quieras.</p>
          </div>
        </div>
      </section>

      {/* ---------- Plan Básico ---------- */}
      <PlanBlock
        id="basico"
        kind="basic"
        name="Plan Básico"
        title="Todo para vender por WhatsApp"
        lead="Tu tienda online, los pedidos ordenados en tu WhatsApp y un panel para manejarla vos solo."
        pts={BASIC_PTS}
        slides={BASIC_SLIDES}
        cta={wa && contact(`Hola, quiero mi tienda en ${brand}`)}
        ctaText="Quiero mi tienda"
        tryLink={demo ? `/${demo}` : undefined}
        tryText="Probar la tienda de ejemplo"
      />

      {/* ---------- Plan Premium ---------- */}
      <PlanBlock
        id="premium"
        kind="premium"
        name="Plan Premium"
        title="Atendé la hora pico sin perder un pedido"
        lead="Todo lo del Básico, más las herramientas para organizar la cocina, avisar a tus clientes y saber cuánto vendés."
        pts={PREMIUM_PTS}
        slides={PREMIUM_SLIDES}
        cta={wa && contact(`Hola, quiero mi tienda Premium en ${brand}`)}
        ctaText="Quiero mi tienda"
        tryLink={demo ? `/${demo}` : undefined}
        tryText="Probar la tienda de ejemplo"
        note={
          trialDays > 0 ? (
            <>
              <Gift /> <span><b>Probalo gratis:</b> con el plan Básico tenés los primeros {trialDays} días de Premium completo, sin pagar de más.</span>
            </>
          ) : undefined
        }
      />

      {/* ---------- Turnos online: otra app ---------- */}
      <div className="lp-wrap lp-other">
        <span>¿No vendés productos, sino que das turnos?</span>
      </div>
      <PlanBlock
        id="turnos"
        kind="turnos"
        name="Turnos online"
        sub="Otra app, para quienes agendan"
        title="Tus clientes reservan su turno solos"
        lead="Para barberías, peluquerías, uñas, tatuajes, masajes y estética. No es un agregado de la tienda: es una app propia, pensada para agendar."
        pts={TURNOS_PTS}
        slides={TURNOS_SLIDES}
        cta={wa && contact(`Hola, quiero turnos online en ${brand}`)}
        ctaText="Quiero turnos online"
        tryLink={bookingDemo ? `/${bookingDemo}` : undefined}
        tryText="Probar la barbería de ejemplo"
      />

      {/* ---------- Precios ---------- */}
      <section id="planes" className="lp-section">
        <div className="lp-wrap">
          <div className="lp-sec-head">
            <span className="lp-eyebrow">Precios</span>
            <h2>Armado sin cargo. Solo pagás la mensualidad.</h2>
            <p>Sin comisiones por pedido. Pagando varios meses juntos, ahorrás.</p>
          </div>
          {plans.length > 0 && <Pricing plans={plans} discounts={platform?.prepayDiscounts ?? DEFAULT_PREPAY} trialDays={trialDays} contact={contact} brand={brand} />}
        </div>
      </section>

      {/* ---------- Preguntas ---------- */}
      <section className="lp-section">
        <div className="lp-wrap lp-narrow">
          <div className="lp-sec-head">
            <span className="lp-eyebrow">Dudas</span>
            <h2>Preguntas frecuentes</h2>
          </div>
          <div className="lp-faq">
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q} <ChevronDown />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-wrap">
        <div className="lp-final">
          <Sparkles />
          <h2>¿Armamos tu tienda?</h2>
          <p>Escribinos, te la dejamos lista sin cargo y empezás a recibir pedidos o turnos por WhatsApp.</p>
          <div className="lp-ctas center">
            {wa && (
              <a className="lp-btn wa" href={contact(`Hola, quiero mi tienda en ${brand}`)} target="_blank" rel="noreferrer">
                <WhatsAppIcon size={19} /> Escribinos por WhatsApp
              </a>
            )}
            {demo && (
              <Link className="lp-btn light" to={`/${demo}`} state={{ from: 'geskko' }}>
                <Smartphone size={18} /> Ver tienda de ejemplo
              </Link>
            )}
          </div>
        </div>
      </section>

      <footer className="lp-foot">
        <div className="lp-wrap lp-foot-in">
          <span className="lp-brand small">
            <span className="brand-mark">{brand.slice(0, 1)}</span>
            {brand}
          </span>
          <span className="lp-foot-links">
            {platform?.contactEmail && (
              <a href={`mailto:${platform.contactEmail}`}>
                <Mail size={14} /> {platform.contactEmail}
              </a>
            )}
            <Link to="/terminos">Términos</Link>
            <Link to="/privacidad">Privacidad</Link>
            <Link to="/login">Ingresar</Link>
          </span>
        </div>
      </footer>

      {wa && (
        <div className={`lp-sticky${sticky ? '' : ' off'}`}>
          <a className="lp-btn wa block" href={contact(`Hola, quiero mi tienda en ${brand}`)} target="_blank" rel="noreferrer">
            <WhatsAppIcon size={19} /> Quiero mi tienda · armado sin cargo
          </a>
        </div>
      )}
    </div>
  );
}

type Kind = 'basic' | 'premium' | 'turnos';

/** Un plan entero: banda con el nombre, qué trae, “Quiero…”, muestras y probar el ejemplo. */
function PlanBlock(props: { id: string; kind: Kind; name: string; sub?: string; title: string; lead: string; pts: [string, string][]; slides: Slide[]; cta?: string | false; ctaText: string; tryLink?: string; tryText: string; note?: ReactNode }) {
  const { id, kind, name, sub, title, lead, pts, slides, cta, ctaText, tryLink, tryText, note } = props;
  const Icon = kind === 'premium' ? Crown : kind === 'turnos' ? CalendarDays : Store;
  return (
    <section id={id} className={`lp-pb ${kind}`}>
      <div className="lp-pb-band">
        <div className="lp-wrap lp-pb-band-in">
          <span className="lp-pb-ic">
            <Icon />
          </span>
          <div>
            <span className="lp-pb-name">{name}</span>
            <span className="lp-pb-sub">{sub ?? 'Así es el plan, por dentro'}</span>
          </div>
        </div>
      </div>
      <div className="lp-wrap lp-pb-body">
        <h2>{title}</h2>
        <p className="lp-pb-lead">{lead}</p>
        <ul className="lp-pb-pts">
          {pts.map(([b, d]) => (
            <li key={b}>
              <Check />
              <span>
                <b>{b}</b>
                <small>{d}</small>
              </span>
            </li>
          ))}
        </ul>
        {cta && (
          <a className="lp-btn wa lp-pb-cta" href={cta} target="_blank" rel="noreferrer">
            <WhatsAppIcon size={19} /> {ctaText}
          </a>
        )}
        <div className="lp-pb-sample">
          <span>Muestras reales del {kind === 'turnos' ? 'sistema de turnos' : name}</span>
        </div>
        <Carousel slides={slides} />
        {note && <div className="lp-trial">{note}</div>}
        {tryLink && (
          <div className="lp-pb-try">
            <Link className="lp-btn ghost" to={tryLink} state={{ from: 'geskko' }}>
              <Smartphone size={18} /> {tryText} <ArrowRight size={17} />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}

/** Carrusel de 3 capturas: se ve un cuarto de la siguiente para invitar a deslizar. */
function Carousel({ slides }: { slides: Slide[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(0);
  const goTo = (i: number) => {
    const el = track.current?.children[Math.max(0, Math.min(slides.length - 1, i))] as HTMLElement | undefined;
    if (el && track.current) track.current.scrollTo({ left: el.offsetLeft - track.current.offsetLeft, behavior: 'smooth' });
  };
  const onScroll = () => {
    const t = track.current;
    if (!t) return;
    const kids = [...t.children] as HTMLElement[];
    let i = 0;
    kids.forEach((k, j) => {
      if (k.offsetLeft - t.offsetLeft <= t.scrollLeft + k.offsetWidth / 2) i = j;
    });
    if (t.scrollLeft + t.clientWidth >= t.scrollWidth - 4) i = kids.length - 1;
    setIdx(i);
  };
  return (
    <div className="lp-car">
      <div className="lp-track" ref={track} onScroll={onScroll}>
        {slides.map((s, i) => (
          <article key={s.img} className="lp-slide" aria-roledescription="diapositiva" aria-label={`${i + 1} de ${slides.length}: ${s.t}`} onClick={() => i !== idx && goTo(i)}>
            <div className="lp-shot">
              <img src={`/landing/m/${s.img}.webp`} alt={s.t} loading="lazy" width={390} height={720} />
            </div>
            <div className="lp-slide-text">
              <span className="lp-slide-tag">
                {i + 1}/{slides.length} · {s.tag}
              </span>
              <h3>{s.t}</h3>
              <p>{s.d}</p>
            </div>
          </article>
        ))}
      </div>
      <div className="lp-car-nav">
        <button type="button" aria-label="Anterior" onClick={() => goTo(idx - 1)} disabled={idx === 0}>
          <ChevronLeft />
        </button>
        <div className="lp-dots">
          {slides.map((s, i) => (
            <button key={s.img} type="button" aria-label={`Ver ${s.t}`} className={i === idx ? 'on' : ''} onClick={() => goTo(i)} />
          ))}
        </div>
        <button type="button" aria-label="Siguiente" onClick={() => goTo(idx + 1)} disabled={idx === slides.length - 1}>
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}

const TERMS = [1, 3, 6, 12];
const TURNOS_FEATURES = ['Servicios con precio y duración', 'Reservas online sin que se pisen', 'Agenda del día en tu panel', 'La reserva te llega por WhatsApp', 'Horarios, feriados y anticipación a tu medida'];

function Pricing({ plans, discounts, trialDays, contact, brand }: { plans: { code: string; name: string; priceMonthly: number; description: string; features: string[] }[]; discounts: Record<string, number>; trialDays: number; contact: (t: string) => string | undefined; brand: string }) {
  const [months, setMonths] = useState(1);
  const basic = plans.find((p) => p.code === 'basic');
  // Turnos online es otra app: se cobra igual que el Básico (agenda, reservas y WhatsApp incluidos).
  const cards = basic ? [...plans, { code: 'turnos', name: 'Turnos online', priceMonthly: basic.priceMonthly, description: 'Para barberías, peluquerías, uñas y todo servicio con horario.', features: TURNOS_FEATURES }] : plans;
  return (
    <>
      <div className="lp-terms" role="radiogroup" aria-label="Cantidad de meses">
        {TERMS.map((m) => {
          const pct = prepayPrice(100, m, discounts).percent;
          return (
            <button key={m} type="button" role="radio" aria-checked={months === m} className={months === m ? 'on' : ''} onClick={() => setMonths(m)}>
              {m === 1 ? 'Mensual' : `${m} meses`}
              {pct > 0 && <small>-{pct} %</small>}
            </button>
          );
        })}
      </div>
      <div className="lp-plans">
        {cards.map((p) => {
          const q = prepayPrice(p.priceMonthly, months, discounts);
          const isPremium = p.code === 'premium';
          const isTurnos = p.code === 'turnos';
          const href = contact(`Hola, quiero ${isTurnos ? 'Turnos online' : `el plan ${p.name}`}${months > 1 ? ` pagando ${months} meses` : ''} de ${brand}`);
          return (
            <div key={p.code} className={`lp-plan${isPremium ? ' featured' : ''}${isTurnos ? ' turnos' : ''}`}>
              {isPremium && <span className="lp-ribbon">El más completo</span>}
              {isTurnos && <span className="lp-ribbon turnos">Otra app · para turnos</span>}
              <h3>
                {isPremium && <Crown size={18} />}
                {isTurnos && <CalendarDays size={18} />} {p.name}
              </h3>
              <div className="lp-price">
                {money(Math.floor(q.total / months))}
                <span>/mes</span>
              </div>
              <div className="lp-price-sub">
                {months === 1 ? (
                  'Pagás mes a mes'
                ) : (
                  <>
                    {money(q.total)} cada {months} meses
                    {q.percent > 0 && <b> · ahorrás {money(q.full - q.total)}</b>}
                  </>
                )}
              </div>
              <div className="lp-free">
                <Gift size={15} /> {isTurnos ? 'Te lo armamos sin cargo' : 'Armado de la tienda sin cargo'}
              </div>
              {p.code === 'basic' && trialDays > 0 && (
                <div className="lp-free violet">
                  <Crown size={15} /> Incluye {trialDays} días de Premium gratis
                </div>
              )}
              <p>{p.description}</p>
              <ul>
                {p.features.map((f) => (
                  <li key={f}>
                    <Check /> {f}
                  </li>
                ))}
              </ul>
              {href && (
                <a className={`lp-btn block ${isPremium ? 'dark' : 'wa'}`} href={href} target="_blank" rel="noreferrer">
                  <WhatsAppIcon size={18} /> {isTurnos ? 'Quiero turnos online' : `Quiero el ${p.name}`}
                </a>
              )}
            </div>
          );
        })}
      </div>
      <p className="lp-fine">Precios en pesos argentinos. Pagás con Mercado Pago, transferencia o cualquier app. Cambiás de plan cuando quieras.</p>
    </>
  );
}
