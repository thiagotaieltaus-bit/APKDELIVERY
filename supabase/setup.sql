-- Instalación completa de la base. Pegar entero en Supabase > SQL Editor > Run.
-- Generado a partir de supabase/migrations (no editar a mano).

-- ===== migrations/20261130000001_schema.sql =====
-- Plataforma de pedidos — esquema base (Fase 1)
-- Multi-comercio: un solo sistema, cada comercio es una fila en "businesses".

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table public.platform_settings (
  id int primary key default 1 check (id = 1),
  brand_name text not null default 'TuMarca',
  setup_fee int not null default 30000,
  default_grace_days int not null default 5,
  period_days int not null default 30,
  admin_whatsapp text not null default '',
  transfer_alias text not null default ''
);
insert into public.platform_settings (id) values (1);

create table public.plans (
  code text primary key check (code in ('basic', 'premium')),
  name text not null,
  price_monthly int not null,
  description text not null default '',
  features jsonb not null default '[]',
  mp_preapproval_plan_id text
);
insert into public.plans (code, name, price_monthly, description, features) values
  ('basic', 'Básico', 13000, 'Tienda online con tu marca y pedidos por WhatsApp.',
   '["Tienda con tu marca","Pedidos armados por WhatsApp","Panel para editar productos y precios","QR y link para Instagram"]'),
  ('premium', 'Premium', 29000, 'Todo lo del Básico más gestión de pedidos en tiempo real.',
   '["Todo lo del Básico","Panel de pedidos en tiempo real","Avisos al cliente por WhatsApp en un toque","Seguimiento del pedido para el cliente","Historial y estadísticas"]');

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  name text not null,
  tagline text not null default '',
  template text not null default 'generico',
  plan text not null default 'basic' references public.plans (code),
  status text not null default 'active' check (status in ('active', 'suspended', 'cancelled')),
  paid_until date not null,
  courtesy boolean not null default false,
  grace_days int not null default 5 check (grace_days between 0 and 60),
  whatsapp text not null default '',
  address text not null default '',
  instagram text not null default '',
  logo_url text not null default '',
  cover_url text not null default '',
  theme jsonb not null default '{}',
  settings jsonb not null default '{}',
  owner_email text not null default '',
  admin_notes text not null default '',
  order_counter int not null default 0,
  created_at timestamptz not null default now()
);

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  role text not null check (role in ('superadmin', 'owner')),
  business_id uuid references public.businesses (id) on delete set null,
  check (role = 'superadmin' or business_id is not null)
);
create index on public.profiles (business_id);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  position int not null default 0,
  active boolean not null default true
);
create index on public.categories (business_id);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  name text not null,
  description text not null default '',
  price int not null check (price >= 0),
  image_url text not null default '',
  active boolean not null default true,
  in_stock boolean not null default true,
  position int not null default 0,
  options jsonb not null default '[]'
);
create index on public.products (business_id);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  number int not null,
  tracking_token text not null unique default encode(gen_random_bytes(8), 'hex'),
  customer_name text not null,
  phone text not null,
  fulfillment text not null check (fulfillment in ('delivery', 'pickup')),
  address text not null default '',
  zone_name text not null default '',
  time_slot text not null default '',
  payment_method text not null check (payment_method in ('cash', 'transfer', 'mercadopago', 'card')),
  notes text not null default '',
  items jsonb not null,
  subtotal int not null,
  delivery_fee int not null default 0,
  total int not null,
  status text not null default 'new' check (status in ('new', 'accepted', 'preparing', 'on_the_way', 'delivered', 'cancelled')),
  paid boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, number)
);
create index on public.orders (business_id, created_at desc);
create index on public.orders (business_id, phone, created_at desc);

create table public.membership_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  amount int not null check (amount >= 0),
  method text not null check (method in ('transfer', 'mercadopago', 'cash', 'other')),
  days int not null check (days > 0),
  external_id text unique, -- id de pago de Mercado Pago: evita acreditar dos veces
  note text not null default '',
  period_from date not null,
  period_to date not null,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index on public.membership_payments (business_id, created_at desc);

create table public.business_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  type text not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index on public.business_events (business_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Helpers de permisos y fechas
-- ---------------------------------------------------------------------------

create or replace function public.is_superadmin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where user_id = auth.uid() and role = 'superadmin');
$$;

create or replace function public.my_business_id() returns uuid
language sql stable security definer set search_path = public as $$
  select business_id from public.profiles where user_id = auth.uid();
$$;

create or replace function public.can_access(p_business uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_superadmin() or public.my_business_id() = p_business;
$$;

create or replace function public.today_ar() returns date
language sql stable as $$
  select (now() at time zone 'America/Argentina/Buenos_Aires')::date;
$$;

-- Mismo cálculo que accessState() en src/lib/domain.ts
create or replace function public.access_state(b public.businesses, p_today date default public.today_ar()) returns text
language sql stable as $$
  select case
    when b.status = 'cancelled' then 'cancelled'
    when b.status = 'suspended' then 'suspended'
    when b.paid_until >= p_today then case when b.courtesy then 'courtesy' else 'active' end
    when p_today - b.paid_until <= b.grace_days then 'grace'
    else 'suspended'
  end;
$$;

create or replace function public.store_visible(p_state text) returns boolean
language sql immutable as $$ select p_state in ('active', 'courtesy', 'grace'); $$;

-- Mismo cálculo que isOpenNow() en src/lib/domain.ts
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

-- ---------------------------------------------------------------------------
-- Seguridad por filas: cada dueño ve y edita solo lo suyo; el superadmin, todo.
-- ---------------------------------------------------------------------------

alter table public.platform_settings enable row level security;
alter table public.plans enable row level security;
alter table public.businesses enable row level security;
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.membership_payments enable row level security;
alter table public.business_events enable row level security;

create policy "settings: lectura pública" on public.platform_settings for select using (true);
create policy "settings: admin edita" on public.platform_settings for update using (public.is_superadmin()) with check (public.is_superadmin());

create policy "plans: lectura pública" on public.plans for select using (true);
create policy "plans: admin edita" on public.plans for update using (public.is_superadmin()) with check (public.is_superadmin());

create policy "businesses: ver propio" on public.businesses for select to authenticated using (public.can_access(id));
create policy "businesses: editar propio" on public.businesses for update to authenticated using (public.can_access(id)) with check (public.can_access(id));

create policy "profiles: ver propio" on public.profiles for select to authenticated using (user_id = auth.uid() or public.is_superadmin());

create policy "categories: dueño" on public.categories for all to authenticated using (public.can_access(business_id)) with check (public.can_access(business_id));
create policy "products: dueño" on public.products for all to authenticated using (public.can_access(business_id)) with check (public.can_access(business_id));

create policy "orders: ver propio" on public.orders for select to authenticated using (public.can_access(business_id));
create policy "orders: actualizar propio" on public.orders for update to authenticated using (public.can_access(business_id)) with check (public.can_access(business_id));

create policy "payments: ver propio" on public.membership_payments for select to authenticated using (public.can_access(business_id));
create policy "events: admin" on public.business_events for select to authenticated using (public.is_superadmin());

-- Permisos por columna: el dueño no puede tocar plan, vencimiento ni estado.
revoke all on public.businesses from anon, authenticated;
grant select on public.businesses to authenticated;
grant update (name, tagline, whatsapp, address, instagram, logo_url, cover_url, theme, settings) on public.businesses to authenticated;

revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;
grant update (status, paid, updated_at) on public.orders to authenticated;

revoke all on public.membership_payments, public.business_events, public.profiles from anon, authenticated;
grant select on public.membership_payments, public.business_events, public.profiles to authenticated;

revoke all on public.categories, public.products from anon;
grant select, insert, update, delete on public.categories, public.products to authenticated;

revoke all on public.plans, public.platform_settings from anon, authenticated;
grant select on public.plans, public.platform_settings to anon, authenticated;
grant update on public.plans, public.platform_settings to authenticated;

-- Pedidos en tiempo real para el panel Premium (solo existe en Supabase).
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;

-- ===== migrations/20261130000002_functions.sql =====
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

-- ===== migrations/20261130000003_storage.sql =====
-- Fotos: bucket público, cada comercio sube solo dentro de su carpeta (<business_id>/archivo.webp).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "images: lectura pública" on storage.objects for select using (bucket_id = 'images');
create policy "images: subir a su carpeta" on storage.objects for insert to authenticated
  with check (bucket_id = 'images' and public.can_access(((storage.foldername(name))[1])::uuid));
create policy "images: modificar su carpeta" on storage.objects for update to authenticated
  using (bucket_id = 'images' and public.can_access(((storage.foldername(name))[1])::uuid));
create policy "images: borrar su carpeta" on storage.objects for delete to authenticated
  using (bucket_id = 'images' and public.can_access(((storage.foldername(name))[1])::uuid));

-- ===== migrations/20261203000004_estilos.sql =====
-- Marca Geskko, email de contacto y biblioteca de estilos guardados por el administrador.
alter table public.platform_settings add column if not exists contact_email text not null default '';
alter table public.platform_settings add column if not exists style_presets jsonb not null default '{"custom": [], "names": {}}';
alter table public.platform_settings alter column brand_name set default 'Geskko';
update public.platform_settings set brand_name = 'Geskko' where id = 1 and brand_name = 'TuMarca';

-- ===== migrations/20261204000005_cobros.sql =====
-- Fase 5: cobro de cuotas con Mercado Pago y pagos informados desde cualquier app.

alter table public.platform_settings add column if not exists mp_enabled boolean not null default false;

-- Cada vez que un comercio inicia un pago con Mercado Pago se guarda lo que
-- tiene que pagar. El aviso de MP se valida contra esto (monto y moneda).
create table if not exists public.payment_intents (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  plan text not null,
  months int not null check (months between 1 and 12),
  amount int not null check (amount > 0),
  days int not null check (days > 0),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'expired')),
  mp_preference_id text,
  mp_payment_id text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payment_intents_business on public.payment_intents (business_id, created_at desc);

-- Pagos que el comercio informa (transferencia desde cualquier app o banco).
create table if not exists public.payment_reports (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  amount int not null check (amount > 0),
  months int not null default 1 check (months between 1 and 12),
  app text not null default '',
  reference text not null default '',
  receipt_path text not null default '',
  note text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text not null default '',
  payment_id uuid references public.membership_payments (id) on delete set null,
  created_by uuid,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists payment_reports_status on public.payment_reports (status, created_at desc);
create index if not exists payment_reports_business on public.payment_reports (business_id, created_at desc);

alter table public.payment_intents enable row level security;
alter table public.payment_reports enable row level security;

drop policy if exists "intents: ver propio" on public.payment_intents;
create policy "intents: ver propio" on public.payment_intents for select to authenticated using (public.can_access(business_id));

drop policy if exists "reports: ver propio" on public.payment_reports;
create policy "reports: ver propio" on public.payment_reports for select to authenticated using (public.can_access(business_id));

revoke all on public.payment_intents, public.payment_reports from anon, authenticated;
grant select on public.payment_intents, public.payment_reports to authenticated;

-- El comercio informa un pago. El monto lo puede escribir (por si pagó distinto),
-- pero la acreditación la decide el administrador.
create or replace function public.report_payment(p_business uuid, p_amount int, p_months int, p_app text, p_reference text, p_receipt_path text, p_note text)
returns public.payment_reports
language plpgsql security definer set search_path = public as $$
declare r public.payment_reports;
begin
  if not public.can_access(p_business) then perform public.err('No tenés acceso a este comercio.'); end if;
  if p_amount is null or p_amount <= 0 then perform public.err('Escribí el monto que pagaste.'); end if;
  if p_months is null or p_months < 1 or p_months > 12 then perform public.err('Cantidad de meses inválida.'); end if;
  if (select count(*) from public.payment_reports where business_id = p_business and status = 'pending') >= 5 then
    perform public.err('Ya tenés varios pagos informados en revisión. Esperá a que se confirmen.');
  end if;
  insert into public.payment_reports (business_id, amount, months, app, reference, receipt_path, note, created_by)
  values (p_business, p_amount, p_months, left(coalesce(p_app, ''), 60), left(coalesce(p_reference, ''), 80), left(coalesce(p_receipt_path, ''), 300), left(coalesce(p_note, ''), 300), auth.uid())
  returning * into r;
  perform public.log_event(p_business, 'pago_informado', format('Pago informado: $%s por %s (%s)', p_amount, coalesce(nullif(p_app, ''), 'transferencia'), case when p_months = 1 then '1 mes' else p_months || ' meses' end));
  return r;
end $$;

-- El administrador aprueba (acredita) o rechaza un pago informado.
create or replace function public.admin_review_report(p_id uuid, p_approve boolean, p_note text) returns public.payment_reports
language plpgsql security definer set search_path = public as $$
declare
  r public.payment_reports;
  mp public.membership_payments;
  v_period int;
begin
  perform public.require_superadmin();
  select * into r from public.payment_reports where id = p_id for update;
  if not found then perform public.err('Pago informado no encontrado.'); end if;
  if r.status <> 'pending' then perform public.err('Ese pago ya fue revisado.'); end if;
  if p_approve then
    select period_days into v_period from public.platform_settings where id = 1;
    mp := public.apply_membership_payment(r.business_id, r.amount, 'transfer', v_period * r.months,
      trim(both ' ' from concat_ws(' · ', nullif(r.app, ''), nullif(r.reference, ''), nullif(p_note, ''))), 'report:' || r.id, auth.uid());
    update public.payment_reports set status = 'approved', reviewed_at = now(), review_note = coalesce(p_note, ''), payment_id = mp.id where id = p_id returning * into r;
  else
    update public.payment_reports set status = 'rejected', reviewed_at = now(), review_note = coalesce(p_note, '') where id = p_id returning * into r;
    perform public.log_event(r.business_id, 'pago_rechazado', 'Pago informado rechazado' || case when coalesce(p_note, '') <> '' then ': ' || p_note else '' end);
  end if;
  return r;
end $$;

-- Uso interno (Edge Functions con la clave de servicio): acreditar un pago de Mercado Pago.
create or replace function public.mp_apply_payment(p_intent uuid, p_payment_id text, p_amount numeric, p_currency text, p_status text) returns text
language plpgsql security definer set search_path = public as $$
declare
  i public.payment_intents;
begin
  select * into i from public.payment_intents where id = p_intent for update;
  if not found then return 'intent_not_found'; end if;
  if i.status = 'approved' and i.mp_payment_id = p_payment_id then return 'already_applied'; end if;
  if p_status <> 'approved' then
    if i.status = 'pending' and p_status in ('rejected', 'cancelled') then
      update public.payment_intents set status = 'rejected', mp_payment_id = p_payment_id, updated_at = now() where id = i.id;
    end if;
    return 'not_approved';
  end if;
  if p_currency <> 'ARS' or round(p_amount) < i.amount then return 'amount_mismatch'; end if;
  perform public.apply_membership_payment(i.business_id, round(p_amount)::int, 'mercadopago', i.days,
    format('Mercado Pago · %s', case when i.months = 1 then '1 mes' else i.months || ' meses' end), 'mp:' || p_payment_id, null);
  update public.payment_intents set status = 'approved', mp_payment_id = p_payment_id, updated_at = now() where id = i.id;
  return 'applied';
end $$;

revoke execute on function public.mp_apply_payment(uuid, text, numeric, text, text) from public, anon, authenticated;
revoke execute on function public.admin_review_report(uuid, boolean, text) from public, anon;
grant execute on function public.admin_review_report(uuid, boolean, text) to authenticated;
revoke execute on function public.report_payment(uuid, int, int, text, text, text, text) from public, anon;
grant execute on function public.report_payment(uuid, int, int, text, text, text, text) to authenticated;

-- ===== migrations/20261204000006_comprobantes_storage.sql =====
-- Comprobantes de pago: bucket PRIVADO. Cada comercio sube a su carpeta (<business_id>/archivo);
-- lo ven ese comercio y el administrador (con enlaces firmados de corta duración).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprobantes', 'comprobantes', false, 3145728, array['image/webp', 'image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do nothing;

drop policy if exists "comprobantes: subir a su carpeta" on storage.objects;
create policy "comprobantes: subir a su carpeta" on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes' and public.can_access(((storage.foldername(name))[1])::uuid));

drop policy if exists "comprobantes: ver propios" on storage.objects;
create policy "comprobantes: ver propios" on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes' and public.can_access(((storage.foldername(name))[1])::uuid));

-- ===== migrations/20261205000007_feriados.sql =====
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

-- ===== migrations/20261206000008_promos_stock.sql =====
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

-- ===== migrations/20261207000009_retencion.sql =====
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

-- ===== migrations/20261208000010_turnos.sql =====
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

-- ===== migrations/20261209000011_pedidos_sin_telefono.sql =====
-- Pedidos sin teléfono (el cliente lo manda desde su WhatsApp) y seguimiento con más datos del local.
-- Correr una sola vez, después de 20261208000010_turnos.sql.

create or replace function public.track_order(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'order', to_jsonb(o),
    'business_name', b.name, 'business_slug', b.slug, 'whatsapp', b.whatsapp, 'theme', b.theme,
    'address', b.address,
    'transfer_alias', case when coalesce((b.settings -> 'paymentMethods' ->> 'transfer')::boolean, false) then coalesce(b.settings ->> 'transferAlias', '') else '' end)
  from public.orders o join public.businesses b on b.id = o.business_id
  where o.tracking_token = p_token and public.has_premium(b);
$$;

-- "En preparación" deja de usarse: los pedidos pasan de Aceptado a En camino.
update public.orders set status = 'accepted' where status = 'preparing';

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
  -- Los pedidos se mandan desde el WhatsApp del cliente: el teléfono solo es obligatorio en los turnos.
  if (v_booking and length(v_digits) < 8) or length(v_digits) between 1 and 7 then perform public.err('Escribí un teléfono válido.'); end if;
  if v_fulfillment not in ('delivery', 'pickup') then perform public.err('Elegí envío o retiro.'); end if;
  if v_fulfillment = 'delivery' and length(v_addr) < 4 then perform public.err('Escribí la dirección de entrega.'); end if;
  if v_pm not in ('cash', 'transfer', 'mercadopago', 'card') or coalesce((b.settings -> 'paymentMethods' ->> v_pm)::boolean, false) = false then
    perform public.err('Elegí un medio de pago.');
  end if;
  if b.settings -> 'orderFields' ->> 'timeSlot' = 'required' and v_slot = '' then perform public.err('Elegí una franja horaria.'); end if;
  if b.settings -> 'orderFields' ->> 'notes' = 'required' and v_notes = '' then perform public.err('Completá las notas del pedido.'); end if;

  -- Anti-spam
  if length(v_digits) >= 8 and (select count(*) from public.orders where business_id = b.id and regexp_replace(phone, '\D', '', 'g') = v_digits and created_at > now() - interval '2 minutes') >= 3 then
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
