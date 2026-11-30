import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from '../api';
import { compressImage } from '../api/supabase';
import { resetDemo } from '../api/local';
import { STATE_LABEL } from '../lib/domain';
import type { AccessState, Session } from '../lib/types';

// ---------------- Toasts ----------------
type ToastFn = (msg: string, kind?: 'ok' | 'bad') => void;
const ToastCtx = createContext<ToastFn>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string; kind: 'ok' | 'bad' }[]>([]);
  const push = useCallback<ToastFn>((msg, kind = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s, { id, msg, kind }]);
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.kind === 'bad' ? 'bad' : ''}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------------- Sesión ----------------
interface AuthState {
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<Session>;
  signOut: () => Promise<void>;
}
const AuthCtx = createContext<AuthState>({ session: null, loading: true, signIn: async () => ({}) as Session, signOut: async () => {} });
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api
      .getSession()
      .then(setSession)
      .catch(() => setSession(null))
      .finally(() => setLoading(false));
  }, []);
  const value: AuthState = {
    session,
    loading,
    async signIn(email, password) {
      const s = await api.signIn(email, password);
      setSession(s);
      return s;
    },
    async signOut() {
      await api.signOut();
      setSession(null);
    },
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

// ---------------- Datos asíncronos ----------------
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const reload = useCallback(async () => {
    try {
      const d = await fnRef.current();
      setData(d);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    setLoading(true);
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, error, loading, reload, setData };
}

// ---------------- Componentes chicos ----------------
export function Spinner() {
  return <div className="spinner" aria-label="Cargando" />;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} style={wide ? { maxWidth: 760 } : undefined}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="btn ghost sm" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}

export function StateBadge({ state }: { state: AccessState }) {
  const cls = { active: 'ok', courtesy: 'info', grace: 'warn', suspended: 'bad', cancelled: '' }[state];
  return <span className={`badge ${cls}`}>{STATE_LABEL[state]}</span>;
}

export function PlanBadge({ plan }: { plan: string }) {
  return <span className={`badge ${plan === 'premium' ? 'info' : ''}`}>{plan === 'premium' ? 'Premium' : 'Básico'}</span>;
}

export function Thumb({ src, name }: { src: string; name: string }) {
  if (src) return <img className="thumb" src={src} alt="" loading="lazy" />;
  return <div className="thumb">{name.slice(0, 1).toUpperCase()}</div>;
}

/** Selector de imagen: comprime a WebP en el navegador y sube. */
export function ImageInput({ businessId, value, onChange, label, maxSide = 1200 }: { businessId: string; value: string; onChange: (url: string) => void; label: string; maxSide?: number }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <div className="field">
      <span>{label}</span>
      <div className="row">
        {value ? <img src={value} alt="" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--border)' }} /> : <div className="thumb" style={{ width: 72, height: 72 }}>—</div>}
        <label className="btn sm">
          {busy ? 'Subiendo…' : value ? 'Cambiar' : 'Subir imagen'}
          <input
            type="file"
            accept="image/*"
            hidden
            disabled={busy}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              setBusy(true);
              try {
                const blob = await compressImage(f, maxSide);
                onChange(await api.uploadImage(businessId, blob));
              } catch (err) {
                toast((err as Error).message, 'bad');
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
        {value && (
          <button type="button" className="btn sm ghost" onClick={() => onChange('')}>
            Quitar
          </button>
        )}
      </div>
    </div>
  );
}

export function DemoBanner() {
  if (api.mode !== 'demo') return null;
  return (
    <div className="demo-banner">
      Modo demo: los datos se guardan solo en este navegador.{' '}
      <button
        onClick={async () => {
          if (!confirm('¿Borrar todos los datos de prueba y volver al estado inicial?')) return;
          resetDemo();
          location.href = '/';
        }}
      >
        Reiniciar demo
      </button>
    </div>
  );
}

export function formatDate(iso: string): string {
  if (!iso) return '—';
  const d = iso.length === 10 ? new Date(iso + 'T12:00:00') : new Date(iso);
  return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
}
