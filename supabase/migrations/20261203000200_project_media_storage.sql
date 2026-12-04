-- Private upload permissions for portfolio project media.
-- Public bucket URLs allow the portfolio website to display uploaded images.
-- Only authenticated active admins can upload, update or delete objects.

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'portfolio-project-media',
  'portfolio-project-media',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
set
  public = true,
  file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

create policy project_media_admin_insert
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'portfolio-project-media'
  and (select private.is_active_admin())
);

create policy project_media_admin_update
on storage.objects
for update
to authenticated
using (
  bucket_id = 'portfolio-project-media'
  and (select private.is_active_admin())
)
with check (
  bucket_id = 'portfolio-project-media'
  and (select private.is_active_admin())
);

create policy project_media_admin_delete
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'portfolio-project-media'
  and (select private.is_active_admin())
);
