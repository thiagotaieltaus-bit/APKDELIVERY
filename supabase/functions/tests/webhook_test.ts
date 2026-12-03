// Prueba de mp-webhook con fetch simulado (Mercado Pago y Supabase).
// Uso: deno run --allow-env --allow-read --allow-net supabase/functions/tests/webhook_test.ts
let handler: (r: Request) => Promise<Response>;
// @ts-expect-error: capturamos el handler en vez de abrir un puerto
Deno.serve = (h: (r: Request) => Promise<Response>) => { handler = h; return {} as Deno.HttpServer; };
Deno.env.set('SUPABASE_URL', 'https://proj.supabase.co');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'service');
Deno.env.set('MP_ACCESS_TOKEN', 'TEST-123');
Deno.env.set('MP_WEBHOOK_SECRET', 'secreto');
const calls: { url: string; body?: string }[] = [];
const payStatus = 'approved';
let mpFail = false;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const body = init?.body ? String(init.body) : input instanceof Request ? await input.clone().text() : undefined;
  calls.push({ url, body });
  if (url.startsWith('https://api.mercadopago.com/v1/payments/')) {
    if (mpFail) return new Response('{}', { status: 500 });
    return Response.json({ id: 999, status: payStatus, transaction_amount: 29000, currency_id: 'ARS', external_reference: '11111111-2222-3333-4444-555555555555' });
  }
  if (url.includes('/rest/v1/rpc/mp_apply_payment')) return Response.json('applied');
  return new Response('no esperado ' + url, { status: 404 });
}) as typeof fetch;
await import('../mp-webhook/index.ts');

async function sign(id: string, reqId: string, ts: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('secreto'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`id:${id};request-id:${reqId};ts:${ts};`));
  return [...new Uint8Array(mac)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
const post = (q: string, body: unknown, headers: Record<string, string> = {}) =>
  handler(new Request(`https://proj.supabase.co/functions/v1/mp-webhook${q}`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...headers } }));
const check = (cond: boolean, msg: string) => { if (!cond) throw new Error('FALLÓ: ' + msg); console.log('✓', msg); };

let r = await post('?data.id=999&type=payment', { type: 'payment', data: { id: '999' } }, { 'x-request-id': 'req-1', 'x-signature': `ts=1700,v1=${await sign('999', 'req-1', '1700')}` });
check(r.status === 200 && (await r.text()) === 'applied', 'aviso firmado y aprobado → se acredita');
const rpc = calls.find((c) => c.url.includes('mp_apply_payment'));
check(!!rpc && JSON.parse(rpc.body!).p_intent === '11111111-2222-3333-4444-555555555555' && JSON.parse(rpc.body!).p_amount === 29000, 'acredita con el monto y la referencia que informa Mercado Pago');
calls.length = 0;
r = await post('?data.id=999&type=payment', { type: 'payment', data: { id: '999' } }, { 'x-request-id': 'req-1', 'x-signature': 'ts=1700,v1=falsa' });
check(r.status === 401 && calls.length === 0, 'firma inválida → se rechaza sin consultar ni acreditar');
r = await post('', { type: 'payment', data: { id: '999' } });
check(r.status === 200, 'aviso sin firma → se valida consultando a Mercado Pago');
calls.length = 0;
r = await post('', { type: 'merchant_order', data: { id: '5' } });
check(r.status === 200 && calls.length === 0, 'avisos que no son de pagos se ignoran');
mpFail = true;
r = await post('', { type: 'payment', data: { id: '999' } });
check(r.status === 502, 'si Mercado Pago no responde → error para que reintente');
mpFail = false;
console.log('PRUEBAS DEL WEBHOOK PASARON');
