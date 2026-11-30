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
