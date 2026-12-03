// Las dos "fotos" del inicio: la tienda en el celular del cliente y el pedido que le llega al comercio por WhatsApp.
// Están hechas en HTML (no son imágenes) para que se vean nítidas en cualquier pantalla. Todo se mide en "em":
// cambiando el font-size de .lm-phone se agrandan o achican enteras.
import { money } from '../lib/domain';
import { WhatsAppIcon } from './WhatsApp';

const STORE = 'Fuego Pizzería';

const ITEMS = [
  { img: '/landing/food/muzzarella.svg', name: 'Muzzarella', desc: 'Salsa de tomate, muzzarella y aceitunas', price: 9800, qty: 2, promo: '2x1' },
  { img: '/landing/food/napolitana.svg', name: 'Napolitana', desc: 'Tomate en rodajas, ajo y albahaca fresca', price: 11500, qty: 1 },
  { img: '/landing/food/empanadas.svg', name: 'Empanadas x6', desc: 'Carne cortada a cuchillo, al horno', price: 7200, qty: 1 },
  { img: '/landing/food/cerveza.svg', name: 'Cerveza 1 L', desc: 'Rubia bien fría', price: 4500, qty: 0 },
];
const SUBTOTAL = ITEMS.reduce((s, i) => s + i.price * i.qty, 0); // 38.300
const PROMO = 9800;
const ENVIO = 1500;
const UNITS = ITEMS.reduce((s, i) => s + i.qty, 0);

function StatusBar({ dark }: { dark?: boolean }) {
  return (
    <div className={`lm-status${dark ? ' dark' : ''}`}>
      <span>21:04</span>
      <span className="lm-notch" />
      <span className="lm-icons">
        <i />
        <i />
        <i />
        <b />
      </span>
    </div>
  );
}

export function StoreMock() {
  return (
    <div className="lm-phone" aria-label="Así ve tu tienda el cliente, desde su celular">
      <div className="lm-screen">
        <div className="lm-cover">
          <StatusBar />
        </div>
        <div className="lm-head">
          <div className="lm-logo">F</div>
          <div className="lm-title">
            <strong>{STORE}</strong>
            <span className="lm-open">
              <i /> Abierto ahora
            </span>
          </div>
          <span className="lm-ig" aria-hidden>
            <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="#fff" strokeWidth="2.2">
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.5" cy="6.5" r="0.6" fill="#fff" />
            </svg>
          </span>
        </div>
        <div className="lm-promo">
          <b>2x1</b> en Muzzarella todos los martes
        </div>
        <div className="lm-tabs">
          <span className="on">Pizzas</span>
          <span>Empanadas</span>
          <span>Bebidas</span>
        </div>
        <div className="lm-list">
          {ITEMS.map((it) => (
            <div key={it.name} className="lm-item">
              <div className="lm-img">
                <img src={it.img} alt="" />
                {it.promo && <span className="lm-tag">{it.promo}</span>}
              </div>
              <div className="lm-info">
                <strong>{it.name}</strong>
                <span>{it.desc}</span>
                <b>{money(it.price)}</b>
              </div>
              {it.qty ? <span className="lm-qty">{it.qty}</span> : <span className="lm-add">+</span>}
            </div>
          ))}
        </div>
        <div className="lm-cart">
          <div className="lm-cart-row">
            <span>{UNITS} productos · 2x1 aplicado</span>
            <span>
              <s>{money(SUBTOTAL)}</s> <b>{money(SUBTOTAL - PROMO)}</b>
            </span>
          </div>
          <div className="lm-send">
            <WhatsAppIcon size={14} color="#fff" /> Enviar pedido por WhatsApp
          </div>
        </div>
      </div>
    </div>
  );
}

export function WhatsAppMock() {
  const total = SUBTOTAL - PROMO + ENVIO;
  return (
    <div className="lm-phone" aria-label="Así te llega el pedido a tu WhatsApp">
      <div className="lm-screen lm-wa">
        <StatusBar dark />
        <div className="lm-wa-top">
          <span className="lm-back">‹</span>
          <div className="lm-wa-av">L</div>
          <div>
            <strong>Lucía · Cliente</strong>
            <span>en línea</span>
          </div>
        </div>
        <div className="lm-wa-body">
          <div className="lm-bubble in">
            <b>Pedido #128</b> — {STORE}
            {'\n\n'}• 2 x Muzzarella — {money(19600)}
            {'\n'}• 1 x Napolitana — {money(11500)}
            {'\n'}• 1 x Empanadas x6 — {money(7200)}
            {'\n\n'}Subtotal: {money(SUBTOTAL)}
            {'\n'}Promo 2x1 en Muzzarella: -{money(PROMO)}
            {'\n'}Envío (Centro): {money(ENVIO)}
            {'\n'}
            <b>Total: {money(total)}</b>
            {'\n\n'}Nombre: Lucía
            {'\n'}Entrega: Av. Rivadavia 4520, 3° B
            {'\n'}Pago: Efectivo
            <span className="lm-time">21:04</span>
          </div>
          <div className="lm-bubble out">
            ¡Gracias Lucía! Ya lo estamos preparando 🍕 Llega en 35 min.
            <span className="lm-time">
              21:05 <span className="lm-ticks">✓✓</span>
            </span>
          </div>
        </div>
        <div className="lm-wa-input">
          <span>Mensaje</span>
          <i>
            <svg viewBox="0 0 24 24" width="1em" height="1em" fill="#fff">
              <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-2.1A7 7 0 0 0 19 12h-2Z" />
            </svg>
          </i>
        </div>
      </div>
    </div>
  );
}
