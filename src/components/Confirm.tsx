import { AlertTriangle, HelpCircle } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useBlocker } from 'react-router-dom';
import { Button, Modal } from './ui';

export interface ConfirmOptions {
  title: string;
  text?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}
type ConfirmFn = (o: ConfirmOptions) => Promise<boolean>;
const Ctx = createContext<ConfirmFn>(async () => true);

/** Diálogo de confirmación propio (reemplaza al confirm() del navegador). */
export const useConfirm = () => useContext(Ctx);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const confirm = useCallback<ConfirmFn>((o) => new Promise<boolean>((resolve) => setState({ ...o, resolve })), []);
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  return (
    <Ctx.Provider value={confirm}>
      {children}
      {state && (
        <Modal
          title={state.title}
          icon={<div className={`icon-tile sm ${state.danger ? 'tone-red' : 'tone-blue'}`}>{state.danger ? <AlertTriangle /> : <HelpCircle />}</div>}
          onClose={() => close(false)}
          footer={
            <div className="row nowrap" style={{ justifyContent: 'flex-end' }}>
              <Button onClick={() => close(false)}>{state.cancelLabel ?? 'Cancelar'}</Button>
              <Button variant={state.danger ? 'danger' : 'primary'} onClick={() => close(true)} autoFocus>
                {state.confirmLabel ?? 'Confirmar'}
              </Button>
            </div>
          }
        >
          {state.text && <div className="muted">{state.text}</div>}
        </Modal>
      )}
    </Ctx.Provider>
  );
}

/**
 * Avisa antes de salir con cambios sin guardar: al cambiar de pantalla dentro
 * de la app y al cerrar o recargar la pestaña.
 */
export function useUnsavedChanges(dirtyArg: boolean | (() => boolean)) {
  const confirm = useConfirm();
  const isDirty = () => (typeof dirtyArg === 'function' ? dirtyArg() : dirtyArg);
  const dirty = isDirty();
  const blocker = useBlocker(({ currentLocation, nextLocation }) => isDirty() && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search));
  const asking = useRef(false);

  useEffect(() => {
    if (blocker.state !== 'blocked' || asking.current) return;
    asking.current = true;
    confirm({
      title: 'Tenés cambios sin guardar',
      text: 'Si salís ahora, se pierden los cambios que no guardaste.',
      confirmLabel: 'Salir sin guardar',
      cancelLabel: 'Seguir editando',
      danger: true,
    }).then((ok) => {
      asking.current = false;
      if (ok) blocker.proceed();
      else blocker.reset();
    });
  }, [blocker, confirm]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);
}
