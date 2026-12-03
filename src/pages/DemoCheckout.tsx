import { Banknote, CreditCard, Info, Wallet } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { completeDemoCheckout, getDemoIntent } from '../api/local';
import { Button } from '../components/ui';
import { money } from '../lib/domain';

/** Solo modo demo: simula la pantalla de pago para probar el circuito completo sin credenciales. */
export default function DemoCheckout() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const id = params.get('i') ?? '';
  const info = getDemoIntent(id);
  const [busy, setBusy] = useState<'ok' | 'bad' | null>(null);
  if (!info) return <div className="center-page">Pago no encontrado.</div>;
  const { intent, business, planName, brand } = info;
  const finish = (approve: boolean) => {
    setBusy(approve ? 'ok' : 'bad');
    setTimeout(() => {
      completeDemoCheckout(id, approve);
      nav(`/panel/plan?pago=${approve ? 'ok' : 'error'}`, { replace: true });
    }, 900);
  };
  return (
    <div className="center-page" style={{ background: '#eef1f6' }}>
      <div className="card stack anim-pop" style={{ width: 'min(100%, 440px)', padding: '1.5rem' }}>
        <div className="alert warn" style={{ animation: 'none' }}>
          <Info /> Simulación de pago (modo demo). En producción acá se abre Mercado Pago.
        </div>
        <div>
          <div className="muted small">
            {brand} · Plan {planName} · {intent.months === 1 ? '1 mes' : `${intent.months} meses`}
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 800 }}>{money(intent.amount)}</div>
          <div className="muted small">Tienda {business.name}</div>
        </div>
        <div className="stack" style={{ gap: 8 }}>
          {[
            [<CreditCard key="c" />, 'Tarjeta de crédito o débito', 'De cualquier banco, sin cuenta de Mercado Pago'],
            [<Wallet key="w" />, 'Dinero disponible en Mercado Pago', 'Si tenés cuenta'],
            [<Banknote key="b" />, 'Efectivo', 'Rapipago o Pago Fácil (se acredita al pagar)'],
          ].map(([icon, t, d], i) => (
            <div key={i} className="row nowrap card flat" style={{ padding: '0.7rem 0.85rem' }}>
              <span className="icon-tile sm tone-blue">{icon}</span>
              <span>
                <strong className="small">{t}</strong>
                <div className="muted xs">{d}</div>
              </span>
            </div>
          ))}
        </div>
        <Button variant="primary" size="lg" block loading={busy === 'ok'} disabled={!!busy || intent.status !== 'pending'} onClick={() => finish(true)}>
          Simular pago aprobado
        </Button>
        <Button block loading={busy === 'bad'} disabled={!!busy || intent.status !== 'pending'} onClick={() => finish(false)}>
          Simular pago rechazado
        </Button>
        {intent.status !== 'pending' && <div className="muted small">Este pago ya fue procesado.</div>}
      </div>
    </div>
  );
}
