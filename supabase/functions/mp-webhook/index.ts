// Edge Function: recibe los avisos de Mercado Pago y acredita la cuota.
// No confía en el aviso: consulta el pago a la API de Mercado Pago y verifica
// estado, moneda y monto contra lo guardado al iniciar el pago. Un aviso
// repetido no acredita dos veces.
// Importante: publicarla con "Verify JWT" desactivado (Mercado Pago no envía sesión).
// Secretos: MP_ACCESS_TOKEN. Opcional: MP_WEBHOOK_SECRET (firma de los avisos).
// Deploy: supabase functions deploy mp-webhook --no-verify-jwt

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    return keys.default ?? Object.values(keys)[0] ?? '';
  } catch {
    return '';
  }
}

const text = (body: string, status = 200) => new Response(body, { status, headers: { 'Content-Type': 'text/plain' } });

async function validSignature(req: Request, dataId: string, secret: string): Promise<boolean> {
  // Formato de Mercado Pago: x-signature: "ts=...,v1=..." ; manifiesto "id:<data.id>;request-id:<x-request-id>;ts:<ts>;"
  const sig = req.headers.get('x-signature') ?? '';
  const parts = Object.fromEntries(sig.split(',').map((p) => p.trim().split('=') as [string, string]));
  if (!parts.ts || !parts.v1) return false;
  const reqId = req.headers.get('x-request-id') ?? '';
  const manifest = `id:${dataId.toLowerCase()};request-id:${reqId};ts:${parts.ts};`;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(manifest));
  const hex = [...new Uint8Array(mac)].map((x) => x.toString(16).padStart(2, '0')).join('');
  return hex === parts.v1;
}

Deno.serve(async (req) => {
  try {
    const u = new URL(req.url);
    let type = u.searchParams.get('type') ?? u.searchParams.get('topic') ?? '';
    let id = u.searchParams.get('data.id') ?? u.searchParams.get('id') ?? '';
    if (req.method === 'POST') {
      try {
        const body = await req.json();
        type = body?.type ?? body?.topic ?? type;
        id = String(body?.data?.id ?? id);
      } catch {
        /* aviso sin cuerpo */
      }
    }
    if (type !== 'payment' || !id) return text('ignorado');

    const secret = Deno.env.get('MP_WEBHOOK_SECRET');
    // Si llega firma y no coincide, se descarta. Sin firma igual es seguro: el pago se consulta a Mercado Pago.
    if (secret && req.headers.get('x-signature') && !(await validSignature(req, u.searchParams.get('data.id') ?? id, secret))) return text('firma inválida', 401);

    const token = Deno.env.get('MP_ACCESS_TOKEN');
    if (!token) return text('falta MP_ACCESS_TOKEN', 500);
    const res = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return text(`no se pudo consultar el pago (${res.status})`, 502); // MP reintenta
    const pay = await res.json();

    const intent = String(pay.external_reference ?? '');
    if (!/^[0-9a-f-]{36}$/i.test(intent)) return text('sin referencia de Geskko');

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey());
    const { data, error } = await admin.rpc('mp_apply_payment', {
      p_intent: intent,
      p_payment_id: String(pay.id),
      p_amount: pay.transaction_amount,
      p_currency: pay.currency_id,
      p_status: pay.status,
    });
    if (error) return text(error.message, 500);
    return text(String(data));
  } catch (e) {
    return text(String(e), 500);
  }
});
