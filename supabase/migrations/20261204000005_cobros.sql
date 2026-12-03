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
