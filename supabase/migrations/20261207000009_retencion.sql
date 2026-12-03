-- Retención de pedidos: se guardan los últimos 30 días.
-- Cada día se borran los pedidos de más de 30 días (ventana "rodante": siempre quedan los últimos 30).
-- La numeración de pedidos sigue igual. El comercio se lleva su respaldo con el Excel de Ventas.

create or replace function public.orders_restock() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  it jsonb;
  v_sign int;
  v_items jsonb;
begin
  -- La limpieza automática de pedidos viejos no toca el stock.
  if tg_op = 'DELETE' and current_setting('geskko.purging', true) = 'on' then return old; end if;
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

create or replace function public.purge_old_orders(p_days int default 30) returns int
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  perform set_config('geskko.purging', 'on', true);
  delete from public.orders
  where created_at < now() - make_interval(days => greatest(coalesce(p_days, 30), 1))
    -- un turno reservado con mucha anticipación se guarda hasta 30 días después de la fecha del turno
    and (to_jsonb(orders) ->> 'appointment_at' is null or (to_jsonb(orders) ->> 'appointment_at')::timestamptz < now() - make_interval(days => greatest(coalesce(p_days, 30), 1)));
  get diagnostics n = row_count;
  perform set_config('geskko.purging', 'off', true);
  return n;
end $$;
revoke execute on function public.purge_old_orders(int) from public, anon, authenticated;

-- Programarla todos los días a las 4:15 (hora de Argentina = 7:15 UTC) con pg_cron, si está disponible.
do $$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron no disponible (%): activalo en Database → Extensions y volvé a correr este archivo', sqlerrm;
    return;
  end;
  perform cron.schedule('geskko-purge-orders', '15 7 * * *', 'select public.purge_old_orders(30)');
exception when others then
  raise notice 'No se pudo programar la limpieza diaria: %', sqlerrm;
end $$;
