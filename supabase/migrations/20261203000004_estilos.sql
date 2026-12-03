-- Marca Geskko, email de contacto y biblioteca de estilos guardados por el administrador.
alter table public.platform_settings add column if not exists contact_email text not null default '';
alter table public.platform_settings add column if not exists style_presets jsonb not null default '{"custom": [], "names": {}}';
alter table public.platform_settings alter column brand_name set default 'Geskko';
update public.platform_settings set brand_name = 'Geskko' where id = 1 and brand_name = 'TuMarca';
