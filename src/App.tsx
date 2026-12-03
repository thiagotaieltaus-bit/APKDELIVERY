import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { api } from './api';
import { AuthProvider, Spinner, ToastProvider } from './components/ui';
import Landing from './pages/Landing';
import StorePage from './pages/store/Store';
import TrackingPage from './pages/store/Tracking';

// Los paneles se cargan aparte: la tienda pública queda liviana.
const Login = lazy(() => import('./pages/Login'));
const Panel = lazy(() => import('./pages/panel/Panel'));
const Admin = lazy(() => import('./pages/admin/Admin'));
const Legal = lazy(() => import('./pages/Legal'));
const DemoCheckout = lazy(() => import('./pages/DemoCheckout'));

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Suspense fallback={<Spinner />}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<Login />} />
              <Route path="/terminos" element={<Legal kind="terminos" />} />
              <Route path="/privacidad" element={<Legal kind="privacidad" />} />
              {api.mode === 'demo' && <Route path="/demo-mercadopago" element={<DemoCheckout />} />}
              <Route path="/panel/*" element={<Panel />} />
              <Route path="/admin/*" element={<Admin />} />
              <Route path="/:slug/pedido/:token" element={<TrackingPage />} />
              <Route path="/:slug" element={<StorePage />} />
              <Route path="*" element={<div className="center-page">Página no encontrada</div>} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
