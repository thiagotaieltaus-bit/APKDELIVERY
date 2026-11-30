import { useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { DemoBanner } from './ui';

export interface NavItem {
  to: string;
  label: string;
  icon: string;
  count?: number;
  end?: boolean;
}

export function BackOffice({ brand, subtitle, nav, footer, children }: { brand: string; subtitle: string; nav: NavItem[]; footer: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  return (
    <>
      <DemoBanner />
      <div className="bo">
        <div className="bo-mobilebar">
          <button onClick={() => setOpen(true)} aria-label="Abrir menú">
            ☰
          </button>
          <span>{brand}</span>
        </div>
        <aside className={`bo-side ${open ? 'open' : ''}`} onClick={() => setOpen(false)}>
          <div className="bo-brand">
            {brand}
            <small>{subtitle}</small>
          </div>
          <nav className="bo-nav">
            {nav.map((n) => (
              <NavLink key={n.to} to={{ pathname: n.to, search: loc.search }} end={n.end}>
                <span aria-hidden>{n.icon}</span> {n.label}
                {!!n.count && <span className="count">{n.count}</span>}
              </NavLink>
            ))}
          </nav>
          <div className="foot">{footer}</div>
        </aside>
        <main className="bo-main">{children}</main>
      </div>
    </>
  );
}

export function PageHead({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="bo-head">
      <div>
        <h1>{title}</h1>
        {sub && <div className="muted" style={{ marginTop: 4 }}>{sub}</div>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </div>
  );
}
