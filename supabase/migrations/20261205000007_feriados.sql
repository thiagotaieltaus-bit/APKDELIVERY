-- Feriados y días cerrados con motivo; grupos de opciones vacíos no bloquean pedidos.

create or replace function public.is_open_now(p_settings jsonb, p_at timestamptz default now()) returns boolean
language plpgsql stable as $$
declare
  v_local timestamp := p_at at time zone 'America/Argentina/Buenos_Aires';
  v_dow int := extract(dow from v_local);
  v_min int := extract(hour from v_local) * 60 + extract(minute from v_local);
  v_day jsonb;
  r jsonb;
  f int;
  t int;
begin
  if p_settings ->> 'closedOn' = to_char(v_local, 'YYYY-MM-DD') then return false; end if;
  -- Feriados y días sin atención cargados por el comercio
  if exists (select 1 from jsonb_array_elements(coalesce(p_settings -> 'closures', '[]')) c where c ->> 'date' = to_char(v_local, 'YYYY-MM-DD')) then return false; end if;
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
