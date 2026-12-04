-- Project administration: publication lifecycle and safe archival.
-- Historical revisions and publication events remain immutable and preserved.

alter table public.content_entities
  add column archived_at timestamptz;

create index content_entities_active_projects_idx
  on public.content_entities (sort_order, entity_key)
  where entity_type = 'project' and archived_at is null;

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

  if p_is_published and not exists (
    select 1
    from public.publication_units
    where entity_id = v_entity_id
      and locale_code in ('en', 'fa', 'ar')
      and draft_revision_id is not null
  ) then
    raise exception using errcode = 'P0002', message = 'NO_PUBLISHABLE_DRAFTS';
  end if;

  if p_is_published and exists (
    select 1
    from public.publication_units
    where entity_id = v_entity_id
      and locale_code in ('en', 'fa', 'ar')
      and draft_revision_id is null
  ) then
    raise exception using errcode = '22023', message = 'INCOMPLETE_LOCALE_DRAFTS';
  end if;

  for v_unit in
    select id, locale_code, draft_revision_id, published_revision_id
    from public.publication_units
    where entity_id = v_entity_id
      and locale_code in ('en', 'fa', 'ar')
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

create or replace function public.archive_project(
  p_project_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity_id uuid;
  v_unit record;
  v_unpublished integer := 0;
begin
  if not (select private.is_active_admin()) then
    raise exception using errcode = '42501', message = 'ACCESS_DENIED';
  end if;

  if p_project_key is null or length(pg_catalog.btrim(p_project_key)) = 0 then
    raise exception using errcode = '22023', message = 'INVALID_PROJECT_KEY';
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
    raise exception using errcode = '22023', message = 'PROJECT_ALREADY_ARCHIVED';
  end if;

  for v_unit in
    select id, published_revision_id
    from public.publication_units
    where entity_id = v_entity_id
      and published_revision_id is not null
    order by locale_code
    for update
  loop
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

    v_unpublished := v_unpublished + 1;
  end loop;

  update public.content_entities
  set archived_at = pg_catalog.now()
  where id = v_entity_id;

  return pg_catalog.jsonb_build_object(
    'project_id', p_project_key,
    'archived', true,
    'unpublished_locales', v_unpublished
  );
end;
$$;

alter function public.set_project_publication(text, boolean) owner to postgres;
alter function public.archive_project(text) owner to postgres;

revoke all on function public.set_project_publication(text, boolean)
  from public, anon, authenticated;
revoke all on function public.archive_project(text)
  from public, anon, authenticated;

grant execute on function public.set_project_publication(text, boolean)
  to authenticated;
grant execute on function public.archive_project(text)
  to authenticated;

-- Archived projects are never exposed through the public read model.
create or replace function public.read_published_portfolio_content()
returns table (
  entity_id uuid,
  entity_type text,
  entity_key text,
  sort_order integer,
  locale_code text,
  schema_version integer,
  payload jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    e.id,
    e.entity_type,
    e.entity_key,
    e.sort_order,
    pu.locale_code,
    cr.schema_version,
    cr.payload
  from public.content_entities e
  join public.publication_units pu
    on pu.entity_id = e.id
  join public.content_revisions cr
    on cr.id = pu.published_revision_id
    and cr.publication_unit_id = pu.id
  where pu.published_revision_id is not null
    and (e.entity_type <> 'project' or e.archived_at is null);
$$;

alter function public.read_published_portfolio_content() owner to postgres;

revoke all on function public.read_published_portfolio_content()
  from public, anon, authenticated;
grant execute on function public.read_published_portfolio_content()
  to anon, authenticated;
