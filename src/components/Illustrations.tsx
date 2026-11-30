// Ilustraciones animadas (SVG puro, sin dependencias). Usan las animaciones de index.css.
import type { CSSProperties } from 'react';

const anim = (name: string, dur: string, delay = '0s', extra = ''): CSSProperties => ({ animation: `${name} ${dur} ${extra || 'ease-in-out'} ${delay} infinite`, transformBox: 'fill-box', transformOrigin: 'center' });

export function ClientsArt() {
  return (
    <svg viewBox="0 0 220 120" fill="none" aria-hidden>
      <rect x="20" y="40" width="80" height="62" rx="8" fill="#fff" stroke="#c7d2fe" strokeWidth="2" />
      <path d="M20 48c0-4.4 3.6-8 8-8h64c4.4 0 8 3.6 8 8v6H20z" fill="#7c3aed" />
      <path d="M20 54h80" stroke="#6d28d9" strokeWidth="2" />
      {[0, 1, 2, 3].map((i) => (
        <path key={i} d={`M${20 + i * 20} 54q10 10 20 0`} fill="#a78bfa" />
      ))}
      <rect x="32" y="70" width="22" height="32" rx="3" fill="#ede9fe" />
      <rect x="62" y="70" width="26" height="16" rx="3" fill="#ede9fe" />
      <rect x="120" y="30" width="80" height="72" rx="8" fill="#fff" stroke="#bfdbfe" strokeWidth="2" style={anim('float', '4s', '.6s')} />
      <rect x="130" y="42" width="60" height="8" rx="4" fill="#2563eb" style={anim('float', '4s', '.6s')} />
      <g style={anim('float', '4s', '.6s')}>
        <rect x="130" y="58" width="26" height="20" rx="4" fill="#dbeafe" />
        <rect x="164" y="58" width="26" height="20" rx="4" fill="#dbeafe" />
        <rect x="130" y="84" width="60" height="8" rx="4" fill="#e2e8f0" />
      </g>
      <g style={anim('float', '3s')}>
        <rect x="66" y="16" width="44" height="18" rx="9" fill="#16a34a" />
        <circle cx="76" cy="25" r="3" fill="#bbf7d0" style={anim('fade-in', '1.2s', '0s', 'ease-in-out alternate')} />
        <rect x="83" y="22" width="20" height="6" rx="3" fill="#bbf7d0" />
      </g>
    </svg>
  );
}

export function PaymentsArt() {
  return (
    <svg viewBox="0 0 220 120" fill="none" aria-hidden>
      <rect x="34" y="34" width="110" height="68" rx="12" fill="url(#pg)" style={anim('float', '4s')} />
      <defs>
        <linearGradient id="pg" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#2563eb" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <g style={anim('float', '4s')}>
        <rect x="48" y="50" width="22" height="16" rx="3" fill="#fde68a" />
        <rect x="48" y="78" width="60" height="6" rx="3" fill="#c7d2fe" />
        <rect x="48" y="88" width="34" height="5" rx="2.5" fill="#a5b4fc" />
      </g>
      {[0, 1, 2].map((i) => (
        <g key={i} style={anim('float', '2.6s', `${i * 0.35}s`)}>
          <circle cx={160 + i * 14} cy={86 - i * 22} r="13" fill="#fbbf24" stroke="#f59e0b" strokeWidth="2" />
          <text x={160 + i * 14} y={91 - i * 22} textAnchor="middle" fontSize="13" fontWeight="800" fill="#b45309">
            $
          </text>
        </g>
      ))}
      <circle cx="132" cy="36" r="13" fill="#16a34a" />
      <path d="m126 36 4 4 8-8" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="20" strokeDashoffset="20" style={{ animation: 'draw .8s ease .4s forwards' }} />
    </svg>
  );
}

export function TemplatesArt() {
  return (
    <svg viewBox="0 0 220 120" fill="none" aria-hidden>
      {[
        ['#f59e0b', 0],
        ['#16a34a', 1],
        ['#2563eb', 2],
      ].map(([c, i]) => (
        <g key={i as number} style={anim('float', '4.5s', `${(i as number) * 0.4}s`)}>
          <rect x={40 + (i as number) * 34} y={18 + (i as number) * 10} width="78" height="86" rx="10" fill="#fff" stroke="#e2e8f0" strokeWidth="2" />
          <rect x={40 + (i as number) * 34} y={18 + (i as number) * 10} width="78" height="22" rx="10" fill={c as string} />
          <rect x={50 + (i as number) * 34} y={48 + (i as number) * 10} width="26" height="20" rx="4" fill="#f1f5f9" />
          <rect x={82 + (i as number) * 34} y={48 + (i as number) * 10} width="26" height="20" rx="4" fill="#f1f5f9" />
          <rect x={50 + (i as number) * 34} y={76 + (i as number) * 10} width="58" height="6" rx="3" fill="#e2e8f0" />
        </g>
      ))}
    </svg>
  );
}

export function NewClientArt() {
  return (
    <svg viewBox="0 0 220 120" fill="none" aria-hidden>
      <rect x="78" y="8" width="64" height="108" rx="12" fill="#0f172a" />
      <rect x="83" y="14" width="54" height="96" rx="8" fill="#fff" />
      <rect x="83" y="14" width="54" height="26" rx="8" fill="#f59e0b" />
      <circle cx="96" cy="40" r="8" fill="#fff" stroke="#f59e0b" strokeWidth="2" />
      <rect x="89" y="54" width="20" height="18" rx="3" fill="#fef3c7" />
      <rect x="111" y="54" width="20" height="18" rx="3" fill="#fef3c7" />
      <rect x="89" y="78" width="42" height="5" rx="2.5" fill="#e2e8f0" />
      <rect x="89" y="94" width="42" height="9" rx="4.5" fill="#22c55e" />
      <g style={anim('breathe', '2.4s')}>
        <circle cx="160" cy="34" r="16" fill="#2563eb" />
        <path d="M160 26v16M152 34h16" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
      </g>
      {[
        [46, 30],
        [176, 84],
        [52, 92],
      ].map(([x, y], i) => (
        <path key={i} d={`M${x} ${y - 6}v12M${x - 6} ${y}h12`} stroke="#a78bfa" strokeWidth="2.5" strokeLinecap="round" style={anim('pop-in', '1.8s', `${i * 0.4}s`, 'ease alternate')} />
      ))}
    </svg>
  );
}

export function BoardArt() {
  const cols = ['#2563eb', '#f59e0b', '#7c3aed', '#16a34a'];
  return (
    <svg viewBox="0 0 240 130" fill="none" aria-hidden>
      {cols.map((c, i) => (
        <g key={c}>
          <rect x={10 + i * 57} y="10" width="50" height="110" rx="8" fill="#eef0f6" />
          <circle cx={20 + i * 57} cy="21" r="3.5" fill={c} />
          <rect x={27 + i * 57} y="18" width="24" height="6" rx="3" fill="#cbd5e1" />
        </g>
      ))}
      {[0, 1, 2].map((i) => (
        <g key={i} style={anim('float', '3s', `${i * 0.3}s`)}>
          <rect x={15 + i * 57} y={34} width="40" height="28" rx="5" fill="#fff" stroke="#e2e8f0" />
          <rect x={15 + i * 57} y={40} width="3" height="16" rx="1.5" fill={cols[i]} />
          <rect x={22 + i * 57} y={40} width="22" height="4" rx="2" fill="#94a3b8" />
          <rect x={22 + i * 57} y={48} width="28" height="4" rx="2" fill="#e2e8f0" />
        </g>
      ))}
      <g style={{ animation: 'board-move 4s var(--ease) infinite' }}>
        <rect x="15" y="70" width="40" height="28" rx="5" fill="#fff" stroke="#93c5fd" strokeWidth="1.5" />
        <rect x="15" y="76" width="3" height="16" rx="1.5" fill="#2563eb" />
        <rect x="22" y="76" width="22" height="4" rx="2" fill="#94a3b8" />
        <rect x="22" y="84" width="28" height="4" rx="2" fill="#e2e8f0" />
      </g>
      <style>{`@keyframes board-move{0%,15%{transform:translateX(0)}45%,60%{transform:translateX(57px)}90%,100%{transform:translateX(114px);opacity:.0}}`}</style>
    </svg>
  );
}

export function SuccessCheck({ size = 84 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 84 84" aria-hidden>
      <circle cx="42" cy="42" r="38" fill="#ecfdf3" style={{ animation: 'bounce-in .5s var(--spring) both' }} />
      <circle cx="42" cy="42" r="30" fill="#22c55e" style={{ animation: 'bounce-in .5s var(--spring) .1s both' }} />
      <path d="m29 43 9 9 18-19" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="44" strokeDashoffset="44" style={{ animation: 'draw .45s ease .45s forwards' }} />
    </svg>
  );
}

export function ScooterArt() {
  return (
    <svg viewBox="0 0 220 90" fill="none" aria-hidden style={{ width: '100%', maxWidth: 260 }}>
      <path d="M0 78h220" stroke="#e2e8f0" strokeWidth="2" strokeDasharray="8 8" style={{ animation: 'road 0.6s linear infinite' }} />
      <g style={{ animation: 'float 1s ease-in-out infinite' }}>
        <rect x="88" y="22" width="34" height="26" rx="5" fill="var(--brand, #2563eb)" />
        <path d="M80 62h56l10-14h-18" stroke="#0f172a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M128 48l-4-18h-8" stroke="#0f172a" strokeWidth="4" strokeLinecap="round" />
        <circle cx="108" cy="16" r="8" fill="#0f172a" />
        <path d="M104 26l-6 22h18" stroke="#334155" strokeWidth="5" strokeLinecap="round" />
      </g>
      {[82, 146].map((x) => (
        <g key={x} style={{ animation: 'spin .5s linear infinite', transformBox: 'fill-box', transformOrigin: 'center' }}>
          <circle cx={x} cy="66" r="11" fill="#fff" stroke="#0f172a" strokeWidth="5" />
          <path d={`M${x - 6} 66h12`} stroke="#94a3b8" strokeWidth="2" />
        </g>
      ))}
      <style>{`@keyframes road{to{stroke-dashoffset:-16}}`}</style>
    </svg>
  );
}
