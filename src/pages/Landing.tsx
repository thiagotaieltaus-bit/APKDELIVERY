import { ArrowRight, BellRing, Check, Clock, Crown, MessageCircle, Pencil, QrCode, ShoppingCart, Smartphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { DemoBanner, useAsync } from '../components/ui';
import { money, waLink } from '../lib/domain';

const FEATURES = [
  { icon: ShoppingCart, tone: 'blue', t: 'Pedido armado', d: 'Carrito con variantes y extras, envío o retiro y medio de pago. Te llega ordenado a WhatsApp.' },
  { icon: Pencil, tone: 'violet', t: 'Lo editás vos', d: 'Precios, fotos, sin stock, horarios y “cerrar por hoy”, desde tu panel.' },
  { icon: QrCode, tone: 'orange', t: 'Link y QR', d: 'Para la bio de Instagram, los estados y el mostrador. Sin descargar apps.' },
  { icon: BellRing, tone: 'green', t: 'Pedidos en vivo', d: 'Con Premium ves los pedidos entrar, cambiás el estado y avisás al cliente en un toque.' },
  { icon: Smartphone, tone: 'teal', t: 'Pensado para el celular', d: 'Rápida y liviana. Se instala en el teléfono como una app.' },
  { icon: Clock, tone: 'red', t: 'Lista en el día', d: 'Cargamos tu menú y tu marca. Empezás a vender sin tocar nada técnico.' },
];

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

export default function Landing() {
  const { data } = useAsync(() => Promise.all([api.getPlatform(), api.listPlans(), findDemo()]), []);
  const demo = data?.[2] ?? null;
  const platform = data?.[0];
  const plans = data?.[1] ?? [];
  return (
    <div className="landing">
      <DemoBanner />
      <header className="land-nav">
        <div className="land-wrap spread">
          <Link to="/" className="row" style={{ color: 'inherit', fontWeight: 800, gap: 10 }}>
            <span className="brand-mark">{(platform?.brandName ?? 'T').slice(0, 1)}</span>
            {platform?.brandName ?? ''}
          </Link>
          <div className="row">
            <a href="#planes" className="btn ghost sm hide-sm">
              Planes
            </a>
            <Link className="btn sm" to="/login">
              Ingresar
            </Link>
          </div>
        </div>
      </header>

      <section className="land-hero">
        <div className="land-wrap land-hero-grid">
          <div className="stack" style={{ gap: '1.1rem' }}>
            <span className="badge premium anim-in" style={{ alignSelf: 'flex-start' }}>
              <MessageCircle /> Pedidos directo a tu WhatsApp
            </span>
            <h1 className="anim-in" style={{ '--i': 1 } as React.CSSProperties}>
              Tu tienda online, <span className="grad-text">con tu marca</span>, lista para vender hoy.
            </h1>
            <p className="muted anim-in" style={{ fontSize: '1.12rem', maxWidth: 520, '--i': 2 } as React.CSSProperties}>
              Tus clientes eligen del menú o catálogo, arman el pedido y te llega listo por WhatsApp. Vos manejás precios, fotos y horarios desde el celular.
            </p>
            <div className="row anim-in" style={{ '--i': 3 } as React.CSSProperties}>
              {demo && (
                <Link className="btn primary lg" to={`/${demo}`}>
                  Ver tienda de ejemplo <ArrowRight className="i-slide" />
                </Link>
              )}
              {platform?.adminWhatsapp && (
                <a className="btn wa lg" href={waLink(platform.adminWhatsapp, 'Hola, quiero mi tienda online')} target="_blank" rel="noreferrer">
                  <MessageCircle className="i-pop" /> Quiero la mía
                </a>
              )}
            </div>
            <div className="row muted small anim-in" style={{ '--i': 4 } as React.CSSProperties}>
              <Check size={16} color="var(--green)" /> Sin comisiones por pedido
              <Check size={16} color="var(--green)" /> Sin descargar apps
            </div>
          </div>
          {demo && (
          <div className="land-phone anim-pop">
            <div className="phone-frame">
              <iframe title="Tienda de ejemplo" src={`/${demo}`} loading="lazy" />
            </div>
          </div>
          )}
        </div>
      </section>

      <section className="land-wrap" style={{ padding: '3.5rem 16px 1rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div className="eyebrow">Todo incluido</div>
          <h2 style={{ fontSize: '1.9rem' }}>Lo que necesitás para vender online</h2>
        </div>
        <div className="grid3">
          {FEATURES.map((f, i) => (
            <div key={f.t} className="card hover anim-in" style={{ '--i': i } as React.CSSProperties}>
              <div className={`icon-tile tone-${f.tone}`} style={{ marginBottom: 12 }}>
                <f.icon />
              </div>
              <h3>{f.t}</h3>
              <p className="muted" style={{ margin: 0 }}>
                {f.d}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section id="planes" className="land-wrap" style={{ padding: '3.5rem 16px 4rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div className="eyebrow">Planes</div>
          <h2 style={{ fontSize: '1.9rem' }}>Simple y sin sorpresas</h2>
        </div>
        <div className="grid2" style={{ maxWidth: 820, margin: '0 auto' }}>
          {plans.map((p, i) => (
            <div key={p.code} className={`plan-card anim-in ${p.code === 'premium' ? 'featured' : ''}`} style={{ '--i': i } as React.CSSProperties}>
              <div className="spread">
                <h3 className="row" style={{ margin: 0 }}>
                  {p.code === 'premium' && <Crown size={18} color="#7c3aed" />} {p.name}
                </h3>
                {p.code === 'premium' && <span className="badge premium">Más elegido</span>}
              </div>
              <div className="price">
                {money(p.priceMonthly)}
                <span>/mes</span>
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                {p.description}
              </p>
              <ul>
                {p.features.map((f) => (
                  <li key={f}>
                    <Check size={16} /> {f}
                  </li>
                ))}
              </ul>
              {platform?.adminWhatsapp && (
                <a className={`btn block ${p.code === 'premium' ? 'primary' : ''}`} href={waLink(platform.adminWhatsapp, `Hola, me interesa el plan ${p.name}`)} target="_blank" rel="noreferrer">
                  Empezar con {p.name}
                </a>
              )}
            </div>
          ))}
        </div>
        {platform && platform.setupFee > 0 && (
          <p className="muted small" style={{ textAlign: 'center', marginTop: 18 }}>
            Instalación única (carga del menú y diseño con tu marca): {money(platform.setupFee)}
          </p>
        )}
      </section>
    </div>
  );
}
