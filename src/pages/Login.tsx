import { ArrowRight, Lock, Mail, ShieldCheck, Store, UserCog } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { DEMO_USERS } from '../api/local';
import { BoardArt } from '../components/Illustrations';
import { Button, DemoBanner, useAuth } from '../components/ui';

export default function Login() {
  const { session, signIn } = useAuth();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  if (session) return <Navigate to={session.role === 'superadmin' ? '/admin' : '/panel'} replace />;

  async function submit(e: React.FormEvent, creds?: { email: string; password: string }, who = 'form') {
    e.preventDefault();
    setErr('');
    setBusy(who);
    try {
      const s = await signIn(creds?.email ?? email, creds?.password ?? password);
      const next = params.get('next');
      nav(next && (s.role === 'superadmin' || next.startsWith('/panel')) ? next : s.role === 'superadmin' ? '/admin' : '/panel', { replace: true });
    } catch (e) {
      setErr((e as Error).message);
      setBusy(null);
    }
  }

  return (
    <>
      <DemoBanner />
      <div className="auth">
        <aside className="auth-art">
          <Link to="/" className="row" style={{ color: '#fff', gap: 10, fontWeight: 800 }}>
            <span className="brand-mark" style={{ background: 'rgb(255 255 255 / .18)' }}>
              <Store size={18} />
            </span>
            Tiendas con pedidos por WhatsApp
          </Link>
          <div>
            <h2 style={{ color: '#fff', fontSize: '1.9rem', maxWidth: 380 }}>Todo tu negocio, en un solo panel.</h2>
            <p style={{ color: 'rgb(255 255 255 / .8)', maxWidth: 380 }}>Pedidos en tiempo real, productos, horarios y cobros. Desde la compu o el celular.</p>
          </div>
          <div className="auth-board">
            <BoardArt />
          </div>
        </aside>
        <main className="auth-main">
          <form className="auth-form anim-in" onSubmit={submit}>
            <div className="icon-tile tone-blue" style={{ width: 48, height: 48, borderRadius: 14 }}>
              <ShieldCheck />
            </div>
            <div>
              <h1 style={{ margin: 0 }}>Ingresá a tu panel</h1>
              <p className="muted" style={{ margin: '0.3rem 0 0' }}>
                Usá el email y la contraseña que te dieron.
              </p>
            </div>
            <label className="field">
              <span>Email</span>
              <div className="input-icon">
                <Mail />
                <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="vos@ejemplo.com" />
              </div>
            </label>
            <label className="field">
              <span>Contraseña</span>
              <div className="input-icon">
                <Lock />
                <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="••••••••" />
              </div>
            </label>
            {err && <div className="alert bad">{err}</div>}
            <Button variant="primary" size="lg" block type="submit" loading={busy === 'form'}>
              {busy === 'form' ? 'Ingresando…' : (
                <>
                  Ingresar <ArrowRight className="i-slide" />
                </>
              )}
            </Button>
            <p className="muted small" style={{ margin: 0, textAlign: 'center' }}>
              ¿Olvidaste la contraseña? Escribile al administrador y te la reinicia.
            </p>
            {api.mode === 'demo' && (
              <div className="stack" style={{ gap: 8, borderTop: '1px solid var(--border)', paddingTop: 16 }}>
                <span className="muted xs strong" style={{ textTransform: 'uppercase', letterSpacing: '.06em' }}>
                  Accesos de prueba
                </span>
                <button type="button" className="demo-login" onClick={(e) => submit(e, DEMO_USERS.admin, 'admin')} disabled={!!busy}>
                  <span className="icon-tile sm tone-violet">
                    <UserCog />
                  </span>
                  <span className="grow">
                    <strong>Entrar como administrador</strong>
                    <span className="muted xs">Panel de control: clientes, membresías y cobros</span>
                  </span>
                  {busy === 'admin' ? <span className="btn-spin" /> : <ArrowRight size={16} />}
                </button>
                <button type="button" className="demo-login" onClick={(e) => submit(e, DEMO_USERS.owner, 'owner')} disabled={!!busy}>
                  <span className="icon-tile sm tone-orange">
                    <Store />
                  </span>
                  <span className="grow">
                    <strong>Entrar como comercio (Tienda Demo)</strong>
                    <span className="muted xs">Pedidos Premium, productos y plan</span>
                  </span>
                  {busy === 'owner' ? <span className="btn-spin" /> : <ArrowRight size={16} />}
                </button>
              </div>
            )}
          </form>
        </main>
      </div>
    </>
  );
}
