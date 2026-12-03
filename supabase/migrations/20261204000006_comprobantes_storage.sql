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
