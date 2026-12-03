import { ArrowRight, BarChart3, BellRing, Check, ChevronDown, Crown, Mail, Minus, Pencil, Smartphone, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { DemoBanner, useAsync, useAuth } from '../components/ui';
import { WhatsAppChat, WhatsAppIcon } from '../components/WhatsApp';
import { FridayCompare, PremiumShowcase } from '../components/PremiumShowcase';
import { money, waLink } from '../lib/domain';

/** Tienda que se muestra como ejemplo: la primera de estas que exista y esté activa. */
const DEMO_SLUGS = ['pizzeria-demo', 'la-pizzeria-demo', 'demo'];
async function findDemo(): Promise<string | null> {
  for (const slug of DEMO_SLUGS) {
    try {
      const st = await api.getStore(slug);
      if (st && st.products.length) return slug;
    } catch {
      /* sigue con la próxima */
    }
  }
  return null;
}

const BASIC = [
  { img: '/landing/tienda.webp', icon: Smartphone, t: 'Tu tienda con tu marca', d: 'Tu logo, tus colores y tus productos con fotos. Un link para Instagram y un QR para el mostrador.', phone: true },
  { img: '/landing/producto.webp', icon: Pencil, t: 'Pedidos armados, sin errores', d: 'Tamaños, extras, envío o retiro y medio de pago. El precio lo calcula el sistema.', phone: true },
  { img: '/landing/productos.webp', icon: Pencil, t: 'Lo editás vos, al instante', d: 'Precios, fotos, “sin stock”, horarios y “cerrar por hoy”. Ves cómo queda mientras lo cambiás.' },
];
const PREMIUM = [
  { img: '/landing/tablero.webp', icon: BellRing, t: 'Tablero de pedidos en vivo', d: 'Los pedidos entran con sonido. Los pasás de “Nuevo” a “Entregado” arrastrándolos.', wide: true },
  { img: '/landing/aviso.webp', icon: WhatsAppIcon, t: 'Avisás al cliente en un toque', d: 'Al cambiar el estado se abre WhatsApp con el mensaje listo: “Tu pedido salió”.', wide: true },
  { img: '/landing/seguimiento.webp', icon: Truck, t: 'Tu cliente sigue su pedido', d: 'Una página con el estado en vivo: aceptado, en preparación, en camino.', phone: true },
  { img: '/landing/ventas.webp', icon: BarChart3, t: 'Ventas del día y más pedidos', d: 'Cuánto vendiste hoy, ticket promedio, productos más pedidos e historial.', wide: true },
];
const COMPARE: [string, boolean, boolean][] = [
  ['Tienda online con tu marca, fotos y variantes', true, true],
  ['Pedidos armados directo a tu WhatsApp', true, true],
  ['Panel para editar precios, fotos, stock y horarios', true, true],
  ['Link y QR para Instagram y el mostrador', true, true],
  ['Tablero de pedidos en tiempo real con sonido', false, true],
  ['Avisos al cliente por WhatsApp con un toque', false, true],
  ['Página de seguimiento para tu cliente', false, true],
  ['Ventas del día, historial y más vendidos', false, true],
];
const FAQ: [string, string][] = [
  ['¿Necesito WhatsApp Business?', 'No. Funciona con el WhatsApp común o con Business. El pedido te llega como un mensaje normal, con todo escrito.'],
  ['¿Cobran comisión por pedido?', 'No. Pagás solo la cuota mensual del plan, vendas lo que vendas.'],
  ['¿Mis clientes tienen que descargar una app?', 'No. Entran a tu link desde el celular o la compu. Si quieren, la agregan a la pantalla de inicio como una app.'],
  ['¿Puedo cambiar precios y fotos yo solo?', 'Sí, desde tu panel, en el celular o la compu. Los cambios se ven al instante en la tienda.'],
  ['¿Qué pasa si me atraso con la cuota?', 'Tenés unos días de gracia y la tienda sigue andando. Si no se paga, se pausa sin borrar nada y vuelve sola cuando pagás.'],
  ['¿Puedo pasar de Básico a Premium?', 'Sí, cuando quieras. Tus pedidos ya están guardados, así que con Premium ves el historial desde el primer día.'],
];

export default function Landing() {
  const { session } = useAuth();
  const { data } = useAsync(() => Promise.all([api.getPlatform(), api.listPlans(), findDemo()]), []);
  const platform = data?.[0];
  const plans = data?.[1] ?? [];
  const demo = data?.[2] ?? null;
  const brand = platform?.brandName || 'Geskko';
  const wa = platform?.adminWhatsapp;
  const basic = plans.find((p) => p.code === 'basic');
  const premium = plans.find((p) => p.code === 'premium');
  const goPlans = () => document.getElementById('planes')?.scrollIntoView({ behavior: 'smooth' });

  return (
    <div className="landing">
      <DemoBanner />
      <header className="land-nav">
        <div className="land-wrap spread nowrap">
          <Link to="/" className="row nowrap" style={{ color: 'inherit', fontWeight: 800, gap: 10, fontSize: '1.15rem' }}>
            <span className="brand-mark">{brand.slice(0, 1)}</span>
            {brand}
          </Link>
          <div className="row nowrap">
            <Link className="btn ghost hide-sm" to={session ? (session.role === 'superadmin' ? '/admin' : '/panel') : '/login'}>
              {session ? 'Ir a mi panel' : 'Ingresar'}
            </Link>
            <button className="btn accent nav-plans" onClick={goPlans}>
              <Crown className="i-pop" /> Ver planes
            </button>
            {demo && (
              <Link className="btn primary hide-sm" to={`/${demo}`}>
                Ver tienda de ejemplo
              </Link>
            )}
          </div>
        </div>
      </header>

      <section className="land-hero">
        <div className="land-wrap land-hero-grid">
          <div className="stack" style={{ gap: '1.1rem' }}>
            <span className="wa-pill anim-in">
              <WhatsAppIcon size={16} /> Conectado con tu WhatsApp
            </span>
            <h1 className="anim-in" style={{ '--i': 1 } as React.CSSProperties}>
              Tu tienda online, <span className="grad-text">con tu marca</span>, y los pedidos llegan a tu WhatsApp.
            </h1>
            <p className="muted anim-in" style={{ fontSize: '1.12rem', maxWidth: 540, '--i': 2 } as React.CSSProperties}>
              Tus clientes eligen del menú o catálogo, arman el pedido y te llega listo por WhatsApp, con el total, la dirección y el medio de pago. Sin comisiones por pedido.
            </p>
            <div className="hero-ctas anim-in" style={{ '--i': 3 } as React.CSSProperties}>
              {demo && (
                <Link className="btn primary cta-xl" to={`/${demo}`}>
                  <Smartphone className="i-pop" />
                  <span>
                    Ver tienda de ejemplo
                    <small>Probala como si fueras un cliente</small>
                  </span>
                  <ArrowRight className="i-slide" />
                </Link>
              )}
              <button className="btn accent cta-lg" onClick={goPlans}>
                <Crown className="i-pop" /> Ver planes y precios
              </button>
            </div>
            <div className="row muted small anim-in" style={{ '--i': 4 } as React.CSSProperties}>
              <Check size={16} color="var(--green)" /> Sin comisiones por pedido
              <Check size={16} color="var(--green)" /> Sin descargar apps
              <Check size={16} color="var(--green)" /> Lista en el día
            </div>
          </div>
          {demo && (
            <Link to={`/${demo}`} className="land-phone anim-pop" title="Abrir la tienda de ejemplo">
              <div className="phone-frame">
                <iframe title="Tienda de ejemplo" src={`/${demo}`} loading="lazy" tabIndex={-1} />
              </div>
              <span className="phone-cta">
                Tocá para abrirla <ArrowRight size={15} />
              </span>
            </Link>
          )}
        </div>
      </section>

      {/* Cómo funciona con WhatsApp */}
      <section className="land-wrap land-section">
        <div className="wa-section">
          <div className="stack" style={{ gap: '1rem' }}>
            <div className="wa-logo">
              <WhatsAppIcon size={34} color="#fff" />
            </div>
            <h2 className="land-h2">Los pedidos te llegan a tu WhatsApp</h2>
            <p className="muted" style={{ margin: 0, fontSize: '1.05rem' }}>
              No tenés que aprender nada nuevo: seguís atendiendo por WhatsApp, pero cada pedido llega completo y ordenado.
            </p>
            <ol className="wa-steps">
              <li>
                <b>1</b>
                <span>
                  <strong>Tu cliente arma el pedido</strong> en tu tienda: productos, tamaños, extras, envío y forma de pago.
                </span>
              </li>
              <li>
                <b>2</b>
                <span>
                  <strong>Toca “Hacer pedido”</strong> y se abre su WhatsApp con todo escrito.
                </span>
              </li>
              <li>
                <b>3</b>
                <span>
                  <strong>Te llega a vos</strong> con el total calculado, la dirección y el número de pedido. Solo respondés.
                </span>
              </li>
            </ol>
            <p className="muted small" style={{ margin: 0 }}>
              Funciona con WhatsApp común o Business. No hace falta ninguna app extra.
            </p>
          </div>
          <WhatsAppChat />
        </div>
      </section>

      {/* Qué lográs con cada plan */}
      <section className="land-wrap land-section">
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div className="eyebrow">Qué lográs</div>
          <h2 className="land-h2">Con Básico ya vendés online</h2>
          <p className="muted" style={{ maxWidth: 620, margin: '0 auto' }}>
            Todo lo que necesitás para recibir pedidos ordenados por WhatsApp{basic ? `, por ${money(basic.priceMonthly)} al mes` : ''}.
          </p>
        </div>
        <div className="feature-shots">
          {BASIC.map((f, i) => (
            <Shot key={f.t} {...f} i={i} />
          ))}
        </div>

        <div className="premium-band">
          <div style={{ textAlign: 'center', marginBottom: '1.8rem' }}>
            <span className="badge premium" style={{ fontSize: '0.85rem', padding: '0.3rem 0.8rem' }}>
              <Crown /> Premium
            </span>
            <h2 className="land-h2" style={{ marginTop: 10 }}>
              Premium: dejá de perseguir pedidos en el chat
            </h2>
            <p className="muted" style={{ maxWidth: 640, margin: '0 auto' }}>
              Todo lo del Básico, más las herramientas para atender la hora pico sin errores: tablero en vivo, avisos en un toque, seguimiento para tu cliente y ventas del día{premium ? `. ${money(premium.priceMonthly)} al mes` : ''}.
            </p>
          </div>
          <PremiumShowcase />
          <FridayCompare />
          <div className="feature-shots premium" style={{ marginTop: '1.5rem' }}>
            {PREMIUM.filter((f) => /tablero|ventas/.test(f.img)).map((f, i) => (
              <Shot key={f.t} {...f} i={i} />
            ))}
          </div>
        </div>
      </section>

      {/* Planes */}
      <section id="planes" className="land-wrap land-section">
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div className="eyebrow">Planes</div>
          <h2 className="land-h2">Elegí tu plan</h2>
          <p className="muted">Sin comisiones por pedido. Cambiás de plan cuando quieras.</p>
        </div>
        <div className="plans-grid">
          {plans.map((p, i) => (
            <div key={p.code} className={`plan-card big anim-in ${p.code === 'premium' ? 'featured' : ''}`} style={{ '--i': i } as React.CSSProperties}>
              {p.code === 'premium' && <span className="plan-ribbon">Más completo</span>}
              <h3 className="row" style={{ margin: 0, fontSize: '1.3rem' }}>
                {p.code === 'premium' && <Crown size={20} color="#7c3aed" />} {p.name}
              </h3>
              <div className="price">
                {money(p.priceMonthly)}
                <span>/mes</span>
              </div>
              <p className="muted" style={{ margin: 0 }}>
                {p.description}
              </p>
              <ul>
                {p.features.map((f) => (
                  <li key={f}>
                    <Check size={17} /> {f}
                  </li>
                ))}
              </ul>
              {wa && (
                <a className={`btn lg block ${p.code === 'premium' ? 'primary' : ''}`} href={waLink(wa, `Hola, me interesa el plan ${p.name} de ${brand}`)} target="_blank" rel="noreferrer">
                  <WhatsAppIcon size={18} /> Quiero el plan {p.name}
                </a>
              )}
            </div>
          ))}
        </div>
        {platform && platform.setupFee > 0 && (
          <p className="muted small" style={{ textAlign: 'center', marginTop: 18 }}>
            Instalación única (cargamos tu menú y armamos el diseño con tu marca): {money(platform.setupFee)}
          </p>
        )}

        <div className="table-wrap compare" style={{ maxWidth: 860, margin: '2rem auto 0' }}>
          <table>
            <thead>
              <tr>
                <th>Qué incluye</th>
                <th className="c">{basic?.name ?? 'Básico'}</th>
                <th className="c">{premium?.name ?? 'Premium'}</th>
              </tr>
            </thead>
            <tbody>
              {COMPARE.map(([t, b, p]) => (
                <tr key={t}>
                  <td>{t}</td>
                  <td className="c">{b ? <Check className="yes" /> : <Minus className="no" />}</td>
                  <td className="c">{p ? <Check className="yes" /> : <Minus className="no" />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Preguntas frecuentes */}
      <section className="land-wrap land-section" style={{ maxWidth: 860 }}>
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <div className="eyebrow">Dudas</div>
          <h2 className="land-h2">Preguntas frecuentes</h2>
        </div>
        <div className="faq">
          {FAQ.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q} <ChevronDown />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="land-wrap land-section">
        <div className="final-cta">
          <h2 className="land-h2" style={{ color: '#fff' }}>
            ¿Lo probamos con tu negocio?
          </h2>
          <p style={{ color: 'rgb(255 255 255 / .85)', margin: 0 }}>Te armamos la tienda con tu marca y tu menú. Empezás a recibir pedidos en el día.</p>
          <div className="row" style={{ justifyContent: 'center', marginTop: 8 }}>
            {wa && (
              <a className="btn wa cta-lg" href={waLink(wa, `Hola, quiero mi tienda en ${brand}`)} target="_blank" rel="noreferrer">
                <WhatsAppIcon size={20} /> Escribinos por WhatsApp
              </a>
            )}
            {demo && (
              <Link className="btn cta-lg" to={`/${demo}`}>
                <Smartphone /> Ver tienda de ejemplo
              </Link>
            )}
          </div>
        </div>
      </section>

      <footer className="land-foot">
        <div className="land-wrap spread">
          <span className="row nowrap" style={{ gap: 8, fontWeight: 700 }}>
            <span className="brand-mark" style={{ width: 26, height: 26, borderRadius: 8, fontSize: 13 }}>
              {brand.slice(0, 1)}
            </span>
            {brand}
          </span>
          <span className="row small">
            {platform?.contactEmail && (
              <a href={`mailto:${platform.contactEmail}`} className="row nowrap" style={{ gap: 4 }}>
                <Mail size={14} /> {platform.contactEmail}
              </a>
            )}
            <Link to="/terminos">Términos</Link>
            <Link to="/privacidad">Privacidad</Link>
            <Link to="/login">Ingresar</Link>
          </span>
        </div>
      </footer>

      {demo && (
        <div className="mobile-cta">
          <Link className="btn primary lg block" to={`/${demo}`}>
            <Smartphone /> Ver tienda de ejemplo
          </Link>
        </div>
      )}
    </div>
  );
}

function Shot({ img, icon: Icon, t, d, phone, wide, i }: { img: string; icon: React.ComponentType<{ size?: number }>; t: string; d: string; phone?: boolean; wide?: boolean; i: number }) {
  return (
    <figure className={`shot anim-in ${phone ? 'is-phone' : ''} ${wide ? 'is-wide' : ''}`} style={{ '--i': i } as React.CSSProperties}>
      <div className="shot-img">
        <img src={img} alt={t} loading="lazy" />
      </div>
      <figcaption>
        <span className="icon-tile sm tone-blue">
          <Icon size={16} />
        </span>
        <span>
          <strong>{t}</strong>
          <span className="muted small">{d}</span>
        </span>
      </figcaption>
    </figure>
  );
}

