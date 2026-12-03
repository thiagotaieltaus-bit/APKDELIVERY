// Edge Function: crea el link de pago de Mercado Pago (Checkout Pro) para la cuota de un comercio.
// Acepta tarjetas de cualquier banco, dinero en cuenta de MP y efectivo (Rapipago / Pago Fácil).
// Secretos necesarios en Supabase: MP_ACCESS_TOKEN. Opcional: SITE_URL (ej. https://geskko.com.ar).
// Deploy: supabase functions deploy mp-checkout

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const admin = createClient(url, serviceKey());

    const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
    const { data: caller } = await admin.auth.getUser(jwt);
    if (!caller.user) return json({ error: 'Sesión inválida. Volvé a ingresar.' }, 401);

    const { businessId, months, returnUrl } = (await req.json()) as { businessId: string; months: number; returnUrl?: string };
    const m = Math.floor(Number(months));
    if (!businessId || !(m >= 1 && m <= 12)) return json({ error: 'Datos inválidos.' }, 400);

    const { data: prof } = await admin.from('profiles').select('role, business_id').eq('user_id', caller.user.id).maybeSingle();
    if (!prof || (prof.role !== 'superadmin' && prof.business_id !== businessId)) return json({ error: 'No tenés acceso a este comercio.' }, 403);

    const { data: ps } = await admin.from('platform_settings').select('brand_name, period_days, mp_enabled, prepay_discounts').eq('id', 1).single();
    if (!ps?.mp_enabled) return json({ error: 'El pago con Mercado Pago todavía no está activado. Podés pagar por transferencia.' }, 400);
    const token = Deno.env.get('MP_ACCESS_TOKEN');
    if (!token) return json({ error: 'Falta configurar la credencial de Mercado Pago (MP_ACCESS_TOKEN).' }, 500);

    const { data: b } = await admin.from('businesses').select('id, name, plan').eq('id', businessId).single();
    if (!b) return json({ error: 'Comercio no encontrado.' }, 404);
    const { data: plan } = await admin.from('plans').select('name, price_monthly').eq('code', b.plan).single();
    if (!plan) return json({ error: 'Plan no encontrado.' }, 404);

    // Descuento por pagar varios meses juntos (igual que prepayPrice en src/lib/domain.ts).
    const pct = Math.max(0, Math.min(50, Number((ps.prepay_discounts as Record<string, number> | null)?.[String(m)] ?? 0) || 0));
    const amount = Math.floor((plan.price_monthly * m * (100 - pct)) / 100);
    const { data: intent, error: iErr } = await admin
      .from('payment_intents')
      .insert({ business_id: b.id, plan: b.plan, months: m, amount, days: ps.period_days * m, created_by: caller.user.id })
      .select('*')
      .single();
    if (iErr || !intent) return json({ error: iErr?.message ?? 'No se pudo iniciar el pago.' }, 500);

    let origin = '';
    try {
      const u = new URL(returnUrl ?? '');
      if (u.protocol === 'https:' || u.hostname === 'localhost') origin = u.origin;
    } catch {
      /* sin URL de regreso */
    }
    const site = Deno.env.get('SITE_URL') || origin;
    const label = m === 1 ? '1 mes' : `${m} meses`;

    const res = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'X-Idempotency-Key': intent.id },
      body: JSON.stringify({
        items: [{ id: `plan-${b.plan}`, title: `${ps.brand_name} · Plan ${plan.name} · ${label}`, description: `Tienda ${b.name}`, quantity: 1, unit_price: amount, currency_id: 'ARS' }],
        external_reference: intent.id,
        metadata: { business_id: b.id, intent_id: intent.id },
        notification_url: `${url}/functions/v1/mp-webhook`,
        statement_descriptor: (ps.brand_name || 'GESKKO').slice(0, 13).toUpperCase(),
        expires: true,
        expiration_date_to: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
        ...(site
          ? {
              back_urls: { success: `${site}/panel/plan?pago=ok`, pending: `${site}/panel/plan?pago=pendiente`, failure: `${site}/panel/plan?pago=error` },
              auto_return: 'approved',
            }
          : {}),
      }),
    });
    const pref = await res.json();
    if (!res.ok) {
      await admin.from('payment_intents').update({ status: 'expired', updated_at: new Date().toISOString() }).eq('id', intent.id);
      return json({ error: `Mercado Pago no pudo crear el pago: ${pref?.message ?? res.status}` }, 502);
    }
    await admin.from('payment_intents').update({ mp_preference_id: pref.id }).eq('id', intent.id);
    const sandbox = token.startsWith('TEST-');
    return json({ url: sandbox ? (pref.sandbox_init_point ?? pref.init_point) : pref.init_point, intentId: intent.id });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
