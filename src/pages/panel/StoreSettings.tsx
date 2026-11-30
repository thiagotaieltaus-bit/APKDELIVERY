import { useState } from 'react';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { Field, useToast } from '../../components/ui';
import { DAY_NAMES, DEFAULT_MESSAGES, PAYMENT_LABEL, isOpenNow, orderStatusLabel, todayISO, uid } from '../../lib/domain';
import type { BusinessSettings, FieldMode, OrderStatus, PaymentMethodKey } from '../../lib/types';
import { usePanel } from './Panel';

export default function StoreSettings() {
  const { business: b, setBusiness, premium } = usePanel();
  const toast = useToast();
  const [info, setInfo] = useState({ name: b.name, tagline: b.tagline, whatsapp: b.whatsapp, address: b.address, instagram: b.instagram });
  const [s, setS] = useState<BusinessSettings>(structuredClone(b.settings));
  const [busy, setBusy] = useState(false);
  const closedToday = b.settings.closedOn === todayISO();

  async function save(patch?: Partial<BusinessSettings>) {
    if (info.whatsapp.replace(/\D/g, '').length < 10) return toast('Revisá el WhatsApp: con código de país, ej. 5491123456789', 'bad');
    setBusy(true);
    try {
      const upd = await api.updateBusiness(b.id, { ...info, settings: { ...s, ...patch } });
      setBusiness(upd);
      setS(structuredClone(upd.settings));
      toast('Cambios guardados');
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  }

  async function toggleClosed() {
    const settings = { ...b.settings, closedOn: closedToday ? null : todayISO() };
    try {
      const upd = await api.updateBusiness(b.id, { settings });
      setBusiness(upd);
      setS((x) => ({ ...x, closedOn: settings.closedOn }));
      toast(closedToday ? 'Tienda abierta de nuevo' : 'Tienda cerrada por hoy');
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  }

  const setDay = (d: number, patch: Partial<BusinessSettings['hours'][string]>) => setS((x) => ({ ...x, hours: { ...x.hours, [d]: { ...x.hours[String(d)], ...patch } } }));

  return (
    <>
      <PageHead
        title="Mi tienda"
        sub={isOpenNow(b.settings) ? 'Ahora: abierta' : 'Ahora: cerrada'}
        actions={
          <button className={`btn ${closedToday ? 'primary' : 'danger'}`} onClick={toggleClosed}>
            {closedToday ? 'Volver a abrir hoy' : 'Cerrar la tienda hoy'}
          </button>
        }
      />
      <div className="stack" style={{ maxWidth: 760 }}>
        <section className="card stack">
          <h2>Datos del comercio</h2>
          <div className="grid2">
            <Field label="Nombre">
              <input className="input" value={info.name} onChange={(e) => setInfo({ ...info, name: e.target.value })} />
            </Field>
            <Field label="WhatsApp que recibe los pedidos" hint="Con código de país, sin 0 ni 15. Ej: 5491123456789">
              <input className="input" inputMode="tel" value={info.whatsapp} onChange={(e) => setInfo({ ...info, whatsapp: e.target.value })} />
            </Field>
          </div>
          <Field label="Frase de portada">
            <input className="input" value={info.tagline} onChange={(e) => setInfo({ ...info, tagline: e.target.value })} />
          </Field>
          <div className="grid2">
            <Field label="Dirección del local">
              <input className="input" value={info.address} onChange={(e) => setInfo({ ...info, address: e.target.value })} />
            </Field>
            <Field label="Instagram">
              <input className="input" value={info.instagram} placeholder="@tucomercio" onChange={(e) => setInfo({ ...info, instagram: e.target.value })} />
            </Field>
          </div>
          <div className="grid2">
            <Field label="Nombre de la sección de productos">
              <input className="input" value={s.labels.catalog} onChange={(e) => setS({ ...s, labels: { ...s.labels, catalog: e.target.value } })} />
            </Field>
            <Field label="Texto del botón de compra">
              <input className="input" value={s.labels.cta} onChange={(e) => setS({ ...s, labels: { ...s.labels, cta: e.target.value } })} />
            </Field>
          </div>
        </section>

        <section className="card stack">
          <div className="spread">
            <h2 style={{ margin: 0 }}>Horarios</h2>
            <label className="check">
              <input type="checkbox" checked={s.useHours} onChange={(e) => setS({ ...s, useHours: e.target.checked })} /> Usar horarios
            </label>
          </div>
          {!s.useHours && <p className="muted small">La tienda acepta pedidos a cualquier hora.</p>}
          {s.useHours &&
            [1, 2, 3, 4, 5, 6, 0].map((d) => {
              const day = s.hours[String(d)] ?? { open: false, ranges: [] };
              return (
                <div key={d} className="row" style={{ alignItems: 'flex-start' }}>
                  <label className="check" style={{ width: 130 }}>
                    <input type="checkbox" checked={day.open} onChange={(e) => setDay(d, { open: e.target.checked, ranges: e.target.checked && !day.ranges.length ? [{ from: '09:00', to: '18:00' }] : day.ranges })} />
                    {DAY_NAMES[d]}
                  </label>
                  {day.open ? (
                    <div className="stack" style={{ gap: 6 }}>
                      {day.ranges.map((r, i) => (
                        <div key={i} className="row">
                          <input className="input" type="time" style={{ width: 120 }} value={r.from} onChange={(e) => setDay(d, { ranges: day.ranges.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)) })} />
                          a
                          <input className="input" type="time" style={{ width: 120 }} value={r.to} onChange={(e) => setDay(d, { ranges: day.ranges.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)) })} />
                          <button className="btn sm ghost" onClick={() => setDay(d, { ranges: day.ranges.filter((_, j) => j !== i) })} aria-label="Quitar franja">
                            ✕
                          </button>
                        </div>
                      ))}
                      {day.ranges.length < 3 && (
                        <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setDay(d, { ranges: [...day.ranges, { from: '19:00', to: '23:00' }] })}>
                          + Franja
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="muted" style={{ paddingTop: 2 }}>
                      Cerrado
                    </span>
                  )}
                </div>
              );
            })}
          {s.useHours && (
            <p className="muted small" style={{ margin: 0 }}>
              Si cerrás después de medianoche, poné por ejemplo 20:00 a 01:00.
            </p>
          )}
        </section>

        <section className="card stack">
          <h2>Entrega</h2>
          <div className="row">
            <label className="check">
              <input type="checkbox" checked={s.delivery.enabled} onChange={(e) => setS({ ...s, delivery: { ...s.delivery, enabled: e.target.checked } })} /> Hago envíos
            </label>
            <label className="check">
              <input type="checkbox" checked={s.delivery.pickup} onChange={(e) => setS({ ...s, delivery: { ...s.delivery, pickup: e.target.checked } })} /> Retiro en el local
            </label>
          </div>
          {s.delivery.enabled && (
            <>
              <div className="grid2">
                {s.delivery.zones.length === 0 && (
                  <Field label="Costo de envío fijo">
                    <input className="input" inputMode="numeric" value={s.delivery.fee} onChange={(e) => setS({ ...s, delivery: { ...s.delivery, fee: Number(e.target.value.replace(/\D/g, '')) || 0 } })} />
                  </Field>
                )}
                <Field label="Pedido mínimo para envío">
                  <input className="input" inputMode="numeric" value={s.delivery.minOrder} onChange={(e) => setS({ ...s, delivery: { ...s.delivery, minOrder: Number(e.target.value.replace(/\D/g, '')) || 0 } })} />
                </Field>
              </div>
              <div className="stack" style={{ gap: 6 }}>
                <strong className="small">Zonas con precio distinto (opcional)</strong>
                {s.delivery.zones.map((z) => (
                  <div key={z.id} className="inline-input">
                    <input className="input" value={z.name} placeholder="Zona" onChange={(e) => setS({ ...s, delivery: { ...s.delivery, zones: s.delivery.zones.map((x) => (x.id === z.id ? { ...x, name: e.target.value } : x)) } })} />
                    <input
                      className="input"
                      inputMode="numeric"
                      value={z.fee}
                      onChange={(e) => setS({ ...s, delivery: { ...s.delivery, zones: s.delivery.zones.map((x) => (x.id === z.id ? { ...x, fee: Number(e.target.value.replace(/\D/g, '')) || 0 } : x)) } })}
                    />
                    <button className="btn sm ghost" onClick={() => setS({ ...s, delivery: { ...s.delivery, zones: s.delivery.zones.filter((x) => x.id !== z.id) } })} aria-label="Quitar zona">
                      ✕
                    </button>
                  </div>
                ))}
                <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setS({ ...s, delivery: { ...s.delivery, zones: [...s.delivery.zones, { id: uid(), name: '', fee: 0 }] } })}>
                  + Zona
                </button>
              </div>
            </>
          )}
        </section>

        <section className="card stack">
          <h2>Cobro y datos del pedido</h2>
          <div className="row">
            {(Object.keys(PAYMENT_LABEL) as PaymentMethodKey[]).map((k) => (
              <label key={k} className="check">
                <input type="checkbox" checked={s.paymentMethods[k]} onChange={(e) => setS({ ...s, paymentMethods: { ...s.paymentMethods, [k]: e.target.checked } })} /> {PAYMENT_LABEL[k]}
              </label>
            ))}
          </div>
          {s.paymentMethods.transfer && (
            <Field label="Alias o CBU para transferencias" hint="Se le muestra al cliente cuando elige transferencia.">
              <input className="input" value={s.transferAlias} onChange={(e) => setS({ ...s, transferAlias: e.target.value })} />
            </Field>
          )}
          <div className="grid2">
            <ModeSelect label="Franja horaria" value={s.orderFields.timeSlot} onChange={(v) => setS({ ...s, orderFields: { ...s.orderFields, timeSlot: v } })} />
            <ModeSelect label="Notas del pedido" value={s.orderFields.notes} onChange={(v) => setS({ ...s, orderFields: { ...s.orderFields, notes: v } })} />
          </div>
          {s.orderFields.timeSlot !== 'off' && (
            <Field label="Franjas horarias (una por línea)">
              <textarea
                className="input"
                value={s.timeSlots.join('\n')}
                onChange={(e) =>
                  setS({
                    ...s,
                    timeSlots: e.target.value.split('\n').map((x) => x.trimStart()),
                  })
                }
                onBlur={() => setS({ ...s, timeSlots: s.timeSlots.map((x) => x.trim()).filter(Boolean) })}
              />
            </Field>
          )}
        </section>

        {premium && (
          <section className="card stack">
            <h2>Mensajes de aviso por WhatsApp</h2>
            <p className="muted small" style={{ margin: 0 }}>
              Se usan en el panel de pedidos al cambiar de estado. Podés usar {'{nombre}'}, {'{numero}'}, {'{comercio}'}, {'{total}'} y {'{seguimiento}'}.
            </p>
            {(['accepted', 'preparing', 'on_the_way', 'delivered', 'cancelled'] as OrderStatus[]).map((st) => (
              <Field key={st} label={orderStatusLabel(st)}>
                <textarea className="input" style={{ minHeight: 60 }} value={s.messages[st] ?? DEFAULT_MESSAGES[st] ?? ''} onChange={(e) => setS({ ...s, messages: { ...s.messages, [st]: e.target.value } })} />
              </Field>
            ))}
          </section>
        )}

        <div style={{ position: 'sticky', bottom: 12 }}>
          <button className="btn primary block" style={{ minHeight: 48 }} disabled={busy} onClick={() => save()}>
            {busy ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      </div>
    </>
  );
}

function ModeSelect({ label, value, onChange }: { label: string; value: FieldMode; onChange: (v: FieldMode) => void }) {
  return (
    <Field label={label}>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value as FieldMode)}>
        <option value="off">No pedir</option>
        <option value="optional">Opcional</option>
        <option value="required">Obligatorio</option>
      </select>
    </Field>
  );
}
