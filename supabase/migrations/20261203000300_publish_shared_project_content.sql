-- Publish shared project data (und) together with all localized revisions.
-- Existing publication history and admin authorization are preserved.

create or replace function public.set_project_publication(
  p_project_key text,
  p_is_published boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity_id uuid;
  v_unit record;
  v_changed integer := 0;
begin
  if not (select private.is_active_admin()) then
    raise exception using errcode = '42501', message = 'ACCESS_DENIED';
  end if;

  if p_project_key is null or length(pg_catalog.btrim(p_project_key)) = 0
    or p_is_published is null then
    raise exception using errcode = '22023', message = 'INVALID_INPUT';
  end if;

  select id into v_entity_id
  from public.content_entities
  where entity_type = 'project'
    and entity_key = p_project_key
  for update;

  if v_entity_id is null then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND';
  end if;

  if exists (
    select 1
    from public.content_entities
    where id = v_entity_id and archived_at is not null
  ) then
    raise exception using errcode = '22023', message = 'PROJECT_ARCHIVED';
  end if;

  if p_is_published and exists (
    select 1
    from (values ('en'), ('fa'), ('ar'), ('und')) as required(locale_code)
    where not exists (
      select 1
      from public.publication_units pu
      where pu.entity_id = v_entity_id
        and pu.locale_code = required.locale_code
        and pu.draft_revision_id is not null
    )
  ) then
    raise exception using errcode = '22023', message = 'INCOMPLETE_LOCALE_DRAFTS';
  end if;

  for v_unit in
    select id, locale_code, draft_revision_id, published_revision_id
    from public.publication_units
    where entity_id = v_entity_id
      and locale_code in ('en', 'fa', 'ar', 'und')
    order by locale_code
    for update
  loop
    if p_is_published
      and v_unit.published_revision_id is distinct from v_unit.draft_revision_id then
      update public.publication_units
      set published_revision_id = v_unit.draft_revision_id
      where id = v_unit.id;

      insert into public.publish_events (
        publication_unit_id,
        old_revision_id,
        new_revision_id,
        actor_id,
        action
      )
      values (
        v_unit.id,
        v_unit.published_revision_id,
        v_unit.draft_revision_id,
        (select auth.uid()),
        'publish'
      );

      v_changed := v_changed + 1;
    elsif not p_is_published and v_unit.published_revision_id is not null then
      update public.publication_units
      set published_revision_id = null
      where id = v_unit.id;

      insert into public.publish_events (
        publication_unit_id,
        old_revision_id,
        new_revision_id,
        actor_id,
        action
      )
      values (
        v_unit.id,
        v_unit.published_revision_id,
        null,
        (select auth.uid()),
        'unpublish'
      );

      v_changed := v_changed + 1;
    end if;
  end loop;

  return pg_catalog.jsonb_build_object(
    'project_id', p_project_key,
    'is_published', p_is_published,
    'changed_locales', v_changed
  );
end;
$$;

revoke all on function public.set_project_publication(text, boolean)
  from public, anon, authenticated;

grant execute on function public.set_project_publication(text, boolean)
  to authenticated;
