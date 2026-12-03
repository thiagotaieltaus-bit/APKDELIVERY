import { CreditCard, LayoutDashboard, LayoutTemplate, Palette, Plus, Settings, Users } from 'lucide-react';
import { HelpToggle } from '../../components/Help';
import { useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../../api';
import { BackOffice } from '../../components/Layout';
import { useAsync, useAuth } from '../../components/ui';
import BusinessDetail from './BusinessDetail';
import BusinessList from './BusinessList';
import Dashboard from './Dashboard';
import NewBusiness from './NewBusiness';
import Payments from './Payments';
import Settings_ from './Settings';
import Templates from './Templates';
import Styles from './Styles';

const TITLES: Record<string, string> = { '': 'Inicio', comercios: 'Clientes', nuevo: 'Nuevo cliente', plantillas: 'Plantillas', pagos: 'Cobros', ajustes: 'Planes y ajustes', estilos: 'Estilos' };

export default function Admin() {
  const { session, loading, signOut } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const platform = useAsync(() => api.getPlatform(), []);
  const reports = useAsync(() => (session?.role === 'superadmin' ? api.listPaymentReports() : Promise.resolve([])), [session?.role, loc.pathname]);
  const toConfirm = reports.data?.filter((r) => r.status === 'pending').length ?? 0;
  const reloadReports = reports.reload;
  useEffect(() => {
    window.addEventListener('geskko:reports-changed', reloadReports);
    return () => window.removeEventListener('geskko:reports-changed', reloadReports);
  }, [reloadReports]);
  if (loading) return <div className="center-page"><div className="spinner" /></div>;
  if (!session) return <Navigate to="/login?next=/admin" replace />;
  if (session.role !== 'superadmin') return <Navigate to="/panel" replace />;

  const parts = loc.pathname.replace(/^\/admin\/?/, '').split('/');
  const crumb = parts[1] === 'nuevo' ? TITLES.nuevo : parts[1] ? 'Ficha del cliente' : TITLES[parts[0]] ?? '';

  return (
    <BackOffice
      brand={platform.data?.brandName ?? 'Administración'}
      subtitle="Panel de control"
      nav={[
        { to: '/admin', label: 'Inicio', icon: <LayoutDashboard />, end: true, section: 'General' },
        { to: '/admin/comercios', label: 'Clientes', icon: <Users />, end: false, section: 'General' },
        { to: '/admin/pagos', label: 'Cobros', icon: <CreditCard />, section: 'General', count: toConfirm },
        { to: '/admin/plantillas', label: 'Plantillas', icon: <LayoutTemplate />, section: 'Configuración' },
        { to: '/admin/estilos', label: 'Estilos', icon: <Palette />, section: 'Configuración' },
        { to: '/admin/ajustes', label: 'Planes y ajustes', icon: <Settings />, section: 'Configuración' },
      ]}
      footer={<HelpToggle />}
      user={session.email}
      onSignOut={async () => {
        await signOut();
        nav('/login');
      }}
      crumbs={[platform.data?.brandName ?? 'Panel', ...(crumb === 'Ficha del cliente' || crumb === TITLES.nuevo ? ['Clientes'] : []), crumb]}
      topActions={
        <Link className="btn accent sm" to="/admin/comercios/nuevo">
          <Plus className="i-spin" /> <span className="hide-sm">Nuevo cliente</span>
        </Link>
      }
    >
      <Routes>
        <Route index element={<Dashboard />} />
        <Route path="comercios" element={<BusinessList />} />
        <Route path="comercios/nuevo" element={<NewBusiness />} />
        <Route path="comercios/:id" element={<BusinessDetail />} />
        <Route path="plantillas" element={<Templates />} />
        <Route path="estilos" element={<Styles />} />
        <Route path="pagos" element={<Payments />} />
        <Route path="ajustes" element={<Settings_ />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </BackOffice>
  );
}
