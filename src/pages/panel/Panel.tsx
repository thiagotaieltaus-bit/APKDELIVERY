import { createContext, useContext, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import { BackOffice, type NavItem } from '../../components/Layout';
import { Spinner, StateBadge, useAuth, useAsync } from '../../components/ui';
import { accessState, diffDays, todayISO } from '../../lib/domain';
import type { AccessState, Business } from '../../lib/types';
import Orders from './Orders';
import Products from './Products';
import StoreSettings from './StoreSettings';
import Appearance from './Appearance';
import Share from './Share';
import Billing from './Billing';
import Stats from './Stats';

interface PanelState {
  business: Business;
  setBusiness: (b: Business) => void;
  state: AccessState;
  premium: boolean;
}
const Ctx = createContext<PanelState | null>(null);
export const usePanel = () => useContext(Ctx)!;

export default function Panel() {
  const { session, loading, signOut } = useAuth();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const businessId = session?.role === 'superadmin' ? params.get('b') : session?.businessId;
  const { data, error, setData } = useAsync(() => (businessId ? api.getBusiness(businessId) : Promise.resolve(null)), [businessId]);
  const [newOrders, setNewOrders] = useState(0);

  useEffect(() => {
    if (!businessId || data?.plan !== 'premium') return;
    const count = () => api.listOrders(businessId, { limit: 200 }).then((o) => setNewOrders(o.filter((x) => x.status === 'new').length)).catch(() => {});
    count();
    return api.subscribeOrders(businessId, count);
  }, [businessId, data?.plan]);

  if (loading) return <Spinner />;
  if (!session) return <Navigate to="/login?next=/panel" replace />;
  if (session.role === 'superadmin' && !businessId) return <Navigate to="/admin" replace />;
  if (error) return <div className="center-page">{error}</div>;
  if (!data) return <Spinner />;

  const b = data;
  const state = accessState(b);
  const premium = b.plan === 'premium';
  const blocked = state === 'suspended' || state === 'cancelled';
  const items: NavItem[] = blocked
    ? [{ to: '/panel/plan', label: 'Plan y pago', icon: '💳' }]
    : [
        { to: '/panel', label: 'Pedidos', icon: '🧾', end: true, count: premium ? newOrders : 0 },
        { to: '/panel/productos', label: 'Productos', icon: '📦' },
        { to: '/panel/tienda', label: 'Mi tienda', icon: '🏪' },
        { to: '/panel/apariencia', label: 'Apariencia', icon: '🎨' },
        { to: '/panel/ventas', label: 'Ventas', icon: '📈' },
        { to: '/panel/compartir', label: 'QR y link', icon: '🔗' },
        { to: '/panel/plan', label: 'Plan y pago', icon: '💳' },
      ];
  const daysLeft = diffDays(b.paidUntil, todayISO());

  return (
    <Ctx.Provider value={{ business: b, setBusiness: setData as (b: Business) => void, state, premium }}>
      <BackOffice
        brand={b.name}
        subtitle={`Panel del comercio · ${premium ? 'Premium' : 'Básico'}`}
        nav={items}
        footer={
          <div className="stack" style={{ gap: 6 }}>
            <StateBadge state={state} />
            <a href={`/${b.slug}`} target="_blank" rel="noreferrer" style={{ color: '#93c5fd' }}>
              Ver mi tienda ↗
            </a>
            {session.role === 'superadmin' && (
              <Link to={`/admin/comercios/${b.id}`} style={{ color: '#93c5fd' }}>
                ← Volver al admin
              </Link>
            )}
            <span>{session.email}</span>
            <button
              className="btn sm"
              onClick={async () => {
                await signOut();
                nav('/login');
              }}
            >
              Salir
            </button>
          </div>
        }
      >
        {session.role === 'superadmin' && <div className="alert" style={{ marginBottom: 12 }}>Estás viendo el panel de {b.name} como administrador.</div>}
        {state === 'grace' && (
          <div className="alert warn" style={{ marginBottom: 12 }}>
            Tu plan venció hace {-daysLeft} {-daysLeft === 1 ? 'día' : 'días'}. La tienda sigue funcionando {b.graceDays + daysLeft} {b.graceDays + daysLeft === 1 ? 'día' : 'días'} más. <Link to={{ pathname: '/panel/plan', search: params.toString() }}>Pagar ahora</Link>
          </div>
        )}
        {(state === 'active' || state === 'courtesy') && daysLeft <= 5 && (
          <div className="alert" style={{ marginBottom: 12 }}>
            Tu plan vence en {daysLeft} {daysLeft === 1 ? 'día' : 'días'}. <Link to={{ pathname: '/panel/plan', search: params.toString() }}>Ver cómo pagar</Link>
          </div>
        )}
        {blocked ? (
          <Routes>
            <Route path="plan" element={<Billing />} />
            <Route path="*" element={<Navigate to={{ pathname: '/panel/plan', search: params.toString() }} replace />} />
          </Routes>
        ) : (
          <Routes>
            <Route index element={<Orders />} />
            <Route path="productos" element={<Products />} />
            <Route path="tienda" element={<StoreSettings />} />
            <Route path="apariencia" element={<Appearance />} />
            <Route path="ventas" element={<Stats />} />
            <Route path="compartir" element={<Share />} />
            <Route path="plan" element={<Billing />} />
            <Route path="*" element={<Navigate to="/panel" replace />} />
          </Routes>
        )}
      </BackOffice>
    </Ctx.Provider>
  );
}

export function PremiumOnly({ what }: { what: string }) {
  return (
    <div className="card" style={{ maxWidth: 560 }}>
      <h2>{what} es parte del plan Premium</h2>
      <p className="muted">
        Con Premium ves los pedidos entrar en tiempo real, cambiás su estado con un toque, avisás al cliente por WhatsApp con el mensaje ya escrito y tu cliente sigue su pedido desde el celular.
      </p>
      <p className="muted">Tus pedidos ya se están guardando: si pasás a Premium, vas a tener todo el historial desde el primer día.</p>
      <Link className="btn primary" to="/panel/plan">
        Quiero Premium
      </Link>
    </div>
  );
}
