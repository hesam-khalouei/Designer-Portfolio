-- Save both AI-translated locale drafts atomically.
-- Existing published revisions and publication history remain untouched.

create or replace function public.save_translated_project_drafts(
  p_project_key text,
  p_source_locale text,
  p_first_target_locale text,
  p_first_expected_revision integer,
  p_first_payload jsonb,
  p_second_target_locale text,
  p_second_expected_revision integer,
  p_second_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity_id uuid;
  v_shared_revision uuid;
  v_unit record;
  v_current_revision integer;
  v_expected_revision integer;
  v_next_revision integer;
  v_new_revision_id uuid;
  v_first_revision integer;
  v_second_revision integer;
begin
  if not (select private.is_active_admin()) then
    raise exception using errcode = '42501', message = 'ACCESS_DENIED';
  end if;

  if p_project_key is null
    or pg_catalog.length(pg_catalog.btrim(p_project_key)) = 0
    or p_source_locale is null
    or p_source_locale not in ('en', 'fa', 'ar')
    or p_first_target_locale is null
    or p_first_target_locale not in ('en', 'fa', 'ar')
    or p_second_target_locale is null
    or p_second_target_locale not in ('en', 'fa', 'ar')
    or p_first_target_locale = p_second_target_locale
    or p_first_target_locale = p_source_locale
    or p_second_target_locale = p_source_locale
    or p_first_payload is null
    or pg_catalog.jsonb_typeof(p_first_payload) <> 'object'
    or p_second_payload is null
    or pg_catalog.jsonb_typeof(p_second_payload) <> 'object'
    or (p_first_expected_revision is not null and p_first_expected_revision < 1)
    or (p_second_expected_revision is not null and p_second_expected_revision < 1)
  then
    raise exception using errcode = '22023', message = 'INVALID_TRANSLATION_INPUT';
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

  select pu.draft_revision_id into v_shared_revision
  from public.publication_units pu
  where pu.entity_id = v_entity_id
    and pu.locale_code = 'und';

  if v_shared_revision is null then
    raise exception using errcode = 'P0002', message = 'SHARED_DRAFT_NOT_FOUND';
  end if;

  insert into public.publication_units (entity_id, locale_code)
  values
    (v_entity_id, p_first_target_locale),
    (v_entity_id, p_second_target_locale)
  on conflict (entity_id, locale_code) do nothing;

  -- Lock both destination units in a deterministic order.
  for v_unit in
    select pu.id, pu.locale_code, pu.draft_revision_id
    from public.publication_units pu
    where pu.entity_id = v_entity_id
      and pu.locale_code in (p_first_target_locale, p_second_target_locale)
    order by pu.locale_code
    for update
  loop
    select cr.revision_number into v_current_revision
    from public.content_revisions cr
    where cr.id = v_unit.draft_revision_id
      and cr.publication_unit_id = v_unit.id;

    if v_unit.locale_code = p_first_target_locale then
      v_expected_revision := p_first_expected_revision;
    else
      v_expected_revision := p_second_expected_revision;
    end if;

    if v_current_revision is distinct from v_expected_revision then
      raise exception using errcode = 'P0001', message = 'REVISION_CONFLICT';
    end if;

    v_next_revision := coalesce(v_current_revision, 0) + 1;

    insert into public.content_revisions (
      publication_unit_id, revision_number, schema_version, payload, created_by
    )
    values (
      v_unit.id,
      v_next_revision,
      1,
      case
        when v_unit.locale_code = p_first_target_locale then p_first_payload
        else p_second_payload
      end,
      (select auth.uid())
    )
    returning id into v_new_revision_id;

    update public.publication_units
    set draft_revision_id = v_new_revision_id
    where id = v_unit.id;

    if v_unit.locale_code = p_first_target_locale then
      v_first_revision := v_next_revision;
    else
      v_second_revision := v_next_revision;
    end if;
  end loop;

  return pg_catalog.jsonb_build_object(
    'project_id', p_project_key,
    'source_locale', p_source_locale,
    'first_target_locale', p_first_target_locale,
    'first_revision', v_first_revision,
    'second_target_locale', p_second_target_locale,
    'second_revision', v_second_revision
  );
end;
$$;

alter function public.save_translated_project_drafts(
  text, text, text, integer, jsonb, text, integer, jsonb
) owner to postgres;

revoke all on function public.save_translated_project_drafts(
  text, text, text, integer, jsonb, text, integer, jsonb
) from public, anon, authenticated;

grant execute on function public.save_translated_project_drafts(
  text, text, text, integer, jsonb, text, integer, jsonb
) to authenticated;
