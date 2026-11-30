import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { BackOffice } from '../../components/Layout';
import { Spinner, useAuth, useAsync } from '../../components/ui';
import { api } from '../../api';
import Dashboard from './Dashboard';
import BusinessList from './BusinessList';
import NewBusiness from './NewBusiness';
import BusinessDetail from './BusinessDetail';
import Payments from './Payments';
import Settings from './Settings';
import Templates from './Templates';

export default function Admin() {
  const { session, loading, signOut } = useAuth();
  const nav = useNavigate();
  const platform = useAsync(() => api.getPlatform(), []);
  if (loading) return <Spinner />;
  if (!session) return <Navigate to="/login?next=/admin" replace />;
  if (session.role !== 'superadmin') return <Navigate to="/panel" replace />;

  return (
    <BackOffice
      brand={platform.data?.brandName ?? 'Administración'}
      subtitle="Panel de control"
      nav={[
        { to: '/admin', label: 'Resumen', icon: '📊', end: true },
        { to: '/admin/comercios', label: 'Clientes', icon: '🏪' },
        { to: '/admin/comercios/nuevo', label: 'Nuevo cliente', icon: '➕', end: true },
        { to: '/admin/plantillas', label: 'Plantillas', icon: '🧩' },
        { to: '/admin/pagos', label: 'Cobros', icon: '💳' },
        { to: '/admin/ajustes', label: 'Planes y ajustes', icon: '⚙️' },
      ]}
      footer={
        <div className="stack" style={{ gap: 6 }}>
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
      <Routes>
        <Route index element={<Dashboard />} />
        <Route path="comercios" element={<BusinessList />} />
        <Route path="comercios/nuevo" element={<NewBusiness />} />
        <Route path="comercios/:id" element={<BusinessDetail />} />
        <Route path="plantillas" element={<Templates />} />
        <Route path="pagos" element={<Payments />} />
        <Route path="ajustes" element={<Settings />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </BackOffice>
  );
}
