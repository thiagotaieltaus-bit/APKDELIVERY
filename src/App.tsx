import { Suspense } from 'react';
import { createBrowserRouter, Route, RouterProvider, Routes, ScrollRestoration, useLocation } from 'react-router-dom';
import { api } from './api';
import { ConfirmProvider } from './components/Confirm';
import { ErrorBoundary, lazyPage } from './components/Errors';
import { AuthProvider, Spinner, ToastProvider } from './components/ui';
import Landing from './pages/Landing';
import StorePage from './pages/store/Store';
import TrackingPage from './pages/store/Tracking';

// Los paneles se cargan aparte: la tienda pública queda liviana.
// lazyPage recarga sola la página si, tras publicar una versión nueva, falta una parte vieja.
const Login = lazyPage(() => import('./pages/Login'));
const Panel = lazyPage(() => import('./pages/panel/Panel'));
const Admin = lazyPage(() => import('./pages/admin/Admin'));
const Legal = lazyPage(() => import('./pages/Legal'));
const DemoCheckout = lazyPage(() => import('./pages/DemoCheckout'));

function Root() {
  const loc = useLocation();
  return (
    <ToastProvider>
      {/* Cada página nueva arranca arriba de todo; "atrás" vuelve a donde estabas. */}
      <ScrollRestoration getKey={(l) => l.pathname} />
      <AuthProvider>
        <ConfirmProvider>
          <ErrorBoundary resetKey={loc.pathname}>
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
          </ErrorBoundary>
        </ConfirmProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

// Router "de datos": permite avisar antes de salir de una pantalla con cambios sin guardar.
const router = createBrowserRouter([{ path: '*', element: <Root />, errorElement: <ErrorBoundary><div /></ErrorBoundary> }]);

export default function App() {
  return <RouterProvider router={router} />;
}
