// Edge Function: el superadmin crea el usuario del dueño de un comercio o le
// cambia la contraseña. Usa la service role key, que nunca sale del servidor.
// Deploy: supabase functions deploy admin-users

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// Clave de servicio: la clásica, o la nueva "secret key" si el proyecto ya no tiene las clásicas.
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

    // Quién llama: tiene que ser superadmin.
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
    const { data: caller } = await admin.auth.getUser(token);
    if (!caller.user) return json({ error: 'Sesión inválida.' }, 401);
    const { data: prof } = await admin.from('profiles').select('role').eq('user_id', caller.user.id).single();
    if (prof?.role !== 'superadmin') return json({ error: 'Solo el administrador puede hacer esto.' }, 403);

    const body = await req.json();
    const { action, businessId, email, password } = body as { action: string; businessId: string; email?: string; password: string };
    if (!businessId) return json({ error: 'Falta el comercio.' }, 400);
    if (action !== 'set_email' && (!password || password.length < 8)) return json({ error: 'La contraseña debe tener 8 caracteres o más.' }, 400);

    if (action === 'create_owner') {
      if (!email) return json({ error: 'Falta el email.' }, 400);
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) return json({ error: error.message.includes('already') ? 'Ya existe un usuario con ese email.' : error.message }, 400);
      const { error: pErr } = await admin.from('profiles').insert({ user_id: data.user.id, email, role: 'owner', business_id: businessId });
      if (pErr) {
        await admin.auth.admin.deleteUser(data.user.id);
        return json({ error: pErr.message }, 400);
      }
      await admin.from('businesses').update({ owner_email: email }).eq('id', businessId);
      return json({ ok: true });
    }

    if (action === 'set_email') {
      if (!email) return json({ error: 'Falta el email.' }, 400);
      const { data: owner } = await admin.from('profiles').select('user_id').eq('business_id', businessId).eq('role', 'owner').limit(1).single();
      if (!owner) return json({ error: 'El comercio no tiene usuario.' }, 404);
      const { error } = await admin.auth.admin.updateUserById(owner.user_id, { email, email_confirm: true });
      if (error) return json({ error: error.message.includes('already') ? 'Ya existe un usuario con ese email.' : error.message }, 400);
      await admin.from('profiles').update({ email }).eq('user_id', owner.user_id);
      await admin.from('businesses').update({ owner_email: email }).eq('id', businessId);
      return json({ ok: true });
    }

    if (action === 'set_password') {
      const { data: owner } = await admin.from('profiles').select('user_id').eq('business_id', businessId).eq('role', 'owner').limit(1).single();
      if (!owner) return json({ error: 'El comercio no tiene usuario.' }, 404);
      const { error } = await admin.auth.admin.updateUserById(owner.user_id, { password });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    return json({ error: 'Acción desconocida.' }, 400);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
