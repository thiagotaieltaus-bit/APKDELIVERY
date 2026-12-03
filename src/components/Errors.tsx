import { AlertTriangle, ArrowLeft, Home, RotateCw } from 'lucide-react';
import { Component, lazy, type ComponentType, type ErrorInfo, type ReactNode } from 'react';

const RELOAD_KEY = 'geskko_reloaded_at';

/** ¿El error viene de una parte de la app que ya no existe (porque se publicó una versión nueva)? */
export function isChunkError(e: unknown): boolean {
  const msg = String((e as Error)?.message ?? e);
  return /dynamically imported module|Importing a module script failed|Failed to fetch|error loading dynamically|ChunkLoadError|Unable to preload CSS|MIME type/i.test(msg);
}

/** Recarga la página una sola vez cada 20 segundos (evita bucles). Devuelve true si recargó. */
export function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - last < 20000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    /* sin almacenamiento: recarga igual */
  }
  window.location.reload();
  return true;
}

/** lazy() que, si falla la descarga por una versión nueva publicada, recarga la página. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() =>
    load().catch((e) => {
      if (isChunkError(e) && reloadOnce()) return new Promise<{ default: T }>(() => {});
      throw e;
    }),
  );
}

interface State {
  error: Error | null;
}

/** Atrapa cualquier error de pantalla: muestra un aviso con salida en vez de dejar la página en blanco. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('Error de pantalla', error, info.componentStack);
    if (isChunkError(error)) reloadOnce();
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    // Al navegar a otra página, se intenta de nuevo.
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const chunk = isChunkError(error);
    return (
      <div className="center-page">
        <div className="card stack" style={{ width: 'min(100%, 460px)', textAlign: 'center', alignItems: 'center' }}>
          <div className="icon-tile tone-orange" style={{ width: 52, height: 52 }}>
            <AlertTriangle />
          </div>
          <h2 style={{ margin: 0 }}>{chunk ? 'Hay una versión nueva' : 'Algo no salió bien'}</h2>
          <p className="muted" style={{ margin: 0 }}>
            {chunk ? 'Publicamos una actualización. Recargá la página para seguir.' : 'No se pudo mostrar esta pantalla. No se perdió nada de lo que ya estaba guardado.'}
          </p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn" onClick={() => (history.length > 1 ? history.back() : (location.href = '/'))}>
              <ArrowLeft /> Volver
            </button>
            <button
              className="btn primary"
              onClick={() => {
                try {
                  sessionStorage.removeItem(RELOAD_KEY);
                } catch {
                  /* noop */
                }
                location.reload();
              }}
            >
              <RotateCw /> Recargar
            </button>
            <a className="btn ghost" href="/">
              <Home /> Inicio
            </a>
          </div>
          {!chunk && <code className="muted xs" style={{ wordBreak: 'break-word' }}>{error.message}</code>}
        </div>
      </div>
    );
  }
}
