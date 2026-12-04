-- Pruebas de las migraciones sobre un Postgres local (ver scripts/test-db.sh).
-- Cubre las pruebas de cierre de Fase 1, 2, 4 y 5 del plan.
\set ON_ERROR_STOP on
\set QUIET on

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.com'),
  ('00000000-0000-0000-0000-00000000000b', 'a@test.com'),
  ('00000000-0000-0000-0000-00000000000c', 'b@test.com');
insert into public.profiles (user_id, email, role) values ('00000000-0000-0000-0000-00000000000a', 'admin@test.com', 'superadmin');

-- Como superadmin: crear dos comercios desde plantilla
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';

select id as biz_a from public.admin_create_business('{
  "slug":"comercio-a","name":"Comercio A","plan":"premium","trial_days":10,
  "settings":{"useHours":false,"closedOn":null,"delivery":{"enabled":true,"pickup":true,"fee":0,"minOrder":0,
     "zones":[{"id":"z1","name":"Centro","fee":1500}]},
     "paymentMethods":{"cash":true,"transfer":true,"mercadopago":false,"card":false},
     "orderFields":{"notes":"optional","timeSlot":"optional"}},
  "catalog":[{"category":"Pizzas","products":[{"name":"Muzza","price":9500,"options":[
     {"id":"g1","name":"Tamaño","type":"single","required":true,"max":0,"choices":[{"id":"c1","name":"Grande","price":0},{"id":"c2","name":"Chica","price":-2500}]},
     {"id":"g2","name":"Extras","type":"multi","required":false,"max":2,"choices":[{"id":"c3","name":"Jamón","price":1500},{"id":"c4","name":"Huevo","price":800},{"id":"c5","name":"Morrón","price":700}]}]}]}]
}') \gset
select id as biz_b from public.admin_create_business('{"slug":"comercio-b","name":"Comercio B","plan":"basic","trial_days":5,
  "settings":{"useHours":false,"delivery":{"enabled":false,"pickup":true,"zones":[]},"paymentMethods":{"cash":true},"orderFields":{}},
  "catalog":[{"category":"Varios","products":[{"name":"Cosa","price":100}]}]}') \gset

reset role;
insert into public.profiles (user_id, email, role, business_id) values
  ('00000000-0000-0000-0000-00000000000b', 'a@test.com', 'owner', :'biz_a'),
  ('00000000-0000-0000-0000-00000000000c', 'b@test.com', 'owner', :'biz_b');
select id as prod_a from public.products where business_id = :'biz_a' \gset
select id as prod_b from public.products where business_id = :'biz_b' \gset

-- ---- Fase 1: un dueño no ve ni toca datos de otro comercio ----
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  assert (select count(*) from public.businesses) = 1, 'A ve solo su comercio';
  assert (select count(*) from public.products) = 1, 'A ve solo sus productos';
  assert (select count(*) from public.orders) = 0, 'A no ve pedidos ajenos';
end $$;
update public.products set price = 1 where id = :'prod_b';
do $$ begin
  assert (select count(*) from public.products where price = 1) = 0, 'A no puede editar productos de B';
end $$;
\set ON_ERROR_STOP off
\echo '-- se esperan 4 errores de permiso:'
insert into public.products (business_id, name, price) values (:'biz_b', 'intruso', 1);
update public.businesses set paid_until = '2099-01-01' where id = :'biz_a';
select public.admin_give_days(:'biz_a', 30, 'yo mismo');
select public.apply_membership_payment(:'biz_a', 0, 'other', 999, 'hack');
\set ON_ERROR_STOP on
update public.businesses set name = 'Comercio A editado' where id = :'biz_a';
do $$ begin
  assert (select name from public.businesses) = 'Comercio A editado', 'el dueño edita sus datos permitidos';
  assert (select count(*) from public.membership_payments) = 0;
end $$;

-- ---- Fase 2: el total se recalcula en el servidor ----
set role anon;
reset request.jwt.claim.sub;
select public.create_order('comercio-a', jsonb_build_object(
  'customerName','Juan','phone','11 5555-1234','fulfillment','delivery','address','Calle 123','zoneId','z1',
  'timeSlot','','paymentMethod','cash','notes','',
  'total', 1, 'items', jsonb_build_array(jsonb_build_object('productId', :'prod_a', 'quantity', 2, 'choices', '["c2","c3"]'::jsonb, 'unitPrice', 1))
)) as res \gset
reset role;
do $$
declare o public.orders;
begin
  select * into o from public.orders where business_id = (select id from public.businesses where slug = 'comercio-a');
  -- (9500 - 2500 + 1500) * 2 = 17000 + envío 1500 = 18500
  assert o.subtotal = 17000, format('subtotal %s', o.subtotal);
  assert o.total = 18500, format('total %s', o.total);
  assert o.number = 1;
  assert o.zone_name = 'Centro';
end $$;

set role anon;
\set ON_ERROR_STOP off
\echo '-- se esperan 6 errores de validación:'
select public.create_order('comercio-a', jsonb_build_object('customerName','Juan','phone','1155551234','fulfillment','pickup','paymentMethod','cash',
  'items', jsonb_build_array(jsonb_build_object('productId', :'prod_a', 'quantity', 1, 'choices', '[]'::jsonb))));
select public.create_order('comercio-a', jsonb_build_object('customerName','Juan','phone','1155551234','fulfillment','pickup','paymentMethod','cash',
  'items', jsonb_build_array(jsonb_build_object('productId', :'prod_a', 'quantity', 1, 'choices', '["c1","c3","c4","c5"]'::jsonb))));
select public.create_order('comercio-a', jsonb_build_object('customerName','Juan','phone','1155551234','fulfillment','pickup','paymentMethod','cash',
  'items', jsonb_build_array(jsonb_build_object('productId', :'prod_b', 'quantity', 1, 'choices', '[]'::jsonb))));
select public.create_order('comercio-a', jsonb_build_object('customerName','Juan','phone','1155551234','fulfillment','pickup','paymentMethod','mercadopago',
  'items', jsonb_build_array(jsonb_build_object('productId', :'prod_a', 'quantity', 1, 'choices', '["c1"]'::jsonb))));
select public.create_order('comercio-a', jsonb_build_object('customerName','Juan','phone','1155551234','fulfillment','pickup','paymentMethod','cash',
  'items', jsonb_build_array(jsonb_build_object('productId', :'prod_a', 'quantity', 1, 'choices', '["c1","inventada"]'::jsonb))));
select public.create_order('comercio-b', jsonb_build_object('customerName','Ana','phone','1155550000','fulfillment','delivery','address','Calle 1','paymentMethod','cash',
  'items', jsonb_build_array(jsonb_build_object('productId', :'prod_b', 'quantity', 1, 'choices', '[]'::jsonb))));
\set ON_ERROR_STOP on

-- Anti-spam: 3 por teléfono cada 2 minutos
select public.create_order('comercio-a', jsonb_build_object('customerName','Juan','phone','1155551234','fulfillment','pickup','paymentMethod','cash',
  'items', jsonb_build_array(jsonb_build_object('productId', :'prod_a', 'quantity', 1, 'choices', '["c1"]'::jsonb)))) is not null as ok2 \gset
select public.create_order('comercio-a', jsonb_build_object('customerName','Juan','phone','1155551234','fulfillment','pickup','paymentMethod','cash',
  'items', jsonb_build_array(jsonb_build_object('productId', :'prod_a', 'quantity', 1, 'choices', '["c1"]'::jsonb)))) is not null as ok3 \gset
\set ON_ERROR_STOP off
\echo '-- se espera 1 error anti-spam:'
select public.create_order('comercio-a', jsonb_build_object('customerName','Juan','phone','1155551234','fulfillment','pickup','paymentMethod','cash',
  'items', jsonb_build_array(jsonb_build_object('productId', :'prod_a', 'quantity', 1, 'choices', '["c1"]'::jsonb))));
\set ON_ERROR_STOP on

-- Seguimiento: Premium sí, Básico no
reset role;
select tracking_token as tok_a from public.orders where number = 1 and business_id = :'biz_a' \gset
set role anon;
do $$ begin
  assert public.track_order(current_setting('t.tok', true)) is null, 'token vacío no devuelve nada';
end $$;
select (public.track_order(:'tok_a') -> 'order' ->> 'total')::int = 18500 as track_ok \gset
\if :track_ok
\else
  \echo 'FALLA: seguimiento'
  select 1/0;
\endif

-- ---- Fase 4: vencimiento, gracia, bloqueo y reactivación ----
reset role;
update public.businesses set paid_until = public.today_ar() - 3, courtesy = false where id = :'biz_b';
do $$ begin
  assert (public.get_public_store('comercio-b') ->> 'state') = 'grace', 'en gracia';
  assert jsonb_array_length(public.get_public_store('comercio-b') -> 'products') = 1, 'en gracia la tienda sigue andando';
end $$;
update public.businesses set paid_until = public.today_ar() - 6 where id = :'biz_b';
do $$ begin
  assert (public.get_public_store('comercio-b') ->> 'state') = 'suspended', 'suspendido';
  assert jsonb_array_length(public.get_public_store('comercio-b') -> 'products') = 0, 'suspendido no muestra productos';
  assert (public.get_public_store('comercio-b') -> 'business' ->> 'owner_email') is null, 'no expone datos internos';
end $$;
set role anon;
\set ON_ERROR_STOP off
\echo '-- se espera 1 error tienda no disponible:'
select public.create_order('comercio-b', jsonb_build_object('customerName','Ana','phone','1155550000','fulfillment','pickup','paymentMethod','cash',
  'items', jsonb_build_array(jsonb_build_object('productId', :'prod_b', 'quantity', 1, 'choices', '[]'::jsonb))));
\set ON_ERROR_STOP on

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select public.admin_register_payment(:'biz_b', 13000, 'transfer', 30, 'transferencia') is not null as paid \gset
reset role;
do $$ begin
  assert (public.get_public_store('comercio-b') ->> 'state') = 'active', 'se reactiva solo al registrar el pago';
  assert (select paid_until from public.businesses where slug = 'comercio-b') = public.today_ar() + 30, 'suspendido: cuenta desde hoy';
end $$;

-- Pago anticipado: se extiende desde el vencimiento anterior
update public.businesses set paid_until = public.today_ar() + 10, courtesy = false where id = :'biz_a';
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select public.admin_register_payment(:'biz_a', 29000, 'transfer', 30, '') is not null as paid2 \gset
reset role;
do $$ begin
  assert (select paid_until from public.businesses where slug = 'comercio-a') = public.today_ar() + 40, 'pagar antes no hace perder días';
end $$;

-- ---- Fase 5: un aviso repetido de Mercado Pago no extiende dos veces ----
select public.apply_membership_payment(:'biz_a', 29000, 'mercadopago', 30, 'mp', 'MP-123') is not null as mp1 \gset
select public.apply_membership_payment(:'biz_a', 29000, 'mercadopago', 30, 'mp', 'MP-123') is not null as mp2 \gset
do $$ begin
  assert (select paid_until from public.businesses where slug = 'comercio-a') = public.today_ar() + 70, 'idempotente';
  assert (select count(*) from public.membership_payments where external_id = 'MP-123') = 1;
end $$;

-- Duplicar comercio (plantilla de cliente → nuevo cliente)
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select public.admin_duplicate_business(:'biz_a', 'Copia A', 'copia-a', 'c@test.com') is not null as dup \gset
select jsonb_array_length(public.admin_list_businesses()) as n_biz \gset
reset role;
do $$ begin
  assert (select count(*) from public.products p join public.businesses b on b.id = p.business_id where b.slug = 'copia-a') = 1, 'duplica catálogo';
end $$;
\echo 'comercios en el panel:' :n_biz

-- Horarios
do $$
declare s jsonb := '{"useHours":true,"closedOn":null,"hours":{"0":{"open":true,"ranges":[{"from":"20:00","to":"01:00"}]},"1":{"open":false,"ranges":[]}}}';
begin
  -- 2026-11-29 es domingo; 2026-11-30 lunes
  assert public.is_open_now(s, '2026-11-29 21:00 America/Argentina/Buenos_Aires'), 'domingo 21 h abierto';
  assert public.is_open_now(s, '2026-11-30 00:30 America/Argentina/Buenos_Aires'), 'lunes 00:30 sigue abierto (cruza medianoche)';
  assert not public.is_open_now(s, '2026-11-30 02:00 America/Argentina/Buenos_Aires'), 'lunes 2 h cerrado';
  assert not public.is_open_now(s, '2026-11-29 19:00 America/Argentina/Buenos_Aires'), 'domingo 19 h cerrado';
  assert not public.is_open_now(s || '{"closedOn":"2026-11-29"}', '2026-11-29 21:00 America/Argentina/Buenos_Aires'), 'cerrado hoy';
end $$;


-- ---- Fase 5: pagos informados desde cualquier app ----
reset role;
update public.businesses set paid_until = public.today_ar() + 3, courtesy = false where id = :'biz_b';
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select id as rep1 from public.report_payment(:'biz_b', 26000, 2, 'Ualá', 'OP-555', '', 'pagué 2 meses') \gset
\set ON_ERROR_STOP off
\echo '-- se esperan 3 errores (informar para otro comercio, monto inválido, revisar sin ser admin):'
select public.report_payment(:'biz_a', 100, 1, 'MODO', '', '', '');
select public.report_payment(:'biz_b', 0, 1, 'MODO', '', '', '');
select public.admin_review_report(:'rep1', true, '');
\set ON_ERROR_STOP on
do $$ begin
  assert (select count(*) from public.payment_reports where status = 'pending') = 1, 'el dueño ve su pago informado';
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select status as rep_status from public.admin_review_report(:'rep1', true, 'ok') \gset
reset role;
do $$ begin
  assert (select paid_until from public.businesses where slug = 'comercio-b') = public.today_ar() + 3 + 60, 'aprobar acredita 2 meses desde el vencimiento';
  assert (select count(*) from public.membership_payments where external_id like 'report:%') = 1;
end $$;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
\set ON_ERROR_STOP off
\echo '-- se espera 1 error (revisar dos veces):'
select public.admin_review_report(:'rep1', true, '');
\set ON_ERROR_STOP on
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select id as rep2 from public.report_payment(:'biz_b', 13000, 1, 'Brubank', '', '', '') \gset
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select status as rep2_status from public.admin_review_report(:'rep2', false, 'no llegó') \gset
reset role;
do $$ begin
  assert (select status from public.payment_reports where reference = '' and app = 'Brubank') = 'rejected', 'rechazar no acredita';
  assert (select paid_until from public.businesses where slug = 'comercio-b') = public.today_ar() + 63;
end $$;

-- ---- Fase 5: Mercado Pago ----
insert into public.payment_intents (business_id, plan, months, amount, days) values (:'biz_b', 'basic', 1, 13000, 30) returning id as intent \gset
select public.mp_apply_payment(:'intent', 'PAY-1', 12000, 'ARS', 'approved') as r_low \gset
select public.mp_apply_payment(:'intent', 'PAY-1', 13000, 'USD', 'approved') as r_cur \gset
select public.mp_apply_payment(:'intent', 'PAY-2', 13000, 'ARS', 'pending') as r_pend \gset
select public.mp_apply_payment(:'intent', 'PAY-3', 13000, 'ARS', 'approved') as r_ok \gset
select public.mp_apply_payment(:'intent', 'PAY-3', 13000, 'ARS', 'approved') as r_dup \gset
select public.mp_apply_payment(gen_random_uuid(), 'PAY-4', 13000, 'ARS', 'approved') as r_none \gset
\echo 'MP:' :r_low :r_cur :r_pend :r_ok :r_dup :r_none
do $$ begin
  assert (select paid_until from public.businesses where slug = 'comercio-b') = public.today_ar() + 93, 'MP aprobado acredita una sola vez';
  assert (select count(*) from public.membership_payments where external_id = 'mp:PAY-3') = 1;
  assert (select status from public.payment_intents limit 1) = 'approved';
end $$;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
\set ON_ERROR_STOP off
\echo '-- se espera 1 error (un dueño no puede acreditar MP a mano):'
select public.mp_apply_payment(:'intent', 'PAY-9', 99999, 'ARS', 'approved');
\set ON_ERROR_STOP on
do $$ begin
  assert (select count(*) from public.payment_intents) = 0, 'A no ve intentos de B';
end $$;
reset role;

-- Feriados cargados
do $$
declare s jsonb := '{"useHours":false,"closedOn":null,"closures":[{"id":"x","date":"2026-12-25","reason":"Navidad"}]}';
begin
  assert not public.is_open_now(s, '2026-12-25 12:00 America/Argentina/Buenos_Aires'), 'feriado cargado = cerrado';
  assert public.is_open_now(s, '2026-12-26 12:00 America/Argentina/Buenos_Aires'), 'el día siguiente abre';
end $$;

\echo 'TODAS LAS PRUEBAS PASARON'

-- ===== Promociones, stock, prueba Premium y abrir fuera de horario (0008) =====
do $$
declare
  s jsonb := '{"useHours": true, "hours": {"0": {"open": false, "ranges": []}}}';
begin
  assert not public.is_open_now(s, '2026-11-29 12:00 America/Argentina/Buenos_Aires'), 'domingo sin horario: cerrado';
  assert public.is_open_now(s || '{"openOn":"2026-11-29"}', '2026-11-29 12:00 America/Argentina/Buenos_Aires'), 'abrir hoy fuera de horario';
  assert public.is_open_now(s || '{"openOn":"2026-11-29","closures":[{"date":"2026-11-29","reason":"x"}]}', '2026-11-29 12:00 America/Argentina/Buenos_Aires'), 'abrir hoy gana al feriado';
  assert not public.is_open_now(s || '{"openOn":"2026-11-29","closedOn":"2026-11-29"}', '2026-11-29 12:00 America/Argentina/Buenos_Aires'), 'cerrar hoy gana a todo';
  assert not public.is_open_now(s || '{"openOn":"2026-11-28"}', '2026-11-29 12:00 America/Argentina/Buenos_Aires'), 'abrir vale solo ese día';
end $$;

do $$
declare
  items jsonb := '[
    {"productId":"p1","quantity":3,"unitPrice":1000,"lineTotal":3000},
    {"productId":"p1","quantity":1,"unitPrice":1200,"lineTotal":1200},
    {"productId":"p2","quantity":2,"unitPrice":5000,"lineTotal":10000}]';
  promos jsonb := '{"promotions":[
    {"id":"a","name":"2x1","kind":"nxm","active":true,"buy":2,"pay":1,"percent":0,"productIds":["p1"],"categoryIds":[],"days":[],"until":""},
    {"id":"b","name":"15 off","kind":"percent","active":true,"percent":15,"productIds":[],"categoryIds":[],"days":[],"until":""},
    {"id":"c","name":"efectivo","kind":"order","active":true,"percent":10,"minSubtotal":5000,"payment":"cash","productIds":[],"categoryIds":[],"days":[],"until":""},
    {"id":"d","name":"vieja","kind":"order","active":true,"percent":50,"minSubtotal":0,"payment":"","productIds":[],"categoryIds":[],"days":[],"until":"2020-01-01"},
    {"id":"e","name":"apagada","kind":"percent","active":false,"percent":90,"productIds":[],"categoryIds":[],"days":[],"until":""}]}';
  r jsonb;
begin
  -- p1: 4 unidades, 2x1 → 2 gratis a $1000 = 2000 (mejor que 15 % de 4200 = 630). p2: 15 % de 10000 = 1500.
  -- base 14200 - 3500 = 10700; efectivo 10 % = 1070. Total descuento 4570.
  r := public.apply_promotions(promos, items, 'cash');
  assert (r ->> 'discount')::int = 4570, 'promos: descuento total ' || r::text;
  assert jsonb_array_length(r -> 'promotions') = 3, 'promos: tres aplicadas';
  r := public.apply_promotions(promos, items, 'transfer');
  assert (r ->> 'discount')::int = 3500, 'promo de efectivo no aplica con transferencia';
  r := public.apply_promotions('{"promotions":[{"id":"s","name":"2da","kind":"second","active":true,"percent":50,"productIds":[],"categoryIds":[],"days":[],"until":""}]}', items, 'cash');
  -- p1: 2 pares × 1000 × 50 % = 1000 ; p2: 1 par × 5000 × 50 % = 2500
  assert (r ->> 'discount')::int = 3500, '2da al 50 %: ' || r::text;
end $$;

-- Stock: pedido con control de stock, límite, cancelación devuelve, borrar devuelve.
do $$
declare
  v_b uuid;
  v_p uuid;
  r jsonb;
  v_left int;
  v_order uuid;
  ok boolean;
begin
  select id into v_b from public.businesses where slug = 'comercio-a';
  update public.businesses set plan = 'premium', settings = settings || '{"useHours": false, "closedOn": null, "closures": [], "openOn": null}' where id = v_b;
  insert into public.products (business_id, name, price, track_stock, stock) values (v_b, 'Torta', 1000, true, 3) returning id into v_p;
  r := public.create_order('comercio-a', jsonb_build_object('customerName','Stock','phone','1166660001','fulfillment','pickup','paymentMethod','cash',
    'items', jsonb_build_array(jsonb_build_object('productId', v_p, 'quantity', 2))));
  v_order := (r -> 'order' ->> 'id')::uuid;
  select stock into v_left from public.products where id = v_p;
  assert v_left = 1, 'stock baja a 1';
  assert (r -> 'order' -> 'items' -> 0 ->> 'stocked')::boolean, 'item marcado como descontado';
  begin
    perform public.create_order('comercio-a', jsonb_build_object('customerName','Stock','phone','1166660002','fulfillment','pickup','paymentMethod','cash',
      'items', jsonb_build_array(jsonb_build_object('productId', v_p, 'quantity', 2))));
    ok := false;
  exception when others then ok := sqlerrm like 'Quedan 1 de "Torta"%';
  end;
  assert ok, 'no vende más de lo que hay';
  update public.orders set status = 'cancelled' where id = v_order;
  select stock into v_left from public.products where id = v_p;
  assert v_left = 3, 'cancelar devuelve el stock';
  update public.orders set status = 'new' where id = v_order;
  select stock into v_left from public.products where id = v_p;
  assert v_left = 1, 'reactivar vuelve a descontar';
  delete from public.orders where id = v_order;
  select stock into v_left from public.products where id = v_p;
  assert v_left = 3, 'borrar un pedido sin entregar devuelve el stock';
  -- Sin Premium no hay control de stock ni promos.
  update public.businesses set plan = 'basic', premium_until = null,
    settings = settings || '{"promotions":[{"id":"x","name":"todo 50","kind":"order","active":true,"percent":50,"minSubtotal":0,"payment":"","productIds":[],"categoryIds":[],"days":[],"until":""}]}' where id = v_b;
  r := public.create_order('comercio-a', jsonb_build_object('customerName','Stock','phone','1166660003','fulfillment','pickup','paymentMethod','cash',
    'items', jsonb_build_array(jsonb_build_object('productId', v_p, 'quantity', 5))));
  assert (r -> 'order' ->> 'discount')::int = 0 and (r ->> 'premium')::boolean = false, 'básico: sin promos';
  select stock into v_left from public.products where id = v_p;
  assert v_left = 3, 'básico: no descuenta stock';
  -- En prueba Premium sí.
  update public.businesses set premium_until = public.today_ar() where id = v_b;
  r := public.create_order('comercio-a', jsonb_build_object('customerName','Stock','phone','1166660004','fulfillment','pickup','paymentMethod','cash',
    'items', jsonb_build_array(jsonb_build_object('productId', v_p, 'quantity', 2))));
  assert (r -> 'order' ->> 'discount')::int = 1000 and (r -> 'order' ->> 'total')::int = 1000, 'prueba: aplica promo ' || (r -> 'order')::text;
  assert (r ->> 'premium')::boolean, 'prueba: cuenta como Premium';
end $$;

do $$
declare b public.businesses;
begin
  insert into public.businesses (slug, name, plan, paid_until) values ('nuevo-basico', 'Nuevo', 'basic', public.today_ar() + 30) returning * into b;
  assert b.premium_until = public.today_ar() + 6, 'alta básica: 7 días de prueba Premium';
  insert into public.businesses (slug, name, plan, paid_until) values ('nuevo-premium', 'Nuevo P', 'premium', public.today_ar() + 30) returning * into b;
  assert b.premium_until is null, 'alta premium: sin prueba';
end $$;
select 'PRUEBAS 0008 PASARON';

-- Retención: la limpieza borra pedidos de más de 30 días sin devolver stock.
do $$
declare
  v_b uuid;
  v_p uuid;
  v_n int;
  v_left int;
begin
  select id into v_b from public.businesses where slug = 'comercio-a';
  insert into public.products (business_id, name, price, track_stock, stock) values (v_b, 'Viejo', 100, true, 5) returning id into v_p;
  insert into public.orders (business_id, number, customer_name, phone, fulfillment, payment_method, items, subtotal, total, created_at)
  values (v_b, 9001, 'Viejo', '111', 'pickup', 'cash', jsonb_build_array(jsonb_build_object('productId', v_p, 'quantity', 2, 'stocked', true)), 200, 200, now() - interval '31 days');
  v_n := public.purge_old_orders(30);
  assert v_n >= 1, 'borra los pedidos viejos';
  assert not exists (select 1 from public.orders where number = 9001 and business_id = v_b), 'el pedido viejo ya no está';
  select stock into v_left from public.products where id = v_p;
  assert v_left = 5, 'la limpieza no toca el stock';
  assert exists (select 1 from public.orders where business_id = v_b), 'los pedidos recientes quedan';
end $$;

-- Turnos
do $$
declare
  v_b uuid;
  v_s uuid;
  r jsonb;
  v_day date := public.today_ar() + 2;
  ok boolean;
  v_busy jsonb;
begin
  insert into public.businesses (slug, name, plan, paid_until, whatsapp, settings)
  select 'barberia-test', 'Barbería', 'basic', public.today_ar() + 30, '5491100000000',
    settings || jsonb_build_object('useHours', true, 'closures', '[]'::jsonb, 'closedOn', null,
      'booking', jsonb_build_object('enabled', true, 'stepMin', 30, 'capacity', 1, 'daysAhead', 14, 'minNoticeMin', 60),
      'hours', (select jsonb_object_agg(d::text, jsonb_build_object('open', true, 'ranges', jsonb_build_array(jsonb_build_object('from', '10:00', 'to', '19:00')))) from generate_series(0, 6) d),
      'delivery', jsonb_build_object('enabled', false, 'pickup', false, 'fee', 0, 'zones', '[]'::jsonb, 'minOrder', 0))
  from public.businesses where slug = 'comercio-a'
  returning id into v_b;
  insert into public.products (business_id, name, price, duration_min) values (v_b, 'Corte', 8000, 45) returning id into v_s;
  r := public.create_order('barberia-test', jsonb_build_object('customerName','Lucas','phone','1177770001','paymentMethod','cash',
    'items', jsonb_build_array(jsonb_build_object('productId', v_s, 'quantity', 1)),
    'appointment', jsonb_build_object('date', v_day, 'time', '15:00')));
  assert (r -> 'order' ->> 'appointment_min')::int = 45, 'el turno dura lo que el servicio';
  assert r -> 'order' ->> 'fulfillment' = 'pickup', 'el turno es en el local';
  begin
    perform public.create_order('barberia-test', jsonb_build_object('customerName','Otro','phone','1177770002','paymentMethod','cash',
      'items', jsonb_build_array(jsonb_build_object('productId', v_s, 'quantity', 1)),
      'appointment', jsonb_build_object('date', v_day, 'time', '15:30')));
    ok := false;
  exception when others then ok := sqlerrm like 'Ese horario ya no está disponible%';
  end;
  assert ok, 'no se pisan dos turnos';
  r := public.create_order('barberia-test', jsonb_build_object('customerName','Otro','phone','1177770002','paymentMethod','cash',
    'items', jsonb_build_array(jsonb_build_object('productId', v_s, 'quantity', 1)),
    'appointment', jsonb_build_object('date', v_day, 'time', '16:00')));
  assert r -> 'order' ->> 'appointment_at' is not null, 'el siguiente horario libre se puede reservar';
  begin
    perform public.create_order('barberia-test', jsonb_build_object('customerName','Tarde','phone','1177770003','paymentMethod','cash',
      'items', jsonb_build_array(jsonb_build_object('productId', v_s, 'quantity', 1)),
      'appointment', jsonb_build_object('date', v_day, 'time', '18:30')));
    ok := false;
  exception when others then ok := sqlerrm like 'Ese horario está fuera%';
  end;
  assert ok, 'el turno tiene que terminar dentro del horario';
  begin
    perform public.create_order('barberia-test', jsonb_build_object('customerName','Lejos','phone','1177770004','paymentMethod','cash',
      'items', jsonb_build_array(jsonb_build_object('productId', v_s, 'quantity', 1)),
      'appointment', jsonb_build_object('date', public.today_ar() + 30, 'time', '15:00')));
    ok := false;
  exception when others then ok := sqlerrm like 'Ese día no se puede reservar%';
  end;
  assert ok, 'no se reserva más allá de los días permitidos';
  v_busy := public.booking_busy('barberia-test', now(), now() + interval '14 days');
  assert jsonb_array_length(v_busy) = 2 and not (v_busy -> 0 ? 'customer_name'), 'booking_busy muestra solo horarios';
  -- Capacidad 2: dos personas a la misma hora
  update public.businesses set settings = jsonb_set(settings, '{booking,capacity}', '2') where id = v_b;
  r := public.create_order('barberia-test', jsonb_build_object('customerName','Doble','phone','1177770005','paymentMethod','cash',
    'items', jsonb_build_array(jsonb_build_object('productId', v_s, 'quantity', 1)),
    'appointment', jsonb_build_object('date', v_day, 'time', '15:00')));
  assert r -> 'order' ->> 'appointment_at' is not null, 'con 2 lugares se toman 2 turnos a la misma hora';
end $$;
select 'PRUEBAS 0009-0010 PASARON';

-- 0011: pedidos sin teléfono, turnos con teléfono, seguimiento con dirección
do $$
declare
  v_b uuid;
  v_p uuid;
  r jsonb;
  t jsonb;
  ok boolean;
begin
  insert into public.businesses (slug, name, plan, paid_until, premium_until, whatsapp, address, settings)
  select 'sin-telefono', 'Sin teléfono', 'premium', public.today_ar() + 30, public.today_ar() + 30, '5491100000000', 'Mitre 10',
    settings || jsonb_build_object('useHours', false, 'closures', '[]'::jsonb, 'closedOn', null, 'booking', jsonb_build_object('enabled', false),
      'transferAlias', 'mi.alias', 'paymentMethods', jsonb_build_object('cash', true, 'transfer', true),
      'delivery', jsonb_build_object('enabled', false, 'pickup', true, 'fee', 0, 'zones', '[]'::jsonb, 'minOrder', 0))
  from public.businesses where slug = 'comercio-a'
  returning id into v_b;
  insert into public.products (business_id, name, price) values (v_b, 'Pancho', 3000) returning id into v_p;
  r := public.create_order('sin-telefono', jsonb_build_object('customerName','Ana','phone','','fulfillment','pickup','paymentMethod','transfer',
    'items', jsonb_build_array(jsonb_build_object('productId', v_p, 'quantity', 1))));
  assert r -> 'order' ->> 'phone' = '', 'un pedido se puede hacer sin teléfono';
  t := public.track_order(r -> 'order' ->> 'tracking_token');
  assert t ->> 'address' = 'Mitre 10' and t ->> 'transfer_alias' = 'mi.alias', 'el seguimiento trae la dirección y el alias';
  begin
    perform public.create_order('sin-telefono', jsonb_build_object('customerName','Ana','phone','123','fulfillment','pickup','paymentMethod','cash',
      'items', jsonb_build_array(jsonb_build_object('productId', v_p, 'quantity', 1))));
    ok := false;
  exception when others then ok := sqlerrm like 'Escribí un teléfono válido%';
  end;
  assert ok, 'un teléfono incompleto se rechaza';
  begin
    perform public.create_order('barberia-test', jsonb_build_object('customerName','Sin tel','phone','','paymentMethod','cash',
      'items', jsonb_build_array(jsonb_build_object('productId', (select id from public.products where name = 'Corte' limit 1), 'quantity', 1)),
      'appointment', jsonb_build_object('date', public.today_ar() + 2, 'time', '11:00')));
    ok := false;
  exception when others then ok := sqlerrm like 'Escribí un teléfono válido%';
  end;
  assert ok, 'los turnos piden teléfono';
end $$;
select 'PRUEBAS 0011 PASARON';
