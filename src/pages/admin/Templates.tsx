import { ArrowRight, ExternalLink, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { useAsync } from '../../components/ui';
import { money } from '../../lib/domain';
import { TEMPLATES } from '../../lib/templates';

/**
 * Plantillas de arranque. La "Genérica" es la base de todas; cada rubro pisa
 * solo textos, colores y productos de ejemplo. Se definen en src/lib/templates.ts.
 */
export default function Templates() {
  const { data } = useAsync(() => api.listBusinesses(), []);
  return (
    <>
      <PageHead title="Rubros" sub="Con qué arranca una tienda nueva: textos, productos de ejemplo, horarios y forma de trabajar (pedidos o turnos)." />
      <RubroVsEstilo />
      <div className="grid3">
        {TEMPLATES.map((t, i) => {
          const clients = data?.filter((s) => s.business.template === t.key) ?? [];
          const products = t.catalog.flatMap((c) => c.products);
          const demo = clients[0]?.business.slug;
          return (
            <div key={t.key} className="tpl-card anim-in" style={{ '--i': i } as React.CSSProperties}>
              <div className="tpl-hero" style={{ backgroundImage: `url("${t.cover}")` }}>
                <div className="tpl-shots">
                  {products.slice(0, 3).map((p) => p.image && <img key={p.name} src={p.image} alt="" />)}
                </div>
                {t.key === 'generico' && (
                  <span className="badge" style={{ position: 'absolute', top: 10, left: 10, background: '#fff' }}>
                    <Layers /> Base de todas
                  </span>
                )}
              </div>
              <div className="stack" style={{ padding: '1rem 1.1rem 1.1rem', gap: '0.55rem', flex: 1 }}>
                <div className="spread">
                  <h3 style={{ margin: 0 }}>{t.name}</h3>
                  <span className="row" style={{ gap: 4 }}>
                    <span className="swatch-dot" style={{ background: t.theme.primary }} />
                    <span className="swatch-dot" style={{ background: t.theme.secondary }} />
                  </span>
                </div>
                <p className="muted small" style={{ margin: 0 }}>
                  {t.description}
                </p>
                <div className="row" style={{ gap: 6 }}>
                  <span className="chip">{t.catalog.length} categorías</span>
                  <span className="chip">{products.length} productos de ejemplo</span>
                  <span className="chip">
                    <b>{clients.length}</b> {clients.length === 1 ? 'cliente' : 'clientes'}
                  </span>
                </div>
                <div className="muted xs">
                  Ej: {products[0]?.name} · {money(products[0]?.price ?? 0)}
                </div>
                <div className="row" style={{ marginTop: 'auto', paddingTop: 6 }}>
                  <Link className="btn primary sm grow" to={`/admin/comercios/nuevo?template=${t.key}`}>
                    Crear cliente <ArrowRight className="i-slide" />
                  </Link>
                  {demo && (
                    <a className="btn sm" href={`/${demo}`} target="_blank" rel="noreferrer" title="Ver una tienda de este rubro">
                      <ExternalLink /> Ver ejemplo
                    </a>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

/** Rubro vs. estilo, en una línea cada uno. */
export function RubroVsEstilo() {
  return (
    <div className="rubro-vs card">
      <div>
        <strong>Rubro = qué vende y cómo trabaja</strong>
        <p className="muted small">Textos (“Menú”, “Reservar turno”), productos o servicios de ejemplo, horarios, envíos y si toma pedidos o da turnos. Se elige una sola vez, al crear el cliente.</p>
      </div>
      <div>
        <strong>Estilo = cómo se ve</strong>
        <p className="muted small">Colores, letra, forma de las tarjetas y bordes. No toca productos ni configuración, y se cambia cuando quieras (el cliente también, desde Apariencia).</p>
      </div>
    </div>
  );
}
