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
