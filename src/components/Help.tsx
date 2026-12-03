import { HelpCircle, Lightbulb } from 'lucide-react';
import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Switch } from './ui';

// Ayudas emergentes (color turquesa). Se pueden apagar con el interruptor del menú.
const KEY = 'geskko_help';
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}

export function setHelpOn(v: boolean) {
  try {
    localStorage.setItem(KEY, v ? '1' : '0');
  } catch {
    /* sin almacenamiento */
  }
  listeners.forEach((f) => f());
}

export function useHelpOn(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => true,
  );
}

/** Ícono "?" que muestra una explicación al pasar el mouse o tocarlo. */
export function Help({ children }: { children: ReactNode }) {
  const on = useHelpOn();
  const ref = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; below: boolean } | null>(null);
  if (!on) return null;
  const show = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const w = Math.min(280, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 12));
    const below = r.bottom + 160 < window.innerHeight;
    setPos({ top: below ? r.bottom + 8 : r.top - 8, left, below });
  };
  return (
    <span className="help">
      <button
        type="button"
        ref={ref}
        className="help-dot"
        aria-label="Ayuda"
        onMouseEnter={show}
        onMouseLeave={() => setPos(null)}
        onFocus={show}
        onBlur={() => setPos(null)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (pos) setPos(null);
          else show();
        }}
      >
        <HelpCircle />
      </button>
      {pos && (
        <span className={`help-pop ${pos.below ? '' : 'up'}`} role="tooltip" style={{ top: pos.top, left: pos.left, width: Math.min(280, window.innerWidth - 24) }}>
          {children}
        </span>
      )}
    </span>
  );
}

/** Recuadro de ayuda dentro de la página. */
export function HelpNote({ title = 'Ayuda', children }: { title?: string; children: ReactNode }) {
  const on = useHelpOn();
  if (!on) return null;
  return (
    <div className="help-note">
      <Lightbulb />
      <div>
        <strong>{title}</strong>
        <div>{children}</div>
      </div>
    </div>
  );
}

export function HelpToggle() {
  const on = useHelpOn();
  return <Switch checked={on} onChange={setHelpOn} color="#0891b2" label={<span className="small">Mostrar ayudas</span>} />;
}
