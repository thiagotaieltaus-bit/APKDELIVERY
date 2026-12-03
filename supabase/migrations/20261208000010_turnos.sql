-- Turnos (barberías, uñas, tatuajes, masajes…): el cliente reserva día y horario.
-- settings.booking = { enabled, stepMin, capacity, daysAhead, minNoticeMin }
-- products.duration_min = duración de cada servicio. Los pedidos guardan el turno en appointment_at / appointment_min.

alter table public.products add column if not exists duration_min int not null default 0 check (duration_min between 0 and 1440);
alter table public.orders add column if not exists appointment_at timestamptz;
alter table public.orders add column if not exists appointment_min int not null default 0;
create index if not exists orders_appointment_idx on public.orders (business_id, appointment_at) where appointment_at is not null;

-- Valida el turno pedido y devuelve {at, min}. Misma regla que src/lib/booking.ts.
create or replace function public.booking_check(b public.businesses, p_appt jsonb, p_dur int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_cfg jsonb := coalesce(b.settings -> 'booking', '{}');
  v_step int := greatest(coalesce((v_cfg ->> 'stepMin')::int, 30), 5);
  v_cap int := greatest(coalesce((v_cfg ->> 'capacity')::int, 1), 1);
  v_ahead int := coalesce((v_cfg ->> 'daysAhead')::int, 14);
  v_notice int := coalesce((v_cfg ->> 'minNoticeMin')::int, 60);
  v_date date;
  v_time text := coalesce(p_appt ->> 'time', '');
  v_start int;
  v_dur int := case when coalesce(p_dur, 0) > 0 then p_dur else v_step end;
  v_at timestamptz;
  v_today date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_day jsonb;
  r jsonb;
  f int;
  t int;
  v_ok boolean := false;
begin
  begin
    v_date := (p_appt ->> 'date')::date;
  exception when others then v_date := null;
  end;
  if v_date is null or v_time !~ '^\d{2}:\d{2}$' then perform public.err('Elegí el día y el horario del turno.'); end if;
  v_start := split_part(v_time, ':', 1)::int * 60 + split_part(v_time, ':', 2)::int;
  v_at := (v_date + make_interval(mins => v_start))::timestamp at time zone 'America/Argentina/Buenos_Aires';
  if v_date < v_today or v_date > v_today + v_ahead then perform public.err('Ese día no se puede reservar.'); end if;
  if v_at < now() + make_interval(mins => v_notice) then perform public.err('Ese horario ya no está disponible. Elegí otro.'); end if;
  if exists (select 1 from jsonb_array_elements(coalesce(b.settings -> 'closures', '[]')) c where c ->> 'date' = v_date::text)
     or b.settings ->> 'closedOn' = v_date::text then
    perform public.err('Ese día el comercio no atiende.');
  end if;
  -- Dentro del horario del día (sin horarios cargados: de 9 a 20)
  if coalesce((b.settings ->> 'useHours')::boolean, true) = false then
    v_ok := v_start >= 540 and v_start + v_dur <= 1200;
  else
    v_day := b.settings -> 'hours' -> extract(dow from v_date)::int::text;
    if coalesce((v_day ->> 'open')::boolean, false) then
      for r in select * from jsonb_array_elements(coalesce(v_day -> 'ranges', '[]')) loop
        f := split_part(r ->> 'from', ':', 1)::int * 60 + split_part(r ->> 'from', ':', 2)::int;
        t := split_part(r ->> 'to', ':', 1)::int * 60 + split_part(r ->> 'to', ':', 2)::int;
        if t <= f then t := 1440; end if;
        if v_start >= f and v_start + v_dur <= t and (v_start - f) % v_step = 0 then v_ok := true; end if;
      end loop;
    end if;
  end if;
  if not v_ok then perform public.err('Ese horario está fuera de la atención del comercio.'); end if;
  -- Lugar libre (la fila del comercio ya está bloqueada por create_order: no hay dos reservas a la vez)
  if (select count(*) from public.orders o
      where o.business_id = b.id and o.status <> 'cancelled' and o.appointment_at is not null
        and o.appointment_at < v_at + make_interval(mins => v_dur)
        and o.appointment_at + make_interval(mins => o.appointment_min) > v_at) >= v_cap then
    perform public.err('Ese horario ya no está disponible. Elegí otro.');
  end if;
  return jsonb_build_object('at', v_at, 'min', v_dur);
end $$;
revoke execute on function public.booking_check(public.businesses, jsonb, int) from public, anon, authenticated;

-- Horarios ocupados (para mostrar los libres). Solo hora y duración: nada del cliente.
create or replace function public.booking_busy(p_slug text, p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('at', o.appointment_at, 'min', o.appointment_min) order by o.appointment_at), '[]')
  from public.orders o join public.businesses b on b.id = o.business_id
  where b.slug = p_slug and o.status <> 'cancelled' and o.appointment_at is not null
    and o.appointment_at >= p_from and o.appointment_at < least(p_to, p_from + interval '62 days');
$$;
grant execute on function public.booking_busy(text, timestamptz, timestamptz) to anon, authenticated;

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
  v_booking boolean;
  v_dur int := 0;
  v_appt jsonb;
begin
  -- Bloquea la fila del comercio: numeración de pedidos sin saltos ni duplicados.
  select * into b from public.businesses where slug = p_slug for update;
  if not found or not public.store_visible(public.access_state(b)) then perform public.err('La tienda no está disponible.'); end if;
  v_booking := coalesce((b.settings -> 'booking' ->> 'enabled')::boolean, false);
  -- Con turnos se reserva para otro día u horario: no hace falta que esté abierta ahora.
  if not v_booking and not public.is_open_now(b.settings) then perform public.err('La tienda está cerrada en este momento.'); end if;
  if v_booking then v_fulfillment := 'pickup'; v_addr := ''; end if;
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
    v_dur := v_dur + greatest(coalesce(p.duration_min, 0), 0) * v_qty;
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
  elsif not v_booking and not coalesce((b.settings -> 'delivery' ->> 'pickup')::boolean, false) then
    perform public.err('Este comercio no tiene retiro en el local.');
  end if;

  if v_premium then
    v_promo := public.apply_promotions(b.settings, v_items, v_pm);
    v_disc := (v_promo ->> 'discount')::int;
  else
    v_promo := '{"discount": 0, "promotions": []}';
  end if;

  if v_booking then
    v_appt := public.booking_check(b, p_input -> 'appointment', v_dur);
  end if;

  -- Descuenta el stock de los productos con control de stock.
  update public.products pr set stock = pr.stock - (u.value)::int
  from jsonb_each_text(v_used) u where pr.id::text = u.key;

  update public.businesses set order_counter = order_counter + 1 where id = b.id returning order_counter into v_num;

  insert into public.orders (business_id, number, customer_name, phone, fulfillment, address, zone_name, time_slot,
                             payment_method, notes, items, subtotal, discount, promotions, delivery_fee, total,
                             appointment_at, appointment_min)
  values (b.id, v_num, left(v_name, 80), left(v_phone, 30), v_fulfillment,
          case when v_fulfillment = 'delivery' then left(v_addr, 200) else '' end,
          v_zone, left(v_slot, 60), v_pm, left(v_notes, 500), v_items, v_sub, v_disc, v_promo -> 'promotions', v_fee, v_sub - v_disc + v_fee,
          (v_appt ->> 'at')::timestamptz, coalesce((v_appt ->> 'min')::int, 0))
  returning * into o;

  return jsonb_build_object('order', to_jsonb(o), 'premium', v_premium);
end $$;
