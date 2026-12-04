import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { api } from '../api';
import { resetDemo } from '../api/local';
import { compressImage } from '../api/supabase';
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
    setItems((s) => [...s.slice(-2), { id, msg, kind }]);
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.kind === 'bad' ? 'bad' : ''}`}>
            {t.kind === 'bad' ? <AlertCircle /> : <CheckCircle2 />}
            <span>{t.msg}</span>
            <span className="bar" />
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

/** La sesión dura 24 horas desde que se ingresa. */
const SESSION_HOURS = 24;
const LOGIN_AT = 'geskko_login_at';
function loginAt(): number | null {
  try {
    const v = Number(localStorage.getItem(LOGIN_AT));
    return v > 0 ? v : null;
  } catch {
    return null;
  }
}
function markLogin() {
  try {
    localStorage.setItem(LOGIN_AT, String(Date.now()));
  } catch {
    /* sin almacenamiento */
  }
}
function sessionExpired(): boolean {
  const at = loginAt();
  return at !== null && Date.now() - at > SESSION_HOURS * 3600 * 1000;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api
      .getSession()
      .then(async (s) => {
        if (s && sessionExpired()) {
          await api.signOut().catch(() => {});
          setSession(null);
          return;
        }
        if (s && loginAt() === null) markLogin();
        setSession(s);
      })
      .catch(() => setSession(null))
      .finally(() => setLoading(false));
  }, []);
  // Revisa cada minuto si pasaron las 24 horas.
  useEffect(() => {
    if (!session) return;
    const t = setInterval(() => {
      if (sessionExpired()) {
        api.signOut().catch(() => {});
        setSession(null);
      }
    }, 60000);
    return () => clearInterval(t);
  }, [session]);
  const value: AuthState = {
    session,
    loading,
    async signIn(email, password) {
      const s = await api.signIn(email, password);
      markLogin();
      setSession(s);
      return s;
    },
    async signOut() {
      await api.signOut();
      try {
        localStorage.removeItem(LOGIN_AT);
      } catch {
        /* noop */
      }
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
  useEffect(() => {
    fnRef.current = fn;
  });
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const reload = useCallback(async () => {
    try {
      const d = await fnRef.current();
      if (!alive.current) return;
      setData(d);
      setError(null);
    } catch (e) {
      if (alive.current) setError((e as Error).message);
    } finally {
      if (alive.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    setLoading(true);
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, error, loading, reload, setData };
}

/** Fuerza un re-render periódico (para "hace 5 min"). */
export function useNow(ms = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

// ---------------- Componentes ----------------
interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'accent' | 'soft' | 'ghost' | 'danger' | 'wa' | 'dark' | 'default';
  size?: 'sm' | 'lg';
  loading?: boolean;
  block?: boolean;
  iconOnly?: boolean;
}
export function Button({ variant = 'default', size, loading, block, iconOnly, className = '', children, disabled, ...rest }: BtnProps) {
  const cls = ['btn', variant !== 'default' && variant, size, block && 'block', iconOnly && 'icon', className].filter(Boolean).join(' ');
  return (
    <button className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <span className="btn-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Spinner() {
  return <div className="spinner" aria-label="Cargando" />;
}

export function PageSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="stack" aria-label="Cargando" style={{ animation: 'fade-in .3s .15s both' }}>
      <div className="skeleton" style={{ height: 34, width: 260 }} />
      <div className="kpis" style={{ marginBottom: 0 }}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton" style={{ height: 86, borderRadius: 18 }} />
        ))}
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton" style={{ height: 58, borderRadius: 14 }} />
      ))}
    </div>
  );
}

let openModals = 0;
export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
  xwide,
  icon,
  canClose,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  xwide?: boolean;
  icon?: ReactNode;
  /** Si devuelve false, no se cierra (ej. cambios sin guardar). */
  canClose?: () => boolean | Promise<boolean>;
}) {
  const [closing, setClosing] = useState(false);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  const canCloseRef = useRef(canClose);
  useEffect(() => {
    canCloseRef.current = canClose;
  });
  const asking = useRef(false);
  const close = useCallback(async () => {
    if (asking.current) return;
    if (canCloseRef.current) {
      asking.current = true;
      const ok = await canCloseRef.current();
      asking.current = false;
      if (!ok) return;
    }
    setClosing(true);
    setTimeout(() => closeRef.current(), 170);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    openModals++;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      openModals--;
      if (openModals === 0) document.body.style.overflow = '';
    };
  }, [close]);
  return (
    <div className={`modal-back ${closing ? 'closing' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} style={xwide ? { maxWidth: 1180 } : wide ? { maxWidth: 780 } : undefined}>
        <div className="handle" />
        <div className="modal-head">
          <div className="row nowrap" style={{ minWidth: 0 }}>
            {icon}
            <h2 className="truncate">{title}</h2>
          </div>
          <button className="btn ghost icon sm" onClick={close} aria-label="Cerrar">
            <X />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}

export function Switch({ checked, onChange, label, color }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; color?: string }) {
  return (
    <label className="switch" style={color ? ({ '--switch-on': color } as React.CSSProperties) : undefined}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="track" />
      {label && <span>{label}</span>}
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const STATE_TONE: Record<AccessState, string> = { active: 'ok', courtesy: 'violet', grace: 'warn', suspended: 'bad', cancelled: '' };
export function StateBadge({ state }: { state: AccessState }) {
  return (
    <span className={`badge ${STATE_TONE[state]}`}>
      <span className={`dot ${state === 'active' ? 'live' : ''}`} />
      {STATE_LABEL[state]}
    </span>
  );
}

export function PlanBadge({ plan }: { plan: string }) {
  return <span className={`badge ${plan === 'premium' ? 'premium' : ''}`}>{plan === 'premium' ? '✦ Premium' : 'Básico'}</span>;
}

export function Thumb({ src, name, size = 46 }: { src: string; name: string; size?: number }) {
  if (src) return <img className="thumb" src={src} alt="" loading="lazy" style={{ width: size, height: size }} />;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return (
    <div className="thumb ph" style={{ width: size, height: size, fontSize: size * 0.4, '--ph': `linear-gradient(135deg, hsl(${h} 75% 58%), hsl(${(h + 40) % 360} 70% 45%))` } as React.CSSProperties}>
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
}

export function Avatar({ name, size = 34 }: { name: string; size?: number }) {
  const initials = name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  return (
    <div className="avatar" style={{ width: size, height: size }}>
      {initials || '?'}
    </div>
  );
}

export function IconTile({ icon, tone = 'blue', size }: { icon: ReactNode; tone?: string; size?: 'sm' }) {
  return <div className={`icon-tile tone-${tone} ${size ?? ''}`}>{icon}</div>;
}

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty anim-in">
      <IconTile icon={icon} tone="slate" />
      <div style={{ fontWeight: 700, color: 'var(--text)' }}>{title}</div>
      {text && <div className="small" style={{ marginTop: 4 }}>{text}</div>}
      {action && <div style={{ marginTop: 12 }}>{action}</div>}
    </div>
  );
}

/** Anillo de progreso (días restantes, etc.). */
export function Ring({ value, size = 96, stroke = 9, color = 'var(--blue)', children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const [v, setV] = useState(0);
  useEffect(() => {
    const t = requestAnimationFrame(() => setV(Math.max(0, Math.min(1, value))));
    return () => cancelAnimationFrame(t);
  }, [value]);
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eceef4" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} />
      </svg>
      <div className="ring-label">{children}</div>
    </div>
  );
}

/** Selector de imagen: comprime a WebP en el navegador y sube. */
export function ImageInput({ businessId, value, onChange, label, maxSide = 1200, wide }: { businessId: string; value: string; onChange: (url: string) => void; label: string; maxSide?: number; wide?: boolean }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const w = wide ? 132 : 76;
  return (
    <div className="field">
      <span>{label}</span>
      <div className="row nowrap">
        {value ? (
          <img src={value} alt="" style={{ width: w, height: 76, objectFit: 'cover', borderRadius: 14, border: '1px solid var(--border)', flexShrink: 0 }} />
        ) : (
          <div className="thumb" style={{ width: w, height: 76, borderRadius: 14, borderStyle: 'dashed' }}>
            +
          </div>
        )}
        <div className="row">
          <label className="btn sm">
            {busy ? <span className="btn-spin" /> : null}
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
    </div>
  );
}

export function DemoBanner() {
  if (api.mode !== 'demo') return null;
  return (
    <div className="demo-banner">
      <span>Modo demo: los datos se guardan solo en este navegador.</span>
      <button
        onClick={() => {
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

export function formatDateLong(iso: string): string {
  const d = iso.length === 10 ? new Date(iso + 'T12:00:00') : new Date(iso);
  return d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Todas las horas del sistema se muestran en hora de Argentina, aunque la compu esté en otra zona. */
const AR_TZ = 'America/Argentina/Buenos_Aires';

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-AR', { timeZone: AR_TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-AR', { timeZone: AR_TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

export function timeAgo(iso: string, now = Date.now()): string {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return 'recién';
  if (m < 60) return `hace ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `hace ${h} h${m % 60 ? ` ${m % 60} min` : ''}`;
  return `hace ${Math.floor(h / 24)} d`;
}

export function greeting(): string {
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  return h < 6 ? 'Buenas noches' : h < 13 ? 'Buen día' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
}
