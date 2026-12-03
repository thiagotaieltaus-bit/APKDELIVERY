// Comprueba que applyPromotions (navegador) da lo mismo que public.apply_promotions (SQL, supabase/tests/run.sql).
// Uso: node --experimental-strip-types scripts/test-promos.ts
import { applyPromotions } from '../src/lib/domain.ts';
import type { OrderItem, Promotion } from '../src/lib/types.ts';

const it = (productId: string, quantity: number, unitPrice: number): OrderItem => ({ productId, name: productId, quantity, unitPrice, choices: [], lineTotal: unitPrice * quantity, note: '' });
const items = [it('p1', 3, 1000), it('p1', 1, 1200), it('p2', 2, 5000)];
const base = { productIds: [], categoryIds: [], days: [], until: '', minSubtotal: 0, payment: '' as const, buy: 2, pay: 1, percent: 0, active: true };
const promos: Promotion[] = [
  { ...base, id: 'a', name: '2x1', kind: 'nxm', productIds: ['p1'] },
  { ...base, id: 'b', name: '15 off', kind: 'percent', percent: 15 },
  { ...base, id: 'c', name: 'efectivo', kind: 'order', percent: 10, minSubtotal: 5000, payment: 'cash' },
  { ...base, id: 'd', name: 'vieja', kind: 'order', percent: 50, until: '2020-01-01' },
  { ...base, id: 'e', name: 'apagada', kind: 'percent', percent: 90, active: false },
];
const prods = [{ id: 'p1', categoryId: null }, { id: 'p2', categoryId: null }];
const eq = (a: unknown, b: unknown, msg: string) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`FALLÓ ${msg}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
  console.log('✓', msg);
};
let r = applyPromotions(items, prods, promos, 'cash');
eq(r.discount, 4570, 'descuento total como en SQL');
eq(r.promotions.map((p) => [p.id, p.amount]), [['a', 2000], ['b', 1500], ['c', 1070]], 'promos aplicadas como en SQL');
eq(applyPromotions(items, prods, promos, 'transfer').discount, 3500, 'efectivo no aplica con transferencia');
r = applyPromotions(items, prods, [{ ...base, id: 's', name: '2da', kind: 'second', percent: 50 }], 'cash');
eq(r.discount, 3500, '2da al 50 %');
console.log('PROMOCIONES OK');
