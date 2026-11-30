import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { DEMO_USERS } from '../api/local';
import { DemoBanner, Field, useAuth } from '../components/ui';

export default function Login() {
  const { session, signIn } = useAuth();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  if (session) return <Navigate to={session.role === 'superadmin' ? '/admin' : '/panel'} replace />;

  async function submit(e: React.FormEvent, creds?: { email: string; password: string }) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const s = await signIn(creds?.email ?? email, creds?.password ?? password);
      const next = params.get('next');
      nav(next && (s.role === 'superadmin' || next.startsWith('/panel')) ? next : s.role === 'superadmin' ? '/admin' : '/panel', { replace: true });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <DemoBanner />
      <div className="center-page">
        <form className="card stack" style={{ width: 'min(100%, 380px)' }} onSubmit={submit}>
          <h1>Ingresar</h1>
          <Field label="Email">
            <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field label="Contraseña">
            <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Field>
          {err && <div className="alert bad">{err}</div>}
          <button className="btn primary" disabled={busy}>
            {busy ? 'Ingresando…' : 'Ingresar'}
          </button>
          <p className="muted small" style={{ margin: 0 }}>
            ¿Olvidaste la contraseña? Escribile al administrador de la plataforma y te la reinicia.
          </p>
          {api.mode === 'demo' && (
            <div className="stack" style={{ gap: 6, borderTop: '1px solid var(--border)', paddingTop: 12 }}>
              <span className="muted small">Accesos de prueba</span>
              <button type="button" className="btn" onClick={(e) => submit(e, DEMO_USERS.admin)}>
                Entrar como administrador
              </button>
              <button type="button" className="btn" onClick={(e) => submit(e, DEMO_USERS.owner)}>
                Entrar como comercio (Tienda Demo)
              </button>
            </div>
          )}
        </form>
      </div>
    </>
  );
}
