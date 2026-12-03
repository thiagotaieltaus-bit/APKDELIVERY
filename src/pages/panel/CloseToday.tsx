import { DoorClosed, DoorOpen } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../api';
import { Button, Field, Modal, useToast } from '../../components/ui';
import { todayISO } from '../../lib/domain';
import type { Business } from '../../lib/types';

/** Botón "Cerrar la tienda hoy" con motivo opcional que ve el cliente. */
export function CloseTodayButton({ business: b, onChange, size }: { business: Business; onChange: (b: Business) => void; size?: 'sm' | 'lg' }) {
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const closedToday = b.settings.closedOn === todayISO();

  async function apply(closed: boolean, why: string) {
    setBusy(true);
    try {
      const upd = await api.updateBusiness(b.id, { settings: { ...b.settings, closedOn: closed ? todayISO() : null, closedReason: closed ? why.trim() : '' } });
      onChange(upd);
      toast(closed ? 'Tienda cerrada por hoy' : 'Tienda abierta de nuevo');
      setAsk(false);
      setReason('');
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {closedToday ? (
        <Button variant="primary" size={size} loading={busy} onClick={() => apply(false, '')}>
          <DoorOpen /> Volver a abrir hoy
        </Button>
      ) : (
        <Button variant="danger" size={size} onClick={() => setAsk(true)}>
          <DoorClosed /> Cerrar la tienda hoy
        </Button>
      )}
      {ask && (
        <Modal
          title="Cerrar la tienda hoy"
          icon={<div className="icon-tile sm tone-red"><DoorClosed /></div>}
          onClose={() => setAsk(false)}
          footer={
            <div className="row nowrap" style={{ justifyContent: 'flex-end' }}>
              <Button onClick={() => setAsk(false)}>Cancelar</Button>
              <Button variant="danger" loading={busy} onClick={() => apply(true, reason)}>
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
    </>
  );
}
