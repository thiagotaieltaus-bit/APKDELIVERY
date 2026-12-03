import { AlertTriangle, BarChart3, Bell, ClipboardList, CreditCard, ExternalLink, Home as HomeIcon, Lock, Package, Palette, QrCode, Settings2, Sparkles, Tag } from 'lucide-react';
import { createContext, useContext, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import { BoardArt } from '../../components/Illustrations';
import { HelpToggle } from '../../components/Help';
import { BackOffice, type NavItem } from '../../components/Layout';
import { PageSkeleton, StateBadge, useAuth, useAsync } from '../../components/ui';
import { accessState, diffDays, hasPremium, todayISO, trialDaysLeft } from '../../lib/domain';
import type { AccessState, Business, Product } from '../../lib/types';
import { setupIssues, type SetupIssue } from '../../lib/checklist';
import Home from './Home';
import Appearance from './Appearance';
import Billing from './Billing';
import Orders from './Orders';
import Products from './Products';
import Promotions from './Promotions';
import Share from './Share';
import Stats from './Stats';
import StoreSettings from './StoreSettings';

interface PanelState {
  business: Business;
  setBusiness: (b: Business) => void;
  state: AccessState;
  premium: boolean;
  /** Días de prueba Premium que le quedan (0 si no está en prueba). */
  trialLeft: number;
  /** Productos (para los pendientes); se recargan al cambiar de pantalla. */
  products: Product[] | null;
  issues: SetupIssue[];
  /** Vuelve a calcular los pendientes (después de guardar). */
  refresh: () => void;
}
const Ctx = createContext<PanelState | null>(null);
export const usePanel = () => useContext(Ctx)!;

const TITLES: Record<string, string> = {
  '': 'Inicio',
  pedidos: 'Pedidos',
  productos: 'Productos',
  promociones: 'Promociones',
  tienda: 'Configuración',
  apariencia: 'Apariencia',
  ventas: 'Ventas',
  compartir: 'QR y link',
  plan: 'Plan y pago',
};

export default function Panel() {
  const { session, loading, signOut } = useAuth();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const loc = useLocation();
  const businessId = session?.role === 'superadmin' ? params.get('b') : session?.businessId;
  const { data, error, setData } = useAsync(() => (businessId ? api.getBusiness(businessId) : Promise.resolve(null)), [businessId]);
  const [newOrders, setNewOrders] = useState(0);
  const prods = useAsync(() => (businessId ? api.listProducts(businessId) : Promise.resolve(null)), [businessId, loc.pathname]);

  useEffect(() => {
    if (!businessId || !data || !hasPremium(data)) return;
    const count = () =>
      api
        .listOrders(businessId, { limit: 200 })
        .then((o) => setNewOrders(o.filter((x) => x.status === 'new').length))
        .catch(() => {});
    count();
    return api.subscribeOrders(businessId, count);
  }, [businessId, data?.plan, data?.premiumUntil]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <div className="center-page"><div className="spinner" /></div>;
  if (!session) return <Navigate to="/login?next=/panel" replace />;
  if (session.role === 'superadmin' && !businessId) return <Navigate to="/admin" replace />;
  if (error) return <div className="center-page"><div className="alert bad">{error}</div></div>;
  if (!data)
    return (
      <div style={{ padding: 24 }}>
        <PageSkeleton />
      </div>
    );

  const b = data;
  const state = accessState(b);
  const premium = hasPremium(b);
  const trialLeft = trialDaysLeft(b);
  const trialEnded = b.plan === 'basic' && !!b.premiumUntil && b.premiumUntil < todayISO() && diffDays(todayISO(), b.premiumUntil) <= 10;
  const blocked = state === 'suspended' || state === 'cancelled';
  const canAppearance = session.role === 'superadmin' || b.settings.permissions?.appearance !== false;
  const items: NavItem[] = blocked
    ? [{ to: '/panel/plan', label: 'Plan y pago', icon: <CreditCard /> }]
    : [
        { to: '/panel', label: 'Inicio', icon: <HomeIcon />, end: true, section: 'Operación' },
        { to: '/panel/pedidos', label: 'Pedidos', icon: <ClipboardList />, count: premium ? newOrders : 0, section: 'Operación' },
        { to: '/panel/ventas', label: 'Ventas', icon: <BarChart3 />, section: 'Operación' },
        { to: '/panel/productos', label: 'Productos y stock', icon: <Package />, section: 'Tu tienda' },
        { to: '/panel/promociones', label: 'Promociones', icon: <Tag />, section: 'Tu tienda' },
        { to: '/panel/tienda', label: 'Configuración', icon: <Settings2 />, section: 'Tu tienda' },
        ...(canAppearance ? [{ to: '/panel/apariencia', label: 'Apariencia', icon: <Palette />, section: 'Tu tienda' }] : []),
        { to: '/panel/compartir', label: 'QR y link', icon: <QrCode />, section: 'Tu tienda' },
        { to: '/panel/plan', label: 'Plan y pago', icon: <CreditCard />, section: 'Cuenta' },
      ];
  const daysLeft = diffDays(b.paidUntil, todayISO());
  const page = loc.pathname.replace(/^\/panel\/?/, '').split('/')[0];
  const planLink = { pathname: '/panel/plan', search: params.toString() };
  const issues = setupIssues(b, prods.data ?? null);
  const critical = issues.filter((i) => i.critical);

  return (
    <Ctx.Provider value={{ business: b, setBusiness: setData as (b: Business) => void, state, premium, trialLeft, products: prods.data ?? null, issues, refresh: prods.reload }}>
      <BackOffice
        brand={b.name}
        subtitle={trialLeft ? `Prueba Premium · ${trialLeft} ${trialLeft === 1 ? 'día' : 'días'}` : premium ? 'Plan Premium' : 'Plan Básico'}
        logo={b.logoUrl ? <img src={b.logoUrl} alt="" /> : undefined}
        nav={items}
        user={session.email}
        onSignOut={async () => {
          await signOut();
          nav('/login');
        }}
        crumbs={[b.name, TITLES[page] ?? '']}
        topActions={
          <div className="row nowrap">
            <StateBadge state={state} />
            <a className="btn primary" href={`/${b.slug}`} target="_blank" rel="noreferrer">
              <ExternalLink className="i-slide" /> Ver mi tienda
            </a>
          </div>
        }
        footer={
          <>
            <HelpToggle />
            {session.role === 'superadmin' && (
              <Link className="btn soft sm block" to={`/admin/comercios/${b.id}`}>
                ← Volver al panel de control
              </Link>
            )}
          </>
        }
      >
        {session.role === 'superadmin' && (
          <div className="alert" style={{ marginBottom: 14 }}>
            <Sparkles /> Estás viendo el panel de <strong>{b.name}</strong> como administrador.
          </div>
        )}
        {trialLeft > 0 && !blocked && page !== 'plan' && (
          <div className="alert trial" style={{ marginBottom: 14 }}>
            <Sparkles />
            <span className="grow">
              <strong>Estás probando Premium gratis.</strong> {trialLeft === 1 ? 'Hoy es el último día' : `Te quedan ${trialLeft} días`} de tablero de pedidos, promociones, stock, seguimiento y exportar a Excel. Después seguís con el plan Básico, sin perder nada.
            </span>
            <Link to={planLink}>Quedarme con Premium</Link>
          </div>
        )}
        {trialEnded && !blocked && page !== 'plan' && (
          <div className="alert" style={{ marginBottom: 14 }}>
            <Sparkles />
            <span className="grow">Terminó tu prueba de Premium. Tus pedidos, promociones y stock quedaron guardados: si pasás a Premium vuelven a funcionar al instante.</span>
            <Link to={planLink}>Ver Premium</Link>
          </div>
        )}
        {state === 'grace' && (
          <div className="alert warn" style={{ marginBottom: 14 }}>
            <Bell />
            <span>
              Tu plan venció hace {-daysLeft} {-daysLeft === 1 ? 'día' : 'días'}. La tienda sigue funcionando {Math.max(0, b.graceDays + daysLeft)} {b.graceDays + daysLeft === 1 ? 'día' : 'días'} más.{' '}
              <Link to={planLink}>Pagar ahora</Link>
            </span>
          </div>
        )}
        {(state === 'active' || state === 'courtesy') && daysLeft <= 5 && page !== 'plan' && (
          <div className="alert" style={{ marginBottom: 14 }}>
            <Bell />
            <span>
              Tu plan vence {daysLeft === 0 ? 'hoy' : `en ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}`}. <Link to={planLink}>Ver cómo pagar</Link>
            </span>
          </div>
        )}
        {!blocked && critical.length > 0 && page !== '' && (
          <div className="alert bad" style={{ marginBottom: 14 }}>
            <AlertTriangle />
            <span className="grow">
              <strong>
                {critical.length === 1 ? '1 pendiente crítico' : `${critical.length} pendientes críticos`}:
              </strong>{' '}
              {critical.map((c) => c.label).join(' · ')}.
            </span>
            <Link to={{ pathname: '/panel', search: params.toString() }}>Ver qué falta</Link>
          </div>
        )}
        {blocked ? (
          <Routes>
            <Route path="plan" element={<Billing />} />
            <Route path="*" element={<Navigate to={planLink} replace />} />
          </Routes>
        ) : (
          <Routes>
            <Route index element={<Home />} />
            <Route path="pedidos" element={<Orders />} />
            <Route path="productos" element={<Products />} />
            <Route path="promociones" element={<Promotions />} />
            <Route path="tienda" element={<StoreSettings />} />
            <Route path="apariencia" element={canAppearance ? <Appearance /> : <Navigate to={{ pathname: '/panel', search: params.toString() }} replace />} />
            <Route path="ventas" element={<Stats />} />
            <Route path="compartir" element={<Share />} />
            <Route path="plan" element={<Billing />} />
            <Route path="*" element={<Navigate to={{ pathname: '/panel', search: params.toString() }} replace />} />
          </Routes>
        )}
      </BackOffice>
    </Ctx.Provider>
  );
}

export function PremiumOnly({ what }: { what: string }) {
  const [params] = useSearchParams();
  return (
    <div className="card gradient-border anim-pop" style={{ maxWidth: 820, padding: 0, overflow: 'hidden' }}>
      <div className="row nowrap" style={{ alignItems: 'stretch', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 300px', padding: '1.6rem' }} className="stack">
          <span className="badge premium" style={{ alignSelf: 'flex-start' }}>
            <Lock /> Función Premium
          </span>
          <h2 style={{ margin: 0, fontSize: '1.4rem' }}>{what} es parte de Premium</h2>
          <p className="muted" style={{ margin: 0 }}>
            Mirá los pedidos entrar en tiempo real, cambiá su estado con un toque y avisale al cliente por WhatsApp con el mensaje ya escrito. Tu cliente sigue su pedido desde el celular.
          </p>
          <ul className="stack" style={{ gap: 6, margin: 0, padding: 0, listStyle: 'none' }}>
            {['Tablero de pedidos con reloj, demoras y colores', 'Lista de cocina: qué preparar, sumado', 'Mensajes de WhatsApp listos en cada estado', 'Promociones (2x1, % off, 2da unidad) y control de stock', 'Seguimiento para tus clientes y exportar ventas a Excel'].map((f) => (
              <li key={f} className="row nowrap small">
                <span className="icon-tile sm tone-green" style={{ width: 22, height: 22, borderRadius: 7 }}>
                  ✓
                </span>
                {f}
              </li>
            ))}
          </ul>
          <p className="muted small" style={{ margin: 0 }}>
            Tus pedidos ya se están guardando: si pasás a Premium tenés el historial desde el primer día.
          </p>
          <Link className="btn primary" style={{ alignSelf: 'flex-start' }} to={{ pathname: '/panel/plan', search: params.toString() }}>
            <Sparkles className="i-pop" /> Quiero Premium
          </Link>
        </div>
        <div style={{ flex: '1 1 280px', background: 'linear-gradient(135deg,#eef3ff,#f5f0ff)', display: 'grid', placeItems: 'center', padding: '1.5rem' }}>
          <BoardArt />
        </div>
      </div>
    </div>
  );
}
