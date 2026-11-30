import { ChevronRight, LogOut, Menu } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Avatar, DemoBanner } from './ui';

export interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  count?: number;
  end?: boolean;
  locked?: boolean;
  section?: string;
}

export function BackOffice({
  brand,
  subtitle,
  logo,
  nav,
  user,
  onSignOut,
  footer,
  crumbs,
  topActions,
  children,
}: {
  brand: string;
  subtitle: string;
  logo?: ReactNode;
  nav: NavItem[];
  user: string;
  onSignOut: () => void;
  footer?: ReactNode;
  crumbs: string[];
  topActions?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => {
    setOpen(false);
    window.scrollTo({ top: 0 });
  }, [loc.pathname]);

  return (
    <>
      <DemoBanner />
      <div className="bo">
        <div className={`bo-backdrop ${open ? 'open' : ''}`} onClick={() => setOpen(false)} />
        <aside className={`bo-side ${open ? 'open' : ''}`}>
          <div className="bo-brand">
            <div className="brand-mark">{logo ?? brand.slice(0, 1).toUpperCase()}</div>
            <div className="t truncate">
              {brand}
              <small className="truncate">{subtitle}</small>
            </div>
          </div>
          <nav className="bo-nav">
            {nav.map((n, i) => (
              <div key={n.to} style={{ display: 'contents' }}>
                {n.section && (i === 0 || nav[i - 1].section !== n.section) && <div className="bo-section">{n.section}</div>}
                <NavLink to={{ pathname: n.to, search: loc.search }} end={n.end}>
                  {n.icon}
                  <span className="truncate">{n.label}</span>
                  {!!n.count && <span className="count-bubble">{n.count}</span>}
                </NavLink>
              </div>
            ))}
          </nav>
          <div className="bo-user">
            {footer}
            <div className="user-chip">
              <Avatar name={user} />
              <div className="grow">
                <div className="small strong truncate">{user}</div>
              </div>
              <button className="btn ghost icon sm" onClick={onSignOut} title="Salir" aria-label="Salir">
                <LogOut />
              </button>
            </div>
          </div>
        </aside>
        <div style={{ minWidth: 0 }}>
          <header className="bo-top">
            <button className="btn ghost icon sm menu-btn" onClick={() => setOpen(true)} aria-label="Abrir menú">
              <Menu />
            </button>
            <div className="crumbs grow">
              {crumbs.map((c, i) => (
                <span key={i} className="row nowrap" style={{ gap: '0.4rem', minWidth: 0 }}>
                  {i > 0 && <ChevronRight />}
                  {i === crumbs.length - 1 ? <b className="truncate">{c}</b> : <span className="truncate">{c}</span>}
                </span>
              ))}
            </div>
            {topActions}
          </header>
          <main className="bo-main" key={loc.pathname}>
            {children}
          </main>
        </div>
      </div>
    </>
  );
}

export function PageHead({ title, sub, actions, eyebrow }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="bo-head anim-in">
      <div style={{ minWidth: 0 }}>
        {eyebrow && <div className="eyebrow" style={{ marginBottom: 6 }}>{eyebrow}</div>}
        <h1>{title}</h1>
        {sub && <div className="sub">{sub}</div>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </div>
  );
}
