import { CalendarDays, CalendarOff, Clock, CreditCard, Eye, MessageCircle, Plus, Save, Store as StoreIcon, Trash2, Truck, X } from 'lucide-react';
import { useUnsavedChanges } from '../../components/Confirm';
import { CloseTodayButton } from './CloseToday';
import { useMemo, useState, type ReactNode } from 'react';
import { api } from '../../api';
import { PageHead } from '../../components/Layout';
import { WithPreview } from '../../components/LivePreview';
import { Help, HelpNote } from '../../components/Help';
import { Button, Field, Switch, useToast } from '../../components/ui';
import { DAY_NAMES, DEFAULT_MESSAGES, PAYMENT_LABEL, formatDayMonth, isOpenNow, orderStatusLabel, todayISO, uid, instagramUrl, normalizePhone, prettyPhone, HEADER_DEFAULTS } from '../../lib/domain';
import { PhoneCheck } from '../../components/WhatsApp';
import type { BookingSettings, BusinessSettings, FieldMode, HeaderInfoKey, OrderStatus, PaymentMethodKey } from '../../lib/types';
import { usePanel } from './Panel';
import { bookingOf } from '../../lib/booking';

export default function StoreSettings() {
  const { business: b, setBusiness, premium, refresh } = usePanel();
  const toast = useToast();
  const [info, setInfo] = useState({ name: b.name, tagline: b.tagline, whatsapp: prettyPhone(b.whatsapp), address: b.address, instagram: b.instagram });
  const [s, setS] = useState<BusinessSettings>(structuredClone(b.settings));
  const [busy, setBusy] = useState(false);
  const bk = bookingOf(s);
  const setBk = (patch: Partial<BookingSettings>) => setS({ ...s, booking: { ...bk, ...patch } });
  const baseline = JSON.stringify({ info: { name: b.name, tagline: b.tagline, whatsapp: prettyPhone(b.whatsapp), address: b.address, instagram: b.instagram }, s: { ...b.settings, closedOn: null, closedReason: '', openOn: null } });
  const dirty = JSON.stringify({ info, s: { ...s, closedOn: null, closedReason: '', openOn: null } }) !== baseline;
  useUnsavedChanges(dirty);

  // Se puede guardar a medias: lo que falte queda en "Pendientes" del Inicio.
  async function save() {
    if (s.paymentLink && !/^https:\/\/\S+\.\S+/i.test(s.paymentLink)) return toast('El link de pago tiene que empezar con https:// (o dejalo vacío)', 'bad');
    setBusy(true);
    try {
      const closures = (s.closures ?? []).filter((c) => c.date).sort((x, y) => x.date.localeCompare(y.date));
      const wa = normalizePhone(info.whatsapp);
      const upd = await api.updateBusiness(b.id, { ...info, whatsapp: wa.ok ? wa.digits : info.whatsapp.trim(), instagram: instagramUrl(info.instagram) ? '@' + instagramUrl(info.instagram).split('/').pop() : info.instagram.trim(), settings: { ...s, closures, closedOn: b.settings.closedOn, closedReason: b.settings.closedReason ?? '', openOn: b.settings.openOn ?? null, promotions: b.settings.promotions ?? [] } });
      setBusiness(upd);
      setInfo((x) => ({ ...x, instagram: upd.instagram, whatsapp: prettyPhone(upd.whatsapp) }));
      setS(structuredClone(upd.settings));
      refresh();
      toast(wa.ok ? 'Cambios guardados' : 'Guardado. Revisá el WhatsApp: sin un número válido no te llegan los pedidos', wa.ok ? 'ok' : 'bad');
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  }

  const setDay = (d: number, patch: Partial<BusinessSettings['hours'][string]>) => setS((x) => ({ ...x, hours: { ...x.hours, [d]: { ...x.hours[String(d)], ...patch } } }));

  const preview = useMemo(() => {
    const wa = normalizePhone(info.whatsapp);
    return { business: { ...info, whatsapp: wa.ok ? wa.digits : info.whatsapp, settings: s } };
  }, [info, s]);

  return (
    <>
      <PageHead
        title="Horarios y datos"
        sub={
          <span className="row">
            {isOpenNow(b.settings) ? <span className="badge ok"><span className="dot live" /> Abierta ahora</span> : <span className="badge bad"><span className="dot" /> Cerrada ahora</span>}
            Datos, horarios, envíos y cobros de tu tienda.
          </span>
        }
        actions={
          <CloseTodayButton
            business={b}
            onChange={(upd) => {
              setBusiness(upd);
              setS((x) => ({ ...x, closedOn: upd.settings.closedOn, closedReason: upd.settings.closedReason, openOn: upd.settings.openOn ?? null }));
            }}
          />
        }
      />
      <WithPreview slug={b.slug} patch={preview}>
      <div className="stack">
        <HelpNote title="Vista previa en vivo">
          Todo lo que escribas acá (nombre, frase de portada, horarios, envíos) se ve al instante en el teléfono. Se publica cuando tocás <strong>Guardar cambios</strong>.
        </HelpNote>
        <section className="card stack anim-in">
          <SectionHead icon={<StoreIcon />} tone="blue" title="Datos del comercio" />
          <div className="grid2">
            <Field label="Nombre">
              <input className="input" value={info.name} onChange={(e) => setInfo({ ...info, name: e.target.value })} />
            </Field>
            <Field label="WhatsApp que recibe los pedidos" hint={<PhoneCheck value={info.whatsapp} />}>
              <input className="input" inputMode="tel" placeholder="Ej: 11 2345 6789" value={info.whatsapp} onChange={(e) => setInfo({ ...info, whatsapp: e.target.value })} />
            </Field>
          </div>
          <Field label="Frase de portada" hint="Aparece debajo del nombre, arriba de todo en tu tienda.">
            <input className="input" value={info.tagline} onChange={(e) => setInfo({ ...info, tagline: e.target.value })} />
          </Field>
          <div className="grid2">
            <Field label="Dirección del local">
              <input className="input" value={info.address} onChange={(e) => setInfo({ ...info, address: e.target.value })} />
            </Field>
            <Field
              label="Instagram"
              hint={
                info.instagram.trim()
                  ? instagramUrl(info.instagram)
                    ? `Se ve en la cabecera de tu tienda y abre ${instagramUrl(info.instagram).replace('https://', '')}`
                    : 'Escribí tu usuario (ej. @tucomercio) o pegá el link de tu perfil.'
                  : 'Pegá el link de tu perfil o escribí tu usuario.'
              }
            >
              <input className="input" value={info.instagram} placeholder="@tucomercio o instagram.com/tucomercio" onChange={(e) => setInfo({ ...info, instagram: e.target.value })} />
            </Field>
          </div>
          <div className="grid2">
            <Field label="Nombre de la sección de productos" hint="Ej: Menú, Carta, Catálogo.">
              <input className="input" value={s.labels.catalog} onChange={(e) => setS({ ...s, labels: { ...s.labels, catalog: e.target.value } })} />
            </Field>
            <Field label="Texto del botón de compra">
              <input className="input" value={s.labels.cta} onChange={(e) => setS({ ...s, labels: { ...s.labels, cta: e.target.value } })} />
            </Field>
          </div>
        </section>

        <section className="card stack anim-in" style={{ '--i': 1 } as React.CSSProperties}>
          <SectionHead icon={<Eye />} tone="blue" title="Datos de la cabecera" help="Son los carteles que se ven debajo del nombre de tu tienda. Prendé solo los que quieras mostrar: la información sigue guardada y el WhatsApp y el alias igual aparecen solos cuando el cliente hace el pedido." />
          <div className="header-toggles">
            {(
              [
                ['hours', 'Horarios', 'Botón para ver los horarios de la semana'],
                ['delivery', 'Envío', 'Si hacés envíos y su costo'],
                ['pickup', 'Retiro en el local', 'Si se puede pasar a buscar'],
                ['address', 'Dirección', 'Abre el mapa al tocarla'],
                ['instagram', 'Instagram', 'Tu usuario, lleva a tu perfil'],
                ['whatsapp', 'WhatsApp', 'Tu número (el pedido ya llega por WhatsApp solo)'],
                ['alias', 'Alias para transferir', 'Se copia al tocarlo (también aparece al pagar)'],
              ] as [HeaderInfoKey, string, string][]
            ).map(([k, label, hint]) => (
              <div key={k} className="header-toggle">
                <div className="grow">
                  <strong>{label}</strong>
                  <div className="muted xs">{hint}</div>
                </div>
                <Switch checked={s.header?.[k] ?? HEADER_DEFAULTS[k]} onChange={(v) => setS({ ...s, header: { ...s.header, [k]: v } })} label={<span className="small">{(s.header?.[k] ?? HEADER_DEFAULTS[k]) ? 'Se ve' : 'Oculto'}</span>} />
              </div>
            ))}
          </div>
        </section>

        <section className="card stack anim-in" style={{ '--i': 1 } as React.CSSProperties}>
          <SectionHead
            icon={<CalendarDays />}
            tone="violet"
            title="Turnos"
            help="Para barberías, uñas, tatuajes, masajes, estética y cualquier servicio con horario. El cliente elige el servicio, el día y un horario libre, y te llega la reserva por WhatsApp."
            action={
              <Switch
                checked={bk.enabled}
                onChange={(v) =>
                  setS({
                    ...s,
                    booking: { ...bk, enabled: v },
                    // Textos de la tienda acordes (si siguen siendo los de fábrica)
                    labels: v
                      ? { catalog: /men[uú]|cat[aá]logo|productos/i.test(s.labels.catalog) ? 'Servicios' : s.labels.catalog, cta: /pedido|comprar/i.test(s.labels.cta) ? 'Reservar turno' : s.labels.cta }
                      : { catalog: s.labels.catalog === 'Servicios' ? 'Catálogo' : s.labels.catalog, cta: s.labels.cta === 'Reservar turno' ? 'Hacer pedido' : s.labels.cta },
                  })
                }
                label="Trabajo con turnos"
              />
            }
          />
          {!bk.enabled ? (
            <p className="muted small" style={{ margin: 0 }}>
              Tu tienda toma pedidos (comida, productos). Activalo si en vez de pedidos das turnos: tus productos pasan a ser servicios con duración.
            </p>
          ) : (
            <>
              <div className="grid2">
                <Field label="Los turnos empiezan cada" hint="Ej: cada 30 min → 10:00, 10:30, 11:00…">
                  <select className="input" value={bk.stepMin} onChange={(e) => setBk({ stepMin: Number(e.target.value) })}>
                    {[10, 15, 20, 30, 45, 60].map((m) => (
                      <option key={m} value={m}>
                        {m} minutos
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Clientes que atendés a la vez" hint="Sillas, camillas o profesionales trabajando al mismo tiempo.">
                  <select className="input" value={bk.capacity} onChange={(e) => setBk({ capacity: Number(e.target.value) })}>
                    {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                      <option key={n} value={n}>
                        {n === 1 ? '1 cliente' : `${n} clientes`}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Se puede reservar hasta">
                  <select className="input" value={bk.daysAhead} onChange={(e) => setBk({ daysAhead: Number(e.target.value) })}>
                    {[7, 14, 21, 30, 60].map((n) => (
                      <option key={n} value={n}>
                        {n} días adelante
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Anticipación mínima">
                  <select className="input" value={bk.minNoticeMin} onChange={(e) => setBk({ minNoticeMin: Number(e.target.value) })}>
                    {[
                      [0, 'Sin mínimo'],
                      [30, '30 minutos antes'],
                      [60, '1 hora antes'],
                      [120, '2 horas antes'],
                      [720, '12 horas antes'],
                      [1440, 'Un día antes'],
                    ].map(([n, l]) => (
                      <option key={n} value={n}>
                        {l}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                Los turnos se dan dentro de tus <b>horarios</b> (abajo) y no en los días cerrados. La duración de cada servicio se carga en <b>Servicios y precios</b>.
              </p>
            </>
          )}
        </section>

        <section className="card stack anim-in" style={{ '--i': 1 } as React.CSSProperties}>
          <SectionHead icon={<Clock />} tone="violet" title="Horarios" help="Fuera de horario la tienda se puede mirar, pero no acepta pedidos. Si cerrás después de medianoche, poné por ejemplo 20:00 a 01:00." action={<Switch checked={s.useHours} onChange={(v) => setS({ ...s, useHours: v })} label="Usar horarios" />} />
          {!s.useHours && <p className="muted small">La tienda acepta pedidos a cualquier hora.</p>}
          {s.useHours &&
            [1, 2, 3, 4, 5, 6, 0].map((d) => {
              const day = s.hours[String(d)] ?? { open: false, ranges: [] };
              return (
                <div key={d} className="row" style={{ alignItems: 'flex-start', padding: '0.35rem 0', borderTop: '1px solid #f0f2f6' }}>
                  <div style={{ width: 150, paddingTop: 8 }}>
                    <Switch checked={day.open} onChange={(v) => setDay(d, { open: v, ranges: v && !day.ranges.length ? [{ from: '09:00', to: '18:00' }] : day.ranges })} label={<span className="strong small">{DAY_NAMES[d]}</span>} />
                  </div>
                  {day.open ? (
                    <div className="stack" style={{ gap: 6 }}>
                      {day.ranges.map((r, i) => (
                        <div key={i} className="row">
                          <input className="input" type="time" style={{ width: 120 }} value={r.from} onChange={(e) => setDay(d, { ranges: day.ranges.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)) })} />
                          a
                          <input className="input" type="time" style={{ width: 120 }} value={r.to} onChange={(e) => setDay(d, { ranges: day.ranges.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)) })} />
                          <Button size="sm" variant="ghost" iconOnly onClick={() => setDay(d, { ranges: day.ranges.filter((_, j) => j !== i) })} aria-label="Quitar franja">
                            <X />
                          </Button>
                        </div>
                      ))}
                      {day.ranges.length < 3 && (
                        <Button size="sm" variant="soft" style={{ alignSelf: 'flex-start' }} onClick={() => setDay(d, { ranges: [...day.ranges, { from: '19:00', to: '23:00' }] })}>
                          <Plus /> Franja
                        </Button>
                      )}
                    </div>
                  ) : (
                    <span className="muted small" style={{ paddingTop: 10 }}>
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

        <section className="card stack anim-in" style={{ '--i': 2 } as React.CSSProperties}>
          <SectionHead
            icon={<CalendarOff />}
            tone="red"
            title="Feriados y días sin atención"
            help="Esos días la tienda se puede mirar pero no acepta pedidos, y el cliente ve el motivo que escribas. Para cerrar solo hoy usá el botón “Cerrar la tienda hoy”."
          />
          {(s.closures ?? []).length === 0 && <p className="muted small" style={{ margin: 0 }}>No cargaste días cerrados.</p>}
          {(s.closures ?? []).map((c) => (
            <div key={c.id} className="closure-row">
              <input
                className="input"
                type="date"
                value={c.date}
                min={todayISO()}
                onChange={(e) => setS({ ...s, closures: (s.closures ?? []).map((x) => (x.id === c.id ? { ...x, date: e.target.value } : x)) })}
                aria-label="Fecha"
              />
              <input
                className="input"
                value={c.reason}
                maxLength={120}
                placeholder="Motivo que ve el cliente (ej: Feriado de Navidad)"
                onChange={(e) => setS({ ...s, closures: (s.closures ?? []).map((x) => (x.id === c.id ? { ...x, reason: e.target.value } : x)) })}
                aria-label="Motivo"
              />
              <Button size="sm" variant="ghost" iconOnly aria-label="Quitar día" onClick={() => setS({ ...s, closures: (s.closures ?? []).filter((x) => x.id !== c.id) })}>
                <Trash2 />
              </Button>
              {c.date && <span className="muted xs closure-when">{formatDayMonth(c.date)}</span>}
            </div>
          ))}
          <Button size="sm" variant="soft" style={{ alignSelf: 'flex-start' }} onClick={() => setS({ ...s, closures: [...(s.closures ?? []), { id: uid(), date: '', reason: '' }] })}>
            <Plus /> Agregar día cerrado
          </Button>
        </section>

        <section className="card stack anim-in" style={{ '--i': 2 } as React.CSSProperties}>
          <SectionHead icon={<Truck />} tone="orange" title="Entrega" help="Si cargás zonas, el cliente elige la suya y se cobra ese envío. Sin zonas se usa el costo fijo." />
          <div className="row" style={{ gap: '1.5rem' }}>
            <Switch checked={s.delivery.enabled} onChange={(v) => setS({ ...s, delivery: { ...s.delivery, enabled: v } })} label="Hago envíos" />
            <Switch checked={s.delivery.pickup} onChange={(v) => setS({ ...s, delivery: { ...s.delivery, pickup: v } })} label="Retiro en el local" />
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
                    <Button size="sm" variant="ghost" iconOnly onClick={() => setS({ ...s, delivery: { ...s.delivery, zones: s.delivery.zones.filter((x) => x.id !== z.id) } })} aria-label="Quitar zona">
                      <X />
                    </Button>
                  </div>
                ))}
                <Button size="sm" variant="soft" style={{ alignSelf: 'flex-start' }} onClick={() => setS({ ...s, delivery: { ...s.delivery, zones: [...s.delivery.zones, { id: uid(), name: '', fee: 0 }] } })}>
                  <Plus /> Zona
                </Button>
              </div>
            </>
          )}
        </section>

        <section className="card stack anim-in" style={{ '--i': 3 } as React.CSSProperties}>
          <SectionHead icon={<CreditCard />} tone="green" title="Cobro y datos del pedido" help="Los medios activos son los que el cliente puede elegir. El alias se le muestra cuando elige transferencia." />
          <div className="row" style={{ gap: '1.25rem' }}>
            {(Object.keys(PAYMENT_LABEL) as PaymentMethodKey[]).map((k) => (
              <Switch key={k} checked={s.paymentMethods[k]} onChange={(v) => setS({ ...s, paymentMethods: { ...s.paymentMethods, [k]: v } })} label={PAYMENT_LABEL[k]} />
            ))}
          </div>
          {s.paymentMethods.transfer && (
            <Field label="Alias o CBU para transferencias" hint="Se le muestra al cliente cuando elige transferencia. Le sirve desde cualquier app: Mercado Pago, Ualá, MODO, Naranja X o su banco.">
              <input className="input" value={s.transferAlias} onChange={(e) => setS({ ...s, transferAlias: e.target.value })} />
            </Field>
          )}
          {s.paymentMethods.mercadopago && (
            <Field label="Link de pago (opcional)" hint="Un link para cobrar con tarjeta o dinero en cuenta (en la app de Mercado Pago: Cobrar → Link de pago; también sirve uno de MODO, Ualá u otra). Si lo dejás vacío, le mandás el link por WhatsApp.">
              <input className="input" type="url" placeholder="https://link.mercadopago.com.ar/tunegocio" value={s.paymentLink ?? ''} onChange={(e) => setS({ ...s, paymentLink: e.target.value.trim() })} />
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
          <section className="card stack anim-in" style={{ '--i': 4 } as React.CSSProperties}>
            <SectionHead icon={<MessageCircle />} tone="teal" title="Mensajes de aviso por WhatsApp" help="Se usan en el tablero de pedidos: al cambiar el estado, se abre WhatsApp con este mensaje listo para enviar." />
            <p className="muted small" style={{ margin: 0 }}>
              Se usan en el panel de pedidos al cambiar de estado. Podés usar {'{nombre}'}, {'{numero}'}, {'{comercio}'}, {'{total}'} y {'{seguimiento}'}.
            </p>
            {(['accepted', 'on_the_way', 'delivered', 'cancelled'] as OrderStatus[]).map((st) => (
              <Field key={st} label={orderStatusLabel(st)}>
                <textarea className="input" style={{ minHeight: 60 }} value={s.messages[st] ?? DEFAULT_MESSAGES[st] ?? ''} onChange={(e) => setS({ ...s, messages: { ...s.messages, [st]: e.target.value } })} />
              </Field>
            ))}
          </section>
        )}

        <div style={{ position: 'sticky', bottom: 12 }}>
          <Button variant="primary" size="lg" block loading={busy} disabled={!dirty} onClick={() => save()}>
            {!busy && <Save />} {busy ? 'Guardando…' : dirty ? 'Guardar cambios' : 'Todo guardado'}
          </Button>
        </div>
      </div>
      </WithPreview>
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

function SectionHead({ icon, tone, title, action, help }: { icon: ReactNode; tone: string; title: string; action?: ReactNode; help?: ReactNode }) {
  return (
    <div className="spread">
      <div className="card-title">
        <div className={`icon-tile sm tone-${tone}`}>{icon}</div>
        <h2 style={{ margin: 0 }}>{title}</h2>
        {help && <Help>{help}</Help>}
      </div>
      {action}
    </div>
  );
}
