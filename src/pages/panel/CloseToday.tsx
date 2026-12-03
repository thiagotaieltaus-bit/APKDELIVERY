import { DoorClosed, DoorOpen } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../api';
import { Button, Field, Modal, useToast } from '../../components/ui';
import { isOpenNow, todayISO } from '../../lib/domain';
import type { Business, BusinessSettings } from '../../lib/types';

/**
 * Abrir o cerrar la tienda a mano, por hoy:
 * - Abierta → "Cerrar la tienda hoy" (con motivo opcional que ve el cliente).
 * - Cerrada (por horario, feriado o a mano) → "Abrir ahora": toma pedidos hasta las 23:59 o hasta que la cierres.
 */
export function CloseTodayButton({ business: b, onChange, size }: { business: Business; onChange: (b: Business) => void; size?: 'sm' | 'lg' }) {
  const toast = useToast();
  const [ask, setAsk] = useState<'close' | 'open' | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const open = isOpenNow(b.settings);
  const today = todayISO();

  async function save(settings: BusinessSettings, msg: string) {
    setBusy(true);
    try {
      onChange(await api.updateBusiness(b.id, { settings }));
      toast(msg);
      setAsk(null);
      setReason('');
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  }

  const close = () => save({ ...b.settings, closedOn: today, closedReason: reason.trim(), openOn: null }, 'Tienda cerrada por hoy');
  const reopen = () => {
    // Si la cerró a mano dentro del horario, alcanza con sacar el cierre; si no, se abre fuera de horario.
    const cleared: BusinessSettings = { ...b.settings, closedOn: null, closedReason: '' };
    save(isOpenNow(cleared) ? cleared : { ...cleared, openOn: today }, 'Tienda abierta: ya recibe pedidos');
  };

  return (
    <>
      {open ? (
        <Button variant="danger" size={size} onClick={() => setAsk('close')}>
          <DoorClosed /> Cerrar la tienda hoy
        </Button>
      ) : b.settings.closedOn === today ? (
        <Button variant="primary" size={size} loading={busy} onClick={reopen}>
          <DoorOpen /> Volver a abrir hoy
        </Button>
      ) : (
        <Button variant="primary" size={size} onClick={() => setAsk('open')}>
          <DoorOpen /> Abrir ahora
        </Button>
      )}
      {ask === 'close' && (
        <Modal
          title="Cerrar la tienda hoy"
          icon={<div className="icon-tile sm tone-red"><DoorClosed /></div>}
          onClose={() => setAsk(null)}
          footer={
            <div className="row nowrap" style={{ justifyContent: 'flex-end' }}>
              <Button onClick={() => setAsk(null)}>Cancelar</Button>
              <Button variant="danger" loading={busy} onClick={close}>
                Cerrar por hoy
              </Button>
            </div>
          }
        >
          <div className="stack">
            <p className="muted" style={{ margin: 0 }}>
              La tienda se puede mirar, pero no recibe pedidos hasta mañana (o hasta que la vuelvas a abrir).
            </p>
            <Field label="Motivo (opcional, lo ve el cliente)">
              <input className="input" value={reason} maxLength={120} onChange={(e) => setReason(e.target.value)} placeholder="Ej: cerramos por inventario, nos quedamos sin gas" autoFocus />
            </Field>
          </div>
        </Modal>
      )}
      {ask === 'open' && (
        <Modal
          title="Abrir la tienda ahora"
          icon={<div className="icon-tile sm tone-green"><DoorOpen /></div>}
          onClose={() => setAsk(null)}
          footer={
            <div className="row nowrap" style={{ justifyContent: 'flex-end' }}>
              <Button onClick={() => setAsk(null)}>Cancelar</Button>
              <Button variant="primary" loading={busy} onClick={reopen}>
                Abrir ahora
              </Button>
            </div>
          }
        >
          <p className="muted" style={{ margin: 0 }}>
            Aunque estés fuera de tu horario (o sea un día cerrado), la tienda va a recibir pedidos <b>hasta las 23:59 de hoy</b> o hasta que la cierres. Mañana vuelve a tu horario de siempre.
          </p>
        </Modal>
      )}
    </>
  );
}
