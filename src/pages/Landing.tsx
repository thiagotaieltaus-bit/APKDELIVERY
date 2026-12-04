import { ArrowRight, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Crown, Gift, Mail, MessageCircle, Pencil, Smartphone, Sparkles, Store } from 'lucide-react';
import { useRef, useState } from 'react';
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
  t: string;
  d: string;
  pts: string[];
}
interface Module {
  key: string;
  label: string;
  slides: Slide[];
}

const BASIC: Module[] = [
  {
    key: 'tienda',
    label: 'Tu tienda',
    slides: [
      { img: 'tienda', t: 'Tu tienda online, con tu marca', d: 'Tu logo, tus colores y tus productos con foto. Se abre desde un link: nadie descarga nada.', pts: ['Botón de Instagram que lleva a tu perfil', 'Horario, envío y retiro a la vista', 'Funciona en cualquier celular'] },
      { img: 'producto', t: 'Elegir es facilísimo', d: 'Tamaños, gustos y extras con su precio. El cliente arma su pedido sin preguntarte nada.', pts: ['Variantes obligatorias u opcionales', 'Aclaraciones por producto', '“Agotado” con un toque'] },
    ],
  },
  {
    key: 'pedidos',
    label: 'Pedidos por WhatsApp',
    slides: [
      { img: 'carrito', t: 'El pedido sale completo y sin errores', d: 'Envío por zona, retiro, horario y medio de pago. El total lo calcula el sistema.', pts: ['Efectivo, transferencia, Mercado Pago o tarjeta', 'Monto mínimo y costo de envío por zona', 'Te llega a tu WhatsApp, listo para responder'] },
    ],
  },
  {
    key: 'panel',
    label: 'Lo manejás vos',
    slides: [
      { img: 'panel-productos', t: 'Cambiás precios y productos en segundos', d: 'Desde tu celular: agregás productos con foto, cambiás precios, ordenás y ocultás. Se ve al instante.', pts: ['Sin depender de nadie', 'Fotos desde la galería del celular', 'Vista previa mientras editás'] },
      { img: 'panel-inicio', t: 'Abrís y cerrás cuando quieras', d: 'Horarios por día, feriados con aviso y un botón para cerrar hoy o abrir fuera de horario.', pts: ['“Hoy cerramos por inventario” con motivo', 'Abrir un rato extra con un toque', 'Feriados cargados de antemano'] },
      { img: 'compartir', t: 'Link y QR para compartir', d: 'Pegalo en tu bio de Instagram, mandalo por WhatsApp o imprimí el QR para el mostrador.', pts: ['QR listo para imprimir', 'Link corto con el nombre de tu negocio'] },
    ],
  },
];

const PREMIUM: Module[] = [
  {
    key: 'tablero',
    label: 'Tablero en vivo',
    slides: [
      { img: 'tablero', t: 'Todos los pedidos ordenados, en vivo', d: 'Cada pedido pasa por cuatro pasos con un toque: nuevo, aceptado, en camino y entregado. El cliente lo ve al instante.', pts: ['Reloj grande y cuánto espera cada pedido', 'Vista Reparto con la dirección y cuánto cobrar', 'Suena cuando entra uno nuevo', 'Casilla de cobrado en cada pedido'] },
    ],
  },
  {
    key: 'cocina',
    label: 'Cocina',
    slides: [
      { img: 'cocina', t: 'Qué hay que preparar, sumado', d: 'La cocina ve el total de cada producto de todos los pedidos abiertos: “7 Muzzarella, 3 docenas de empanadas”.', pts: ['Separado por gusto y tamaño', 'Con el número de pedido de cada uno', 'Cola de pedidos en orden de llegada'] },
    ],
  },
  {
    key: 'avisos',
    label: 'Avisos por WhatsApp',
    slides: [
      { img: 'avisos', t: 'Le avisás al cliente en un toque', d: 'Mensajes listos: “recibimos tu pedido”, “salió”, “está listo para retirar”. Se abre WhatsApp con el texto escrito.', pts: ['Mensajes rápidos editables', 'Ticket del pedido para imprimir', 'Link de seguimiento incluido'] },
      { img: 'seguimiento', t: 'Tu cliente sigue su pedido', d: 'Una página con el estado en vivo. Menos “¿falta mucho?” en el chat.', pts: ['Se actualiza sola', 'Con tu marca y tus colores'] },
    ],
  },
  {
    key: 'promos',
    label: 'Promos y stock',
    slides: [
      { img: 'promos', t: 'Promociones que se aplican solas', d: '2x1, 3x2, segunda unidad al 50 %, descuento por producto o por pagar en efectivo.', pts: ['Por día de la semana y con fecha de fin', 'El cliente ve el ahorro en el carrito', 'El descuento llega detallado en el pedido'] },
      { img: 'stock', t: 'Control de stock por unidades', d: 'Opcional: cargás cuántas unidades tenés y se descuentan con cada pedido. Al llegar a cero, “Agotado”.', pts: ['“¡Quedan 3!” en la tienda', 'Si cancelás, la unidad vuelve', 'Lo activás solo en los productos que querés'] },
    ],
  },
  {
    key: 'ventas',
    label: 'Ventas y Excel',
    slides: [
      { img: 'ventas', t: 'Cuánto vendiste, día por día', d: 'Facturado, cobrado, ticket promedio, medios de pago y productos más pedidos. Hoy, la semana, el mes o las fechas que elijas.', pts: ['Excel con todo para tu contador', 'Ventas por día, pedido por pedido y por producto', 'Clientes y horarios con más ventas'] },
    ],
  },
];

const FAQ: [string, string][] = [
  ['¿Cuánto cuesta armar la tienda?', 'Nada. Te la armamos sin cargo con tu menú, tus fotos y tu marca. Solo pagás la mensualidad del plan.'],
  ['¿Después la puedo manejar yo solo?', 'Sí. Desde tu celular cambiás precios, agregás productos con foto, ponés promociones y abrís o cerrás la tienda. No dependés de nadie.'],
  ['¿Sirve para turnos (barbería, uñas, masajes)?', 'Sí. En vez de pedidos, tus clientes eligen el servicio, el día y un horario libre. Cada servicio tiene su duración y no se pisan dos turnos. La reserva te llega por WhatsApp y la ves en tu agenda.'],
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
  const basic = plans.find((p) => p.code === 'basic');
  const premium = plans.find((p) => p.code === 'premium');
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  const contact = (text: string) => (wa ? waLink(wa, text) : undefined);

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
              Funciones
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
              {demo ? (
                <Link className="lp-btn ghost" to={`/${demo}`} state={{ from: 'geskko' }}>
                  Probar la tienda de ejemplo <ArrowRight size={17} />
                </Link>
              ) : (
                <button type="button" className="lp-btn ghost" onClick={() => go('planes')}>
                  Ver precios <ArrowRight size={17} />
                </button>
              )}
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

      {/* ---------- Básico ---------- */}
      <section id="basico" className="lp-section">
        <div className="lp-wrap">
          <div className="lp-sec-head">
            <PlanTag name="Plan Básico" price={basic?.priceMonthly} />
            <h2>Todo para vender por WhatsApp</h2>
            <p>Tu tienda online, los pedidos ordenados en tu WhatsApp y un panel para manejarla vos solo.</p>
          </div>
          <Modules modules={BASIC} />
        </div>
      </section>

      {/* ---------- Premium ---------- */}
      <section id="premium" className="lp-section lp-premium">
        <div className="lp-wrap">
          <div className="lp-sec-head">
            <PlanTag name="Plan Premium" price={premium?.priceMonthly} premium />
            <h2>Atendé la hora pico sin perder un pedido</h2>
            <p>Todo lo del Básico, más las herramientas para organizar la cocina, avisar a tus clientes y saber cuánto vendés.</p>
          </div>
          <Modules modules={PREMIUM} premium />
          {trialDays > 0 && (
            <div className="lp-trial">
              <Gift />
              <span>
                <b>Probalo gratis:</b> con el plan Básico tenés los primeros {trialDays} días de Premium completo, sin pagar de más.
              </span>
            </div>
          )}
        </div>
      </section>

      {/* ---------- Turnos ---------- */}
      <section id="turnos" className="lp-section">
        <div className="lp-wrap lp-turnos">
          <div className="lp-turnos-text">
            <span className="lp-eyebrow">
              <CalendarDays size={14} /> Turnos online · incluido en los dos planes
            </span>
            <h2>¿Das turnos? Tus clientes reservan solos.</h2>
            <p>Para barberías, peluquerías, uñas, tatuajes, masajes, estética y cualquier servicio con horario.</p>
            <ul className="lp-checks">
              <li>
                <Check /> <span><b>Eligen servicio, día y horario libre</b> desde el celular, a cualquier hora</span>
              </li>
              <li>
                <Check /> <span><b>Nunca se pisan dos turnos:</b> cada servicio tiene su duración y los horarios ocupados desaparecen</span>
              </li>
              <li>
                <Check /> <span>La reserva te llega <b>por WhatsApp</b> y la ves en tu <b>agenda</b> del panel</span>
              </li>
              <li>
                <Check /> <span>Vos decidís tus horarios, cuántos atienden a la vez y con cuánta anticipación se reserva</span>
              </li>
            </ul>
            <div className="lp-ctas">
              {wa && (
                <a className="lp-btn wa" href={contact(`Hola, quiero turnos online en ${brand}`)} target="_blank" rel="noreferrer">
                  <WhatsAppIcon size={19} /> Quiero turnos online
                </a>
              )}
              {bookingDemo && (
                <Link className="lp-btn ghost" to={`/${bookingDemo}`} state={{ from: 'geskko' }}>
                  Probar la barbería de ejemplo <ArrowRight size={17} />
                </Link>
              )}
            </div>
          </div>
          <div className="lp-turnos-shot">
            <img src="/landing/m/turnos.webp" alt="Elegir día y horario del turno desde el celular" loading="lazy" width={390} height={720} />
          </div>
        </div>
      </section>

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
          <p>Escribinos, te la dejamos lista sin cargo y empezás a recibir pedidos por WhatsApp.</p>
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
        <div className="lp-sticky">
          <a className="lp-btn wa block" href={contact(`Hola, quiero mi tienda en ${brand}`)} target="_blank" rel="noreferrer">
            <WhatsAppIcon size={19} /> Quiero mi tienda · armado sin cargo
          </a>
        </div>
      )}
    </div>
  );
}

/** Módulos con pestañas y un carrusel de capturas (se desliza con el dedo). */
function Modules({ modules, premium }: { modules: Module[]; premium?: boolean }) {
  const slides = modules.flatMap((m) => m.slides.map((s) => ({ ...s, mod: m.key })));
  const track = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(0);
  const active = slides[idx]?.mod;

  const goTo = (i: number) => {
    const el = track.current?.children[Math.max(0, Math.min(slides.length - 1, i))] as HTMLElement | undefined;
    if (el && track.current) track.current.scrollTo({ left: el.offsetLeft - track.current.offsetLeft, behavior: 'smooth' });
  };
  const onScroll = () => {
    const t = track.current;
    if (!t) return;
    const kids = [...t.children] as HTMLElement[];
    const x = t.scrollLeft + 8;
    let i = 0;
    kids.forEach((k, j) => {
      if (k.offsetLeft - t.offsetLeft <= x) i = j;
    });
    if (t.scrollLeft + t.clientWidth >= t.scrollWidth - 4) i = kids.length - 1;
    setIdx(i);
  };

  return (
    <div className={`lp-mods${premium ? ' premium' : ''}`}>
      <div className="lp-tabs" role="tablist">
        {modules.map((m) => (
          <button key={m.key} type="button" role="tab" aria-selected={active === m.key} className={active === m.key ? 'on' : ''} onClick={() => goTo(slides.findIndex((s) => s.mod === m.key))}>
            {m.label}
          </button>
        ))}
      </div>
      <div className="lp-track" ref={track} onScroll={onScroll}>
        {slides.map((s, i) => (
          <article key={s.img} className="lp-slide" aria-roledescription="diapositiva" aria-label={`${i + 1} de ${slides.length}`}>
            <div className="lp-shot">
              <img src={`/landing/m/${s.img}.webp`} alt={s.t} loading="lazy" width={390} height={720} />
            </div>
            <div className="lp-slide-text">
              <h3>{s.t}</h3>
              <p>{s.d}</p>
              <ul>
                {s.pts.map((p) => (
                  <li key={p}>
                    <Check /> {p}
                  </li>
                ))}
              </ul>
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

function Pricing({ plans, discounts, trialDays, contact, brand }: { plans: { code: string; name: string; priceMonthly: number; description: string; features: string[] }[]; discounts: Record<string, number>; trialDays: number; contact: (t: string) => string | undefined; brand: string }) {
  const [months, setMonths] = useState(1);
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
        {plans.map((p) => {
          const q = prepayPrice(p.priceMonthly, months, discounts);
          const isPremium = p.code === 'premium';
          const href = contact(`Hola, quiero el plan ${p.name}${months > 1 ? ` pagando ${months} meses` : ''} de ${brand}`);
          return (
            <div key={p.code} className={`lp-plan${isPremium ? ' featured' : ''}`}>
              {isPremium && <span className="lp-ribbon">El más completo</span>}
              <h3>
                {isPremium && <Crown size={18} />} {p.name}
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
                <Gift size={15} /> Armado de la tienda sin cargo
              </div>
              {!isPremium && trialDays > 0 && (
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
                  <WhatsAppIcon size={18} /> Quiero el {p.name}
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

/** Nombre del plan y precio, grandes y claros. */
function PlanTag({ name, price, premium }: { name: string; price?: number; premium?: boolean }) {
  return (
    <div className={`lp-plan-tag${premium ? ' premium' : ''}`}>
      <span className="n">
        {premium && <Crown size={20} />} {name}
      </span>
      {price !== undefined && (
        <span className="p">
          {money(price)} <small>por mes</small>
        </span>
      )}
    </div>
  );
}
