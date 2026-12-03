-- Promociones, control de stock, prueba de Premium, abrir fuera de horario,
-- borrar y ordenar pedidos, y descuentos por pagar varios meses juntos.

alter table public.businesses add column if not exists premium_until date;
alter table public.platform_settings add column if not exists prepay_discounts jsonb not null default '{"3": 5, "6": 10, "12": 15}';
alter table public.platform_settings add column if not exists premium_trial_days int not null default 7 check (premium_trial_days between 0 and 60);
alter table public.products add column if not exists track_stock boolean not null default false;
alter table public.products add column if not exists stock int not null default 0;
alter table public.orders add column if not exists discount int not null default 0;
alter table public.orders add column if not exists promotions jsonb not null default '[]';
alter table public.orders add column if not exists priority int not null default 0;

-- Funciones Premium: por plan o durante la prueba gratis.
create or replace function public.has_premium(b public.businesses, p_today date default public.today_ar()) returns boolean
language sql stable as $$ select b.plan = 'premium' or (b.premium_until is not null and b.premium_until >= p_today); $$;

-- "Abrir hoy fuera de horario" (openOn) gana sobre los horarios y feriados; "cerrar hoy" gana sobre todo.
create or replace function public.is_open_now(p_settings jsonb, p_at timestamptz default now()) returns boolean
language plpgsql stable as $$
declare
  v_local timestamp := p_at at time zone 'America/Argentina/Buenos_Aires';
  v_today text := to_char(v_local, 'YYYY-MM-DD');
  v_dow int := extract(dow from v_local);
  v_min int := extract(hour from v_local) * 60 + extract(minute from v_local);
  v_day jsonb;
  r jsonb;
  f int;
  t int;
begin
  if p_settings ->> 'closedOn' = v_today then return false; end if;
  if p_settings ->> 'openOn' = v_today then return true; end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p_settings -> 'closures', '[]')) c where c ->> 'date' = v_today) then return false; end if;
  if coalesce((p_settings ->> 'useHours')::boolean, true) = false then return true; end if;
  v_day := p_settings -> 'hours' -> v_dow::text;
  if coalesce((v_day ->> 'open')::boolean, false) then
    for r in select * from jsonb_array_elements(coalesce(v_day -> 'ranges', '[]')) loop
      f := split_part(r ->> 'from', ':', 1)::int * 60 + split_part(r ->> 'from', ':', 2)::int;
      t := split_part(r ->> 'to', ':', 1)::int * 60 + split_part(r ->> 'to', ':', 2)::int;
      if (t > f and v_min >= f and v_min < t) or (t <= f and v_min >= f) then return true; end if;
    end loop;
  end if;
  v_day := p_settings -> 'hours' -> ((v_dow + 6) % 7)::text;
  if coalesce((v_day ->> 'open')::boolean, false) then
    for r in select * from jsonb_array_elements(coalesce(v_day -> 'ranges', '[]')) loop
      f := split_part(r ->> 'from', ':', 1)::int * 60 + split_part(r ->> 'from', ':', 2)::int;
      t := split_part(r ->> 'to', ':', 1)::int * 60 + split_part(r ->> 'to', ':', 2)::int;
      if t <= f and v_min < t then return true; end if;
    end loop;
  end if;
  return false;
end;
$$;

-- Mismo cálculo que applyPromotions() en src/lib/domain.ts: cada producto recibe su mejor promo
-- de producto; después, la mejor promo de pedido sobre lo que queda. Siempre redondea hacia abajo.
create or replace function public.apply_promotions(p_settings jsonb, p_items jsonb, p_pm text, p_at timestamptz default now()) returns jsonb
language plpgsql stable set search_path = public as $$
declare
  v_local timestamp := p_at at time zone 'America/Argentina/Buenos_Aires';
  v_today text := to_char(v_local, 'YYYY-MM-DD');
  v_dow int := extract(dow from v_local);
  v_live jsonb := '[]';
  pr jsonb;
  v_pid text;
  v_cat text;
  v_units int;
  v_sum int;
  v_minu int;
  v_best jsonb;
  v_best_amt int;
  v_d int;
  v_item_disc int := 0;
  v_sub int;
  v_base int;
  v_applied jsonb := '[]';
begin
  for pr in select * from jsonb_array_elements(coalesce(p_settings -> 'promotions', '[]')) loop
    if coalesce((pr ->> 'active')::boolean, false)
       and (coalesce(pr ->> 'until', '') = '' or pr ->> 'until' >= v_today)
       and (jsonb_array_length(coalesce(pr -> 'days', '[]')) = 0 or coalesce(pr -> 'days', '[]') @> to_jsonb(v_dow))
       and (case when pr ->> 'kind' = 'nxm'
                 then coalesce((pr ->> 'buy')::int, 0) >= 2 and coalesce((pr ->> 'pay')::int, 0) >= 1 and (pr ->> 'pay')::int < (pr ->> 'buy')::int
                 else coalesce((pr ->> 'percent')::numeric, 0) > 0 and (pr ->> 'percent')::numeric <= 100 end)
    then
      v_live := v_live || jsonb_build_array(pr);
    end if;
  end loop;

  for v_pid in
    select x ->> 'productId' from jsonb_array_elements(p_items) with ordinality t(x, n) group by x ->> 'productId' order by min(n)
  loop
    select category_id::text into v_cat from public.products where id::text = v_pid;
    select sum((x ->> 'quantity')::int), sum((x ->> 'lineTotal')::int), min((x ->> 'unitPrice')::int)
      into v_units, v_sum, v_minu
      from jsonb_array_elements(p_items) x where x ->> 'productId' = v_pid;
    v_best := null;
    v_best_amt := 0;
    for pr in select * from jsonb_array_elements(v_live) loop
      continue when pr ->> 'kind' = 'order';
      continue when not (
        (jsonb_array_length(coalesce(pr -> 'productIds', '[]')) = 0 and jsonb_array_length(coalesce(pr -> 'categoryIds', '[]')) = 0)
        or coalesce(pr -> 'productIds', '[]') ? v_pid
        or (v_cat is not null and coalesce(pr -> 'categoryIds', '[]') ? v_cat));
      v_d := case pr ->> 'kind'
        when 'percent' then floor(v_sum::numeric * (pr ->> 'percent')::numeric / 100)::int
        when 'nxm' then (v_units / (pr ->> 'buy')::int) * ((pr ->> 'buy')::int - (pr ->> 'pay')::int) * v_minu
        when 'second' then floor((v_units / 2)::numeric * v_minu * (pr ->> 'percent')::numeric / 100)::int
        else 0 end;
      if v_d > v_best_amt then
        v_best := pr;
        v_best_amt := v_d;
      end if;
    end loop;
    if v_best is not null then
      v_item_disc := v_item_disc + v_best_amt;
      if exists (select 1 from jsonb_array_elements(v_applied) a where a ->> 'id' = v_best ->> 'id') then
        select jsonb_agg(case when a ->> 'id' = v_best ->> 'id' then jsonb_set(a, '{amount}', to_jsonb((a ->> 'amount')::int + v_best_amt)) else a end order by n)
          into v_applied from jsonb_array_elements(v_applied) with ordinality t(a, n);
      else
        v_applied := v_applied || jsonb_build_array(jsonb_build_object('id', v_best ->> 'id', 'name', v_best ->> 'name', 'amount', v_best_amt));
      end if;
    end if;
  end loop;

  select coalesce(sum((x ->> 'lineTotal')::int), 0) into v_sub from jsonb_array_elements(p_items) x;
  v_base := v_sub - v_item_disc;
  v_best := null;
  v_best_amt := 0;
  for pr in select * from jsonb_array_elements(v_live) loop
    continue when pr ->> 'kind' <> 'order';
    continue when v_base < coalesce((pr ->> 'minSubtotal')::int, 0);
    continue when coalesce(pr ->> 'payment', '') <> '' and pr ->> 'payment' <> p_pm;
    v_d := floor(v_base::numeric * (pr ->> 'percent')::numeric / 100)::int;
    if v_d > v_best_amt then
      v_best := pr;
      v_best_amt := v_d;
    end if;
  end loop;
  if v_best is not null then
    v_applied := v_applied || jsonb_build_array(jsonb_build_object('id', v_best ->> 'id', 'name', v_best ->> 'name', 'amount', v_best_amt));
  end if;
  return jsonb_build_object('discount', least(v_sub, v_item_disc + v_best_amt), 'promotions', v_applied);
end $$;

-- Mismo cálculo que priceOrder() en src/lib/domain.ts (con promociones y stock si tiene Premium).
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
  v_premium boolean;
  v_used jsonb := '{}';
  v_used_n int;
  v_tracked boolean;
  v_promo jsonb;
  v_disc int := 0;
begin
  -- Bloquea la fila del comercio: numeración de pedidos sin saltos ni duplicados.
  select * into b from public.businesses where slug = p_slug for update;
  if not found or not public.store_visible(public.access_state(b)) then perform public.err('La tienda no está disponible.'); end if;
  if not public.is_open_now(b.settings) then perform public.err('La tienda está cerrada en este momento.'); end if;
  v_premium := public.has_premium(b);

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
    -- "for update": dos pedidos al mismo tiempo no pueden vender la misma última unidad.
    select * into p from public.products where id::text = it ->> 'productId' and business_id = b.id for update;
    if not found or not p.active then perform public.err('Un producto del carrito ya no está disponible.'); end if;
    v_tracked := v_premium and p.track_stock;
    if not p.in_stock or (v_tracked and p.stock <= 0) then perform public.err(format('"%s" está sin stock.', p.name)); end if;
    begin
      v_qty := floor((it ->> 'quantity')::numeric)::int;
    exception when others then v_qty := null;
    end;
    if v_qty is null or v_qty < 1 or v_qty > 99 then perform public.err('Cantidad inválida.'); end if;
    if v_tracked then
      v_used_n := coalesce((v_used ->> p.id::text)::int, 0) + v_qty;
      if v_used_n > p.stock then perform public.err(format('Quedan %s de "%s". Cambiá la cantidad.', p.stock, p.name)); end if;
      v_used := v_used || jsonb_build_object(p.id::text, v_used_n);
    end if;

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
      if (g ->> 'required')::boolean and v_picked = 0 and jsonb_array_length(coalesce(g -> 'choices', '[]')) > 0 then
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
      'choices', v_chosen, 'lineTotal', v_unit * v_qty, 'note', left(coalesce(it ->> 'note', ''), 200))
      || case when v_tracked then '{"stocked": true}'::jsonb else '{}'::jsonb end);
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

  if v_premium then
    v_promo := public.apply_promotions(b.settings, v_items, v_pm);
    v_disc := (v_promo ->> 'discount')::int;
  else
    v_promo := '{"discount": 0, "promotions": []}';
  end if;

  -- Descuenta el stock de los productos con control de stock.
  update public.products pr set stock = pr.stock - (u.value)::int
  from jsonb_each_text(v_used) u where pr.id::text = u.key;

  update public.businesses set order_counter = order_counter + 1 where id = b.id returning order_counter into v_num;

  insert into public.orders (business_id, number, customer_name, phone, fulfillment, address, zone_name, time_slot,
                             payment_method, notes, items, subtotal, discount, promotions, delivery_fee, total)
  values (b.id, v_num, left(v_name, 80), left(v_phone, 30), v_fulfillment,
          case when v_fulfillment = 'delivery' then left(v_addr, 200) else '' end,
          v_zone, left(v_slot, 60), v_pm, left(v_notes, 500), v_items, v_sub, v_disc, v_promo -> 'promotions', v_fee, v_sub - v_disc + v_fee)
  returning * into o;

  return jsonb_build_object('order', to_jsonb(o), 'premium', v_premium);
end $$;

-- Si un pedido se cancela (o se borra sin entregar), vuelve el stock que había descontado.
create or replace function public.orders_restock() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  it jsonb;
  v_sign int;
  v_items jsonb;
begin
  if tg_op = 'DELETE' then
    if old.status in ('delivered', 'cancelled') then return old; end if;
    v_sign := 1;
    v_items := old.items;
  elsif new.status is distinct from old.status and (new.status = 'cancelled' or old.status = 'cancelled') then
    v_sign := case when new.status = 'cancelled' then 1 else -1 end;
    v_items := new.items;
  else
    return new;
  end if;
  for it in select * from jsonb_array_elements(v_items) loop
    if coalesce((it ->> 'stocked')::boolean, false) then
      update public.products set stock = greatest(0, stock + v_sign * (it ->> 'quantity')::int) where id::text = it ->> 'productId';
    end if;
  end loop;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists orders_restock on public.orders;
create trigger orders_restock after update of status or delete on public.orders for each row execute function public.orders_restock();

-- El comercio puede borrar pedidos y ordenarlos a mano.
drop policy if exists "orders: borrar propio" on public.orders;
create policy "orders: borrar propio" on public.orders for delete to authenticated using (public.can_access(business_id));
grant delete on public.orders to authenticated;
grant update (status, paid, updated_at, priority) on public.orders to authenticated;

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
    'premium', v_visible and public.has_premium(b),
    'categories', case when v_visible then coalesce((
      select jsonb_agg(to_jsonb(c) order by c.position) from public.categories c where c.business_id = b.id and c.active), '[]') else '[]' end,
    'products', case when v_visible then coalesce((
      select jsonb_agg(to_jsonb(p) order by p.position) from public.products p where p.business_id = b.id and p.active), '[]') else '[]' end
  );
end $$;

create or replace function public.track_order(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'order', to_jsonb(o),
    'business_name', b.name, 'business_slug', b.slug, 'whatsapp', b.whatsapp, 'theme', b.theme)
  from public.orders o join public.businesses b on b.id = o.business_id
  where o.tracking_token = p_token and public.has_premium(b);
$$;

create or replace function public.admin_update_business(p_id uuid, p_patch jsonb) returns public.businesses
language plpgsql security definer set search_path = public as $$
declare
  b public.businesses;
  v_old public.businesses;
begin
  perform public.require_superadmin();
  select * into v_old from public.businesses where id = p_id;
  update public.businesses set
    slug = coalesce(p_patch ->> 'slug', slug),
    plan = coalesce(p_patch ->> 'plan', plan),
    grace_days = coalesce((p_patch ->> 'graceDays')::int, grace_days),
    admin_notes = coalesce(p_patch ->> 'adminNotes', admin_notes),
    template = coalesce(p_patch ->> 'template', template),
    premium_until = case when p_patch ? 'premiumUntil' then nullif(p_patch ->> 'premiumUntil', '')::date else premium_until end
  where id = p_id returning * into b;
  if not found then perform public.err('Comercio no encontrado.'); end if;
  if b.plan <> v_old.plan then perform public.log_event(p_id, 'plan', format('Cambio de plan: %s → %s', v_old.plan, b.plan)); end if;
  if b.premium_until is distinct from v_old.premium_until then
    perform public.log_event(p_id, 'prueba', case when b.premium_until is null then 'Prueba Premium terminada' else format('Prueba Premium hasta %s', b.premium_until) end);
  end if;
  return b;
exception when unique_violation then
  perform public.err('Ese link ya está en uso.');
  return null;
end $$;

-- Alta: los clientes nuevos del plan Básico prueban Premium completo unos días.
create or replace function public.premium_trial_on_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_days int;
begin
  if new.plan = 'basic' and new.premium_until is null then
    select premium_trial_days into v_days from public.platform_settings where id = 1;
    if coalesce(v_days, 0) > 0 then new.premium_until := public.today_ar() + v_days - 1; end if;
  end if;
  return new;
end $$;
drop trigger if exists premium_trial_on_insert on public.businesses;
create trigger premium_trial_on_insert before insert on public.businesses for each row execute function public.premium_trial_on_insert();

revoke execute on function public.apply_promotions(jsonb, jsonb, text, timestamptz) from public, anon, authenticated;
revoke execute on function public.orders_restock(), public.premium_trial_on_insert() from public, anon, authenticated;

-- Lista de funciones de los planes actualizada (solo si el administrador no la cambió).
update public.plans set features = '["Tienda online con tu marca", "Pedidos completos a tu WhatsApp", "Cambiás precios, productos y fotos vos solo", "Horarios, feriados y abrir o cerrar cuando quieras", "Envío por zonas, retiro y medios de pago", "Botón de Instagram, link y QR"]'::jsonb
 where code = 'basic' and features = '["Tienda con tu marca","Pedidos armados por WhatsApp","Panel para editar productos y precios","QR y link para Instagram"]'::jsonb;
update public.plans set features = '["Todo lo del Básico", "Tablero de pedidos en vivo con colores, reloj y demoras", "Lista de cocina: qué preparar, sumado", "Avisos al cliente por WhatsApp en un toque", "Seguimiento del pedido para el cliente", "Promociones: 2x1, % y por medio de pago", "Control de stock por unidades", "Ventas por día y Excel para tu contador"]'::jsonb
 where code = 'premium' and features = '["Todo lo del Básico","Panel de pedidos en tiempo real","Avisos al cliente por WhatsApp en un toque","Seguimiento del pedido para el cliente","Historial y estadísticas"]'::jsonb;
