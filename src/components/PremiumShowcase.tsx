import { BarChart3, Bell, Bike, Check, ChefHat, ClipboardCheck, LayoutGrid, MessageCircle, PackageCheck, Truck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { WhatsAppIcon } from './WhatsApp';

// Demostración animada de Premium para la página de venta (HTML/CSS, sin capturas).

const FEATURES = [
  {
    key: 'tablero',
    icon: LayoutGrid,
    title: 'Tablero de pedidos en vivo',
    problem: 'Con 15 pedidos en el chat, alguno se pierde o se prepara dos veces.',
    result: 'Cada pedido es una tarjeta: entra con sonido y la movés de “Nuevo” a “Entregado”. Ves de un vistazo qué falta preparar y qué ya salió.',
  },
  {
    key: 'aviso',
    icon: MessageCircle,
    title: 'Avisos al cliente en un toque',
    problem: 'Escribir “ya salió tu pedido” a cada cliente te come el tiempo en la hora pico.',
    result: 'Al mover la tarjeta se abre WhatsApp con el mensaje ya escrito y el link de seguimiento. Solo tocás Enviar.',
  },
  {
    key: 'seguimiento',
    icon: Truck,
    title: 'Tu cliente sigue su pedido',
    problem: '“¿Cuánto falta?”, “¿ya salió?”: los mensajes que interrumpen la cocina.',
    result: 'El cliente tiene una página que se actualiza sola: aceptado, en preparación, en camino. Menos consultas, más confianza.',
  },
  {
    key: 'ventas',
    icon: BarChart3,
    title: 'Ventas del día y lo más pedido',
    problem: 'Al cierre no sabés cuánto vendiste ni quién te debe una transferencia.',
    result: 'Vendido hoy, ticket promedio, productos más pedidos y quién falta pagar, sin planillas.',
  },
];

export function PremiumShowcase() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setI((x) => (x + 1) % FEATURES.length), 7000);
    return () => clearInterval(t);
  }, [paused]);
  const f = FEATURES[i];
  return (
    <div className="showcase" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="sc-tabs" role="tablist">
        {FEATURES.map((x, k) => (
          <button key={x.key} role="tab" aria-selected={k === i} className={`sc-tab ${k === i ? 'on' : ''}`} onClick={() => setI(k)}>
            <x.icon size={18} />
            <span>{x.title}</span>
            {k === i && !paused && <i className="sc-timer" />}
          </button>
        ))}
      </div>
      <div className="sc-body">
        <div className="sc-text" key={f.key}>
          <h3>{f.title}</h3>
          <div className="sc-problem">
            <X size={16} /> <span>{f.problem}</span>
          </div>
          <div className="sc-result">
            <Check size={16} /> <span>{f.result}</span>
          </div>
        </div>
        <div className="sc-stage" key={`s-${f.key}`}>
          {f.key === 'tablero' && <BoardDemo />}
          {f.key === 'aviso' && <NotifyDemo />}
          {f.key === 'seguimiento' && <TrackDemo />}
          {f.key === 'ventas' && <SalesDemo />}
        </div>
      </div>
    </div>
  );
}

function BoardDemo() {
  const cols = [
    ['Nuevo', '#2563eb'],
    ['En preparación', '#f59e0b'],
    ['En camino', '#0d9488'],
    ['Entregado', '#16a34a'],
  ];
  return (
    <div className="bd">
      <div className="bd-toast">
        <Bell size={14} /> Nuevo pedido #48 · Lucía
      </div>
      <div className="bd-cols">
        {cols.map(([n, c]) => (
          <div key={n} className="bd-col">
            <div className="bd-head">
              <i style={{ background: c }} /> {n}
            </div>
          </div>
        ))}
      </div>
      <div className="bd-card c1" style={{ '--c': '#2563eb' } as React.CSSProperties}>
        <b>#48</b> Lucía · 2× Muzza
      </div>
      <div className="bd-card c2" style={{ '--c': '#f59e0b' } as React.CSSProperties}>
        <b>#47</b> Martín · Burger
      </div>
      <div className="bd-card c3" style={{ '--c': '#0d9488' } as React.CSSProperties}>
        <b>#46</b> Sofía · Napo
      </div>
    </div>
  );
}

function NotifyDemo() {
  return (
    <div className="nd">
      <div className="nd-card">
        <div className="nd-row">
          <b>#47</b> Martín · $ 12.500
        </div>
        <div className="nd-btn">
          <Bike size={14} /> En camino →
        </div>
      </div>
      <div className="nd-phone">
        <div className="nd-top">
          <WhatsAppIcon size={14} color="#fff" /> Martín
        </div>
        <div className="nd-msg">
          ¡Martín, tu pedido #47 ya salió! 🛵 Seguilo acá: geskko.com.ar/…
          <span>21:32 ✓✓</span>
        </div>
      </div>
    </div>
  );
}

function TrackDemo() {
  const steps = [ClipboardCheck, Check, ChefHat, Bike, PackageCheck];
  return (
    <div className="td">
      <div className="td-phone">
        <div className="td-head">Pedido #47 · La Pizzería</div>
        <div className="td-title">Seguí tu pedido en vivo</div>
        <div className="td-steps">
          <div className="td-rail">
            <i />
          </div>
          {steps.map((I, k) => (
            <div key={k} className="td-step" style={{ '--k': k } as React.CSSProperties}>
              <I size={14} />
            </div>
          ))}
        </div>
        <div className="td-labels">
          <span>Recibido</span>
          <span>Aceptado</span>
          <span>Cocina</span>
          <span>En camino</span>
          <span>Entregado</span>
        </div>
      </div>
    </div>
  );
}

function SalesDemo() {
  const bars = [40, 65, 35, 80, 55, 95, 70];
  return (
    <div className="sd">
      <div className="sd-kpis">
        <div>
          <span>Vendido hoy</span>
          <b>$ 184.500</b>
        </div>
        <div>
          <span>Pedidos</span>
          <b>23</b>
        </div>
        <div>
          <span>Sin cobrar</span>
          <b style={{ color: '#b45309' }}>$ 21.000</b>
        </div>
      </div>
      <div className="sd-bars">
        {bars.map((h, k) => (
          <i key={k} style={{ height: `${h}%`, animationDelay: `${k * 90}ms` }} />
        ))}
      </div>
      <div className="sd-top">
        <span>1. Muzzarella · 31</span>
        <span>2. Clásica doble · 18</span>
        <span>3. Gaseosa 1,5 L · 15</span>
      </div>
    </div>
  );
}

/** Un viernes a la noche, con Básico y con Premium. */
export function FridayCompare() {
  const rows: [string, string, string][] = [
    ['21:00 · Entran 6 pedidos juntos', 'Llegan al chat de WhatsApp, mezclados con otras conversaciones.', 'Suenan y aparecen como tarjetas en “Nuevo”, en orden.'],
    ['21:10 · ¿Qué falta preparar?', 'Releés el chat para acordarte.', 'Lo ves en la columna “En preparación”.'],
    ['21:25 · Sale el delivery', 'Escribís el aviso a mano a cada cliente.', 'Movés la tarjeta y el aviso ya está escrito.'],
    ['21:30 · “¿Cuánto falta?”', 'Contestás mensaje por mensaje.', 'El cliente lo ve solo en su página de seguimiento.'],
    ['00:30 · Cierre de caja', 'Sumás en papel y no sabés quién te debe.', 'Ves lo vendido, los más pedidos y quién falta pagar.'],
  ];
  return (
    <div className="friday">
      <div className="fr-head">
        <span />
        <span>Con Básico</span>
        <span>
          Con Premium <span className="badge premium">Recomendado</span>
        </span>
      </div>
      {rows.map(([t, a, b]) => (
        <div key={t} className="fr-row">
          <strong>{t}</strong>
          <span className="fr-basic">{a}</span>
          <span className="fr-premium">
            <Check size={15} /> {b}
          </span>
        </div>
      ))}
    </div>
  );
}
