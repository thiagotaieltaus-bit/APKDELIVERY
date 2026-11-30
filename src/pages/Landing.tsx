import { Link } from 'react-router-dom';
import { api } from '../api';
import { DemoBanner, useAsync } from '../components/ui';
import { money, waLink } from '../lib/domain';

/** Página de venta básica (Fase 7 la completa con capturas y preguntas frecuentes). */
export default function Landing() {
  const { data } = useAsync(() => Promise.all([api.getPlatform(), api.listPlans()]), []);
  const platform = data?.[0];
  const plans = data?.[1] ?? [];
  return (
    <>
      <DemoBanner />
      <div style={{ maxWidth: 980, margin: '0 auto', padding: '32px 16px 64px' }}>
        <header className="spread" style={{ marginBottom: 40 }}>
          <strong style={{ fontSize: '1.2rem' }}>{platform?.brandName ?? ''}</strong>
          <Link className="btn sm" to="/login">
            Ingresar
          </Link>
        </header>
        <section style={{ textAlign: 'center', maxWidth: 680, margin: '0 auto 48px' }}>
          <h1 style={{ fontSize: 'clamp(1.8rem, 5vw, 2.6rem)' }}>Tu tienda online con pedidos por WhatsApp</h1>
          <p className="muted" style={{ fontSize: '1.1rem' }}>
            Tus clientes eligen del menú o catálogo, arman el pedido y te llega listo por WhatsApp. Vos editás precios, fotos y horarios desde el celular.
          </p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <Link className="btn primary" to="/pizzeria-demo">
              Ver tienda de ejemplo
            </Link>
            {platform?.adminWhatsapp && (
              <a className="btn wa" href={waLink(platform.adminWhatsapp, 'Hola, quiero mi tienda online')} target="_blank" rel="noreferrer">
                Quiero la mía
              </a>
            )}
          </div>
        </section>
        <section className="grid2" style={{ marginBottom: 48 }}>
          {[
            ['🛒', 'Pedido armado', 'Carrito con variantes y extras, envío o retiro, medio de pago. Llega ordenado a tu WhatsApp.'],
            ['✏️', 'Lo editás vos', 'Precios, fotos, sin stock, horarios y cerrar por hoy, desde tu panel.'],
            ['📲', 'Sin descargar apps', 'Un link y un QR para Instagram y el mostrador. Se instala en el celular como app.'],
            ['⚡', 'Pedidos en tiempo real', 'Con Premium ves los pedidos entrar, cambiás el estado y avisás al cliente en un toque.'],
          ].map(([i, t, d]) => (
            <div key={t} className="card">
              <div style={{ fontSize: 28 }}>{i}</div>
              <h3>{t}</h3>
              <p className="muted" style={{ margin: 0 }}>
                {d}
              </p>
            </div>
          ))}
        </section>
        <section>
          <h2 style={{ textAlign: 'center' }}>Planes</h2>
          <div className="grid2">
            {plans.map((p) => (
              <div key={p.code} className="card stack" style={p.code === 'premium' ? { borderColor: 'var(--accent)', borderWidth: 2 } : undefined}>
                <h3 style={{ margin: 0 }}>{p.name}</h3>
                <div style={{ fontSize: '1.8rem', fontWeight: 800 }}>
                  {money(p.priceMonthly)}
                  <span className="muted" style={{ fontSize: '1rem', fontWeight: 500 }}>
                    /mes
                  </span>
                </div>
                <p className="muted" style={{ margin: 0 }}>
                  {p.description}
                </p>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {p.features.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {platform && platform.setupFee > 0 && (
            <p className="muted small" style={{ textAlign: 'center', marginTop: 16 }}>
              Instalación única (carga del menú y diseño con tu marca): {money(platform.setupFee)}
            </p>
          )}
        </section>
      </div>
    </>
  );
}
