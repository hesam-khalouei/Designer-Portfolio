-- Migration 5: Independent, atomic Homepage Hero CMS.
-- All writes are restricted to active administrators through SECURITY DEFINER RPCs.

alter table public.content_entities
  drop constraint if exists content_entities_entity_type_check;

alter table public.content_entities
  add constraint content_entities_entity_type_check
  check (entity_type in (
    'profile', 'summary', 'project', 'experience',
    'metric', 'capability', 'service', 'certification',
    'home_section'
  ));

create or replace function public.create_home_section_draft(
  p_initial_locale text,
  p_shared_payload jsonb,
  p_localized_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity_id uuid;
  v_shared_unit_id uuid;
  v_locale_unit_id uuid;
  v_shared_revision_id uuid;
  v_locale_revision_id uuid;
begin
  if not (select private.is_active_admin()) then
    raise exception using errcode = '42501', message = 'ACCESS_DENIED';
  end if;

  if p_initial_locale is null or p_initial_locale not in ('en', 'fa', 'ar') then
    raise exception using errcode = '22023', message = 'INVALID_LOCALE';
  end if;

  if p_shared_payload is null
    or pg_catalog.jsonb_typeof(p_shared_payload) <> 'object'
    or p_localized_payload is null
    or pg_catalog.jsonb_typeof(p_localized_payload) <> 'object' then
    raise exception using errcode = '22023', message = 'INVALID_PAYLOAD';
  end if;

  if coalesce(p_shared_payload ->> 'imageUrl', '') <> ''
    and coalesce(p_shared_payload ->> 'imageUrl', '') !~ '^https://[^[:space:]]+$' then
    raise exception using errcode = '22023', message = 'INVALID_SHARED_HERO_DATA';
  end if;

  insert into public.content_entities (entity_type, entity_key, sort_order)
  values ('home_section', 'hero', 0)
  returning id into v_entity_id;

  insert into public.publication_units (entity_id, locale_code)
  values (v_entity_id, 'und')
  returning id into v_shared_unit_id;

  insert into public.content_revisions (
    publication_unit_id, revision_number, schema_version, payload, created_by
  )
  values (v_shared_unit_id, 1, 1, p_shared_payload, (select auth.uid()))
  returning id into v_shared_revision_id;

  update public.publication_units
  set draft_revision_id = v_shared_revision_id
  where id = v_shared_unit_id;

  insert into public.publication_units (entity_id, locale_code)
  values (v_entity_id, p_initial_locale)
  returning id into v_locale_unit_id;

  insert into public.content_revisions (
    publication_unit_id, revision_number, schema_version, payload, created_by
  )
  values (v_locale_unit_id, 1, 1, p_localized_payload, (select auth.uid()))
  returning id into v_locale_revision_id;

  update public.publication_units
  set draft_revision_id = v_locale_revision_id
  where id = v_locale_unit_id;

  return pg_catalog.jsonb_build_object(
    'section_key', 'hero',
    'locale', p_initial_locale,
    'shared_revision', 1,
    'revision', 1
  );
end;
$$;

create or replace function public.save_home_section_draft(
  p_section_key text,
  p_locale text,
  p_expected_revision integer,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity_id uuid;
  v_unit_id uuid;
  v_current_revision integer;
  v_next_revision integer;
  v_new_revision_id uuid;
  v_shared_revision integer;
begin
  if not (select private.is_active_admin()) then
    raise exception using errcode = '42501', message = 'ACCESS_DENIED';
  end if;

  if p_section_key is null or p_section_key <> 'hero' then
    raise exception using errcode = '22023', message = 'INVALID_SECTION_KEY';
  end if;

  if p_locale is null or p_locale not in ('en', 'fa', 'ar', 'und') then
    raise exception using errcode = '22023', message = 'INVALID_LOCALE';
  end if;

  if p_expected_revision is not null and p_expected_revision < 1 then
    raise exception using errcode = '22023', message = 'INVALID_EXPECTED_REVISION';
  end if;

  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = '22023', message = 'INVALID_PAYLOAD';
  end if;

  if p_locale = 'und' and (
    coalesce(p_payload ->> 'imageUrl', '') <> ''
    and coalesce(p_payload ->> 'imageUrl', '') !~ '^https://[^[:space:]]+$'
  ) then
    raise exception using errcode = '22023', message = 'INVALID_SHARED_HERO_DATA';
  end if;

  select id into v_entity_id
  from public.content_entities
  where entity_type = 'home_section'
    and entity_key = p_section_key
    and archived_at is null
  for update;

  if v_entity_id is null then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND_OR_ARCHIVED';
  end if;

  select cr.revision_number into v_shared_revision
  from public.publication_units pu
  join public.content_revisions cr
    on cr.id = pu.draft_revision_id
    and cr.publication_unit_id = pu.id
  where pu.entity_id = v_entity_id
    and pu.locale_code = 'und';

  if p_locale <> 'und' and v_shared_revision is null then
    raise exception using errcode = 'P0002', message = 'SHARED_DRAFT_NOT_FOUND';
  end if;

  insert into public.publication_units (entity_id, locale_code)
  values (v_entity_id, p_locale)
  on conflict (entity_id, locale_code) do nothing;

  select id into v_unit_id
  from public.publication_units
  where entity_id = v_entity_id
    and locale_code = p_locale
  for update;

  select cr.revision_number into v_current_revision
  from public.content_revisions cr
  join public.publication_units pu
    on pu.draft_revision_id = cr.id
    and cr.publication_unit_id = pu.id
  where pu.id = v_unit_id;

  if v_current_revision is distinct from p_expected_revision then
    raise exception using errcode = 'P0001', message = 'REVISION_CONFLICT';
  end if;

  v_next_revision := coalesce(v_current_revision, 0) + 1;

  insert into public.content_revisions (
    publication_unit_id, revision_number, schema_version, payload, created_by
  )
  values (v_unit_id, v_next_revision, 1, p_payload, (select auth.uid()))
  returning id into v_new_revision_id;

  update public.publication_units
  set draft_revision_id = v_new_revision_id
  where id = v_unit_id;

  if p_locale = 'und' then
    v_shared_revision := v_next_revision;
  end if;

  return pg_catalog.jsonb_build_object(
    'section_key', p_section_key,
    'locale', p_locale,
    'shared_revision', v_shared_revision,
    'revision', v_next_revision
  );
end;
$$;

create or replace function public.set_home_section_publication(
  p_section_key text,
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

  if p_section_key is null or p_section_key <> 'hero'
    or p_is_published is null then
    raise exception using errcode = '22023', message = 'INVALID_INPUT';
  end if;

  select id into v_entity_id
  from public.content_entities
  where entity_type = 'home_section'
    and entity_key = p_section_key
    and archived_at is null
  for update;

  if v_entity_id is null then
    raise exception using errcode = 'P0002', message = 'NOT_FOUND_OR_ARCHIVED';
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

  if p_is_published and exists (
    select 1
    from public.publication_units pu
    join public.content_revisions cr
      on cr.id = pu.draft_revision_id
      and cr.publication_unit_id = pu.id
    where pu.entity_id = v_entity_id
      and pu.locale_code in ('en', 'fa', 'ar')
      and (
        pg_catalog.jsonb_typeof(cr.payload) <> 'object'
        or pg_catalog.length(pg_catalog.btrim(coalesce(cr.payload ->> 'headline', ''))) = 0
        or pg_catalog.length(pg_catalog.btrim(coalesce(cr.payload ->> 'description', ''))) = 0
        or pg_catalog.length(pg_catalog.btrim(coalesce(cr.payload ->> 'primaryCtaLabel', ''))) = 0
        or pg_catalog.length(pg_catalog.btrim(coalesce(cr.payload ->> 'secondaryCtaLabel', ''))) = 0
        or not coalesce((
          cr.payload ->> 'primaryCtaLink' ~ '^#[A-Za-z][A-Za-z0-9_-]{0,63}$'
          or (left(cr.payload ->> 'primaryCtaLink', 1) = '/'
            and left(cr.payload ->> 'primaryCtaLink', 2) <> '//'
            and cr.payload ->> 'primaryCtaLink' !~ '[[:space:]]')
          or cr.payload ->> 'primaryCtaLink' ~ '^https://[^[:space:]]+$'
          or cr.payload ->> 'primaryCtaLink' ~ '^mailto:[^[:space:]]+$'
          or cr.payload ->> 'primaryCtaLink' ~ '^tel:\\+?[0-9][0-9(). -]*$'
        ), false)
        or not coalesce((
          cr.payload ->> 'secondaryCtaLink' ~ '^#[A-Za-z][A-Za-z0-9_-]{0,63}$'
          or (left(cr.payload ->> 'secondaryCtaLink', 1) = '/'
            and left(cr.payload ->> 'secondaryCtaLink', 2) <> '//'
            and cr.payload ->> 'secondaryCtaLink' !~ '[[:space:]]')
          or cr.payload ->> 'secondaryCtaLink' ~ '^https://[^[:space:]]+$'
          or cr.payload ->> 'secondaryCtaLink' ~ '^mailto:[^[:space:]]+$'
          or cr.payload ->> 'secondaryCtaLink' ~ '^tel:\\+?[0-9][0-9(). -]*$'
        ), false)
      )
  ) then
    raise exception using errcode = '22023', message = 'INVALID_OR_INCOMPLETE_HERO_CONTENT';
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
        publication_unit_id, old_revision_id, new_revision_id, actor_id, action
      )
      values (
        v_unit.id, v_unit.published_revision_id, v_unit.draft_revision_id,
        (select auth.uid()), 'publish'
      );

      v_changed := v_changed + 1;
    elsif not p_is_published and v_unit.published_revision_id is not null then
      update public.publication_units
      set published_revision_id = null
      where id = v_unit.id;

      insert into public.publish_events (
        publication_unit_id, old_revision_id, new_revision_id, actor_id, action
      )
      values (
        v_unit.id, v_unit.published_revision_id, null,
        (select auth.uid()), 'unpublish'
      );

      v_changed := v_changed + 1;
    end if;
  end loop;

  return pg_catalog.jsonb_build_object(
    'section_key', p_section_key,
    'is_published', p_is_published,
    'changed_locales', v_changed
  );
end;
$$;

alter function public.create_home_section_draft(text, jsonb, jsonb) owner to postgres;
alter function public.save_home_section_draft(text, text, integer, jsonb) owner to postgres;
alter function public.set_home_section_publication(text, boolean) owner to postgres;

revoke all on function public.create_home_section_draft(text, jsonb, jsonb)
  from public, anon, authenticated;
revoke all on function public.save_home_section_draft(text, text, integer, jsonb)
  from public, anon, authenticated;
revoke all on function public.set_home_section_publication(text, boolean)
  from public, anon, authenticated;

grant execute on function public.create_home_section_draft(text, jsonb, jsonb)
  to authenticated;
grant execute on function public.save_home_section_draft(text, text, integer, jsonb)
  to authenticated;
grant execute on function public.set_home_section_publication(text, boolean)
  to authenticated;
