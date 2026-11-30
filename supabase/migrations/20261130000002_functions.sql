-- Funciones de servidor: tienda pública, pedidos con precio recalculado,
-- seguimiento y operaciones del administrador.

create or replace function public.err(p_msg text) returns void
language plpgsql immutable as $$ begin raise exception using message = p_msg, errcode = 'P0001'; end $$;

-- ---------------------------------------------------------------------------
-- Público
-- ---------------------------------------------------------------------------

create or replace function public.get_public_store(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  b public.businesses;
  v_state text;
  v_visible boolean;
begin
  select * into b from public.businesses where slug = p_slug;
  if not found then return null; end if;
  v_state := public.access_state(b);
  v_visible := public.store_visible(v_state);
  return jsonb_build_object(
    'business', to_jsonb(b) - 'owner_email' - 'admin_notes' - 'order_counter',
    'state', v_state,
    'premium', v_visible and b.plan = 'premium',
    'categories', case when v_visible then coalesce((
      select jsonb_agg(to_jsonb(c) order by c.position) from public.categories c where c.business_id = b.id and c.active), '[]') else '[]' end,
    'products', case when v_visible then coalesce((
      select jsonb_agg(to_jsonb(p) order by p.position) from public.products p where p.business_id = b.id and p.active), '[]') else '[]' end
  );
end $$;

-- Mismo cálculo que priceOrder() + validateCustomer() en src/lib/domain.ts
create or replace function public.create_order(p_slug text, p_input jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b public.businesses;
  o public.orders;
  p public.products;
  it jsonb;
  g jsonb;
  c jsonb;
  z jsonb;
  v_choice_ids jsonb;
  v_chosen jsonb;
  v_items jsonb := '[]';
  v_picked int;
  v_unit int;
  v_qty int;
  v_sub int := 0;
  v_fee int := 0;
  v_zone text := '';
  v_num int;
  v_fulfillment text := coalesce(p_input ->> 'fulfillment', '');
  v_pm text := coalesce(p_input ->> 'paymentMethod', '');
  v_name text := btrim(coalesce(p_input ->> 'customerName', ''));
  v_phone text := btrim(coalesce(p_input ->> 'phone', ''));
  v_digits text;
  v_addr text := btrim(coalesce(p_input ->> 'address', ''));
  v_notes text := btrim(coalesce(p_input ->> 'notes', ''));
  v_slot text := coalesce(p_input ->> 'timeSlot', '');
  v_min int;
begin
  -- Bloquea la fila del comercio: numeración de pedidos sin saltos ni duplicados.
  select * into b from public.businesses where slug = p_slug for update;
  if not found or not public.store_visible(public.access_state(b)) then perform public.err('La tienda no está disponible.'); end if;
  if not public.is_open_now(b.settings) then perform public.err('La tienda está cerrada en este momento.'); end if;

  v_digits := regexp_replace(v_phone, '\D', '', 'g');
  if length(v_name) < 2 then perform public.err('Escribí tu nombre.'); end if;
  if length(v_digits) < 8 then perform public.err('Escribí un teléfono válido.'); end if;
  if v_fulfillment not in ('delivery', 'pickup') then perform public.err('Elegí envío o retiro.'); end if;
  if v_fulfillment = 'delivery' and length(v_addr) < 4 then perform public.err('Escribí la dirección de entrega.'); end if;
  if v_pm not in ('cash', 'transfer', 'mercadopago', 'card') or coalesce((b.settings -> 'paymentMethods' ->> v_pm)::boolean, false) = false then
    perform public.err('Elegí un medio de pago.');
  end if;
  if b.settings -> 'orderFields' ->> 'timeSlot' = 'required' and v_slot = '' then perform public.err('Elegí una franja horaria.'); end if;
  if b.settings -> 'orderFields' ->> 'notes' = 'required' and v_notes = '' then perform public.err('Completá las notas del pedido.'); end if;

  -- Anti-spam
  if (select count(*) from public.orders where business_id = b.id and regexp_replace(phone, '\D', '', 'g') = v_digits and created_at > now() - interval '2 minutes') >= 3 then
    perform public.err('Hiciste varios pedidos seguidos. Esperá un momento.');
  end if;
  if (select count(*) from public.orders where business_id = b.id and created_at > now() - interval '1 minute') >= 30 then
    perform public.err('Hay muchos pedidos en este momento. Probá de nuevo en un minuto.');
  end if;

  if jsonb_typeof(p_input -> 'items') is distinct from 'array' or jsonb_array_length(p_input -> 'items') = 0 then
    perform public.err('El carrito está vacío.');
  end if;
  if jsonb_array_length(p_input -> 'items') > 100 then perform public.err('Demasiados productos en un pedido.'); end if;

  for it in select * from jsonb_array_elements(p_input -> 'items') loop
    select * into p from public.products where id::text = it ->> 'productId' and business_id = b.id;
    if not found or not p.active then perform public.err('Un producto del carrito ya no está disponible.'); end if;
    if not p.in_stock then perform public.err(format('"%s" está sin stock.', p.name)); end if;
    begin
      v_qty := floor((it ->> 'quantity')::numeric)::int;
    exception when others then v_qty := null;
    end;
    if v_qty is null or v_qty < 1 or v_qty > 99 then perform public.err('Cantidad inválida.'); end if;

    v_choice_ids := coalesce(it -> 'choices', '[]');
    if jsonb_typeof(v_choice_ids) <> 'array' then perform public.err('Opción inválida.'); end if;
    v_chosen := '[]';
    v_unit := p.price;
    for g in select * from jsonb_array_elements(p.options) loop
      v_picked := 0;
      for c in select * from jsonb_array_elements(g -> 'choices') loop
        if v_choice_ids ? (c ->> 'id') then
          v_picked := v_picked + 1;
          v_chosen := v_chosen || jsonb_build_array(jsonb_build_object('group', g ->> 'name', 'name', c ->> 'name', 'price', (c ->> 'price')::int));
          v_unit := v_unit + (c ->> 'price')::int;
        end if;
      end loop;
      if (g ->> 'required')::boolean and v_picked = 0 then
        perform public.err(format('Elegí %s para "%s".', lower(g ->> 'name'), p.name));
      end if;
      if g ->> 'type' = 'single' and v_picked > 1 then
        perform public.err(format('Solo una opción de %s en "%s".', g ->> 'name', p.name));
      end if;
      if g ->> 'type' = 'multi' and coalesce((g ->> 'max')::int, 0) > 0 and v_picked > (g ->> 'max')::int then
        perform public.err(format('Máximo %s en %s.', g ->> 'max', g ->> 'name'));
      end if;
    end loop;
    if exists (
      select 1 from jsonb_array_elements_text(v_choice_ids) x
      where not exists (select 1 from jsonb_array_elements(p.options) g2, jsonb_array_elements(g2 -> 'choices') c2 where c2 ->> 'id' = x)
    ) then perform public.err('Opción inválida.'); end if;
    if v_unit < 0 then perform public.err('Precio inválido.'); end if;

    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'productId', p.id, 'name', p.name, 'quantity', v_qty, 'unitPrice', v_unit,
      'choices', v_chosen, 'lineTotal', v_unit * v_qty, 'note', left(coalesce(it ->> 'note', ''), 200)));
    v_sub := v_sub + v_unit * v_qty;
  end loop;

  if v_fulfillment = 'delivery' then
    if not coalesce((b.settings -> 'delivery' ->> 'enabled')::boolean, false) then perform public.err('Este comercio no hace envíos.'); end if;
    if jsonb_array_length(coalesce(b.settings -> 'delivery' -> 'zones', '[]')) > 0 then
      select value into z from jsonb_array_elements(b.settings -> 'delivery' -> 'zones') where value ->> 'id' = p_input ->> 'zoneId';
      if z is null then perform public.err('Elegí la zona de envío.'); end if;
      v_fee := (z ->> 'fee')::int;
      v_zone := z ->> 'name';
    else
      v_fee := coalesce((b.settings -> 'delivery' ->> 'fee')::int, 0);
    end if;
    v_min := coalesce((b.settings -> 'delivery' ->> 'minOrder')::int, 0);
    if v_sub < v_min then perform public.err(format('El pedido mínimo para envío es $%s.', v_min)); end if;
  elsif not coalesce((b.settings -> 'delivery' ->> 'pickup')::boolean, false) then
    perform public.err('Este comercio no tiene retiro en el local.');
  end if;

  update public.businesses set order_counter = order_counter + 1 where id = b.id returning order_counter into v_num;

  insert into public.orders (business_id, number, customer_name, phone, fulfillment, address, zone_name, time_slot,
                             payment_method, notes, items, subtotal, delivery_fee, total)
  values (b.id, v_num, left(v_name, 80), left(v_phone, 30), v_fulfillment,
          case when v_fulfillment = 'delivery' then left(v_addr, 200) else '' end,
          v_zone, left(v_slot, 60), v_pm, left(v_notes, 500), v_items, v_sub, v_fee, v_sub + v_fee)
  returning * into o;

  return jsonb_build_object('order', to_jsonb(o), 'premium', b.plan = 'premium');
end $$;

create or replace function public.track_order(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'order', to_jsonb(o),
    'business_name', b.name, 'business_slug', b.slug, 'whatsapp', b.whatsapp, 'theme', b.theme)
  from public.orders o join public.businesses b on b.id = o.business_id
  where o.tracking_token = p_token and b.plan = 'premium';
$$;

-- ---------------------------------------------------------------------------
-- Administrador
-- ---------------------------------------------------------------------------

create or replace function public.require_superadmin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_superadmin() then perform public.err('Solo el administrador puede hacer esto.'); end if;
end $$;

create or replace function public.log_event(p_business uuid, p_type text, p_detail text) returns void
language sql security definer set search_path = public as $$
  insert into public.business_events (business_id, type, detail) values (p_business, p_type, p_detail);
$$;

create or replace function public.admin_list_businesses() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_today date := public.today_ar();
begin
  perform public.require_superadmin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'business', to_jsonb(b),
      'state', public.access_state(b, v_today),
      'days_left', b.paid_until - v_today,
      'orders_this_month', (select count(*) from public.orders o where o.business_id = b.id
                            and (o.created_at at time zone 'America/Argentina/Buenos_Aires')::date >= date_trunc('month', v_today)::date),
      'last_payment', (select to_jsonb(mp) from public.membership_payments mp where mp.business_id = b.id order by mp.created_at desc limit 1)
    ) order by b.name)
    from public.businesses b), '[]');
end $$;

-- Crea el comercio con la configuración y el catálogo que arma la plantilla (src/lib/templates.ts).
-- El usuario del dueño se crea aparte con la función "admin-users".
create or replace function public.admin_create_business(p jsonb) returns public.businesses
language plpgsql security definer set search_path = public as $$
declare
  b public.businesses;
  cat jsonb;
  prod jsonb;
  v_cat uuid;
  v_ci int := 0;
  v_pi int;
  v_trial int := coalesce((p ->> 'trial_days')::int, 0);
begin
  perform public.require_superadmin();
  if exists (select 1 from public.businesses where slug = p ->> 'slug') then perform public.err('Ese link ya está en uso.'); end if;
  insert into public.businesses (slug, name, tagline, template, plan, whatsapp, cover_url, theme, settings, owner_email, paid_until, courtesy, grace_days)
  values (p ->> 'slug', p ->> 'name', coalesce(p ->> 'tagline', ''), coalesce(p ->> 'template', 'generico'),
          coalesce(p ->> 'plan', 'basic'), coalesce(p ->> 'whatsapp', ''), coalesce(p ->> 'cover_url', ''), coalesce(p -> 'theme', '{}'), coalesce(p -> 'settings', '{}'),
          coalesce(p ->> 'owner_email', ''), public.today_ar() + v_trial, v_trial > 0,
          (select default_grace_days from public.platform_settings where id = 1))
  returning * into b;

  for cat in select * from jsonb_array_elements(coalesce(p -> 'catalog', '[]')) loop
    insert into public.categories (business_id, name, position) values (b.id, cat ->> 'category', v_ci) returning id into v_cat;
    v_ci := v_ci + 1;
    v_pi := 0;
    for prod in select * from jsonb_array_elements(coalesce(cat -> 'products', '[]')) loop
      insert into public.products (business_id, category_id, name, description, price, image_url, options, position)
      values (b.id, v_cat, prod ->> 'name', coalesce(prod ->> 'description', ''), (prod ->> 'price')::int, coalesce(prod ->> 'image_url', ''),
              coalesce(prod -> 'options', '[]'), v_pi);
      v_pi := v_pi + 1;
    end loop;
  end loop;

  perform public.log_event(b.id, 'alta', format('Alta con plantilla %s%s', b.template,
    case when v_trial > 0 then format(' y %s días de cortesía', v_trial) else '' end));
  return b;
end $$;

create or replace function public.admin_duplicate_business(p_source uuid, p_name text, p_slug text, p_owner_email text) returns public.businesses
language plpgsql security definer set search_path = public as $$
declare
  src public.businesses;
  b public.businesses;
  c public.categories;
  v_new uuid;
begin
  perform public.require_superadmin();
  select * into src from public.businesses where id = p_source;
  if not found then perform public.err('Comercio no encontrado.'); end if;
  if exists (select 1 from public.businesses where slug = p_slug) then perform public.err('Ese link ya está en uso.'); end if;
  insert into public.businesses (slug, name, tagline, template, plan, whatsapp, address, instagram, logo_url, cover_url, theme, settings, owner_email, paid_until, grace_days)
  values (p_slug, p_name, src.tagline, src.template, src.plan, src.whatsapp, '', '', src.logo_url, src.cover_url, src.theme, src.settings,
          p_owner_email, public.today_ar(), src.grace_days)
  returning * into b;
  for c in select * from public.categories where business_id = src.id loop
    insert into public.categories (business_id, name, position, active) values (b.id, c.name, c.position, c.active) returning id into v_new;
    insert into public.products (business_id, category_id, name, description, price, image_url, active, in_stock, position, options)
    select b.id, v_new, name, description, price, image_url, active, in_stock, position, options from public.products where category_id = c.id;
  end loop;
  insert into public.products (business_id, category_id, name, description, price, image_url, active, in_stock, position, options)
  select b.id, null, name, description, price, image_url, active, in_stock, position, options from public.products where business_id = src.id and category_id is null;
  perform public.log_event(b.id, 'alta', 'Duplicado de ' || src.name);
  return b;
end $$;

create or replace function public.admin_import_catalog(p_business uuid, p_rows jsonb, p_replace boolean) returns int
language plpgsql security definer set search_path = public as $$
declare
  r jsonb;
  v_cat uuid;
  v_pos int;
  v_n int := 0;
begin
  perform public.require_superadmin();
  if p_replace then
    delete from public.products where business_id = p_business;
    delete from public.categories where business_id = p_business;
  end if;
  select coalesce(max(position) + 1, 0) into v_pos from public.products where business_id = p_business;
  for r in select * from jsonb_array_elements(p_rows) loop
    select id into v_cat from public.categories where business_id = p_business and lower(name) = lower(r ->> 'category') limit 1;
    if v_cat is null then
      insert into public.categories (business_id, name, position)
      values (p_business, r ->> 'category', (select count(*) from public.categories where business_id = p_business))
      returning id into v_cat;
    end if;
    insert into public.products (business_id, category_id, name, description, price, position)
    values (p_business, v_cat, r ->> 'name', coalesce(r ->> 'description', ''), greatest(0, (r ->> 'price')::int), v_pos);
    v_pos := v_pos + 1;
    v_n := v_n + 1;
    v_cat := null;
  end loop;
  perform public.log_event(p_business, 'catalogo', format('Importados %s productos%s', v_n, case when p_replace then ' (reemplazo)' else '' end));
  return v_n;
end $$;

create or replace function public.admin_update_business(p_id uuid, p_patch jsonb) returns public.businesses
language plpgsql security definer set search_path = public as $$
declare
  b public.businesses;
  v_old_plan text;
begin
  perform public.require_superadmin();
  select plan into v_old_plan from public.businesses where id = p_id;
  update public.businesses set
    slug = coalesce(p_patch ->> 'slug', slug),
    plan = coalesce(p_patch ->> 'plan', plan),
    grace_days = coalesce((p_patch ->> 'graceDays')::int, grace_days),
    admin_notes = coalesce(p_patch ->> 'adminNotes', admin_notes),
    template = coalesce(p_patch ->> 'template', template)
  where id = p_id returning * into b;
  if not found then perform public.err('Comercio no encontrado.'); end if;
  if b.plan <> v_old_plan then perform public.log_event(p_id, 'plan', format('Cambio de plan: %s → %s', v_old_plan, b.plan)); end if;
  return b;
exception when unique_violation then
  perform public.err('Ese link ya está en uso.');
  return null;
end $$;

create or replace function public.admin_set_status(p_id uuid, p_status text) returns public.businesses
language plpgsql security definer set search_path = public as $$
declare b public.businesses;
begin
  perform public.require_superadmin();
  update public.businesses set status = p_status where id = p_id returning * into b;
  if not found then perform public.err('Comercio no encontrado.'); end if;
  perform public.log_event(p_id, 'estado', case p_status when 'active' then 'Reactivado' when 'suspended' then 'Suspendido a mano' else 'Dado de baja' end);
  return b;
end $$;

-- Desde dónde se cuenta una extensión. Igual que extendPaidUntil() en domain.ts.
create or replace function public.extension_start(b public.businesses) returns date
language sql stable as $$
  select case when public.today_ar() - b.paid_until <= b.grace_days then b.paid_until else public.today_ar() end;
$$;

create or replace function public.admin_give_days(p_id uuid, p_days int, p_note text) returns public.businesses
language plpgsql security definer set search_path = public as $$
declare b public.businesses;
begin
  perform public.require_superadmin();
  if p_days <= 0 or p_days > 365 then perform public.err('Cantidad de días inválida.'); end if;
  select * into b from public.businesses where id = p_id for update;
  if not found then perform public.err('Comercio no encontrado.'); end if;
  update public.businesses set paid_until = public.extension_start(b) + p_days, courtesy = true where id = p_id returning * into b;
  perform public.log_event(p_id, 'cortesia', format('Regalados %s días (hasta %s)%s', p_days, b.paid_until,
    case when coalesce(p_note, '') <> '' then ' — ' || p_note else '' end));
  return b;
end $$;

-- Acredita un pago de cuota. Idempotente por p_external_id: un aviso repetido
-- de Mercado Pago no extiende dos veces. Uso interno (admin y webhook).
create or replace function public.apply_membership_payment(
  p_business uuid, p_amount int, p_method text, p_days int, p_note text, p_external_id text default null, p_created_by uuid default null
) returns public.membership_payments
language plpgsql security definer set search_path = public as $$
declare
  b public.businesses;
  mp public.membership_payments;
  v_from date;
begin
  if p_external_id is not null then
    select * into mp from public.membership_payments where external_id = p_external_id;
    if found then return mp; end if;
  end if;
  if p_amount < 0 or p_days <= 0 then perform public.err('Monto o días inválidos.'); end if;
  select * into b from public.businesses where id = p_business for update;
  if not found then perform public.err('Comercio no encontrado.'); end if;
  v_from := public.extension_start(b);
  insert into public.membership_payments (business_id, amount, method, days, external_id, note, period_from, period_to, created_by)
  values (p_business, p_amount, p_method, p_days, p_external_id, coalesce(p_note, ''), v_from, v_from + p_days, p_created_by)
  returning * into mp;
  update public.businesses set paid_until = mp.period_to, courtesy = false where id = p_business;
  perform public.log_event(p_business, 'pago', format('Pago registrado: $%s (%s), vence %s', p_amount, p_method, mp.period_to));
  return mp;
end $$;

create or replace function public.admin_register_payment(p_id uuid, p_amount int, p_method text, p_days int, p_note text) returns public.membership_payments
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_superadmin();
  return public.apply_membership_payment(p_id, p_amount, p_method, p_days, p_note, null, auth.uid());
end $$;

-- ---------------------------------------------------------------------------
-- Permisos de ejecución
-- ---------------------------------------------------------------------------

revoke execute on function public.apply_membership_payment(uuid, int, text, int, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.log_event(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.admin_list_businesses(), public.admin_create_business(jsonb),
  public.admin_duplicate_business(uuid, text, text, text), public.admin_import_catalog(uuid, jsonb, boolean),
  public.admin_update_business(uuid, jsonb), public.admin_set_status(uuid, text), public.admin_give_days(uuid, int, text),
  public.admin_register_payment(uuid, int, text, int, text) from public, anon;
grant execute on function public.admin_list_businesses(), public.admin_create_business(jsonb),
  public.admin_duplicate_business(uuid, text, text, text), public.admin_import_catalog(uuid, jsonb, boolean),
  public.admin_update_business(uuid, jsonb), public.admin_set_status(uuid, text), public.admin_give_days(uuid, int, text),
  public.admin_register_payment(uuid, int, text, int, text) to authenticated;
grant execute on function public.get_public_store(text), public.create_order(text, jsonb), public.track_order(text) to anon, authenticated;
