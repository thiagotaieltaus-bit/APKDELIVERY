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
      <PageHead title="Plantillas" sub="Puntos de partida para nuevos clientes. Todas comparten el mismo diseño y funciones; cambian textos, colores y productos de ejemplo." />
      <div className="grid2">
        {TEMPLATES.map((t) => {
          const count = data?.filter((s) => s.business.template === t.key).length ?? 0;
          const n = t.catalog.reduce((s, c) => s + c.products.length, 0);
          return (
            <div key={t.key} className="card stack">
              <div style={{ height: 56, borderRadius: 10, background: `linear-gradient(135deg, ${t.theme.primary}, ${t.theme.secondary})` }} />
              <div className="spread">
                <h3 style={{ margin: 0 }}>{t.name}</h3>
                {t.key === 'generico' && <span className="badge info">Base</span>}
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                {t.description}
              </p>
              <div className="small">
                {t.catalog.length} categorías · {n} productos de ejemplo · {count} {count === 1 ? 'cliente' : 'clientes'}
              </div>
              <div className="small muted">Ej: {t.catalog[0]?.products[0]?.name} {money(t.catalog[0]?.products[0]?.price ?? 0)}</div>
              <Link className="btn primary" to={`/admin/comercios/nuevo?template=${t.key}`}>
                Crear cliente con esta plantilla
              </Link>
            </div>
          );
        })}
      </div>
    </>
  );
}
