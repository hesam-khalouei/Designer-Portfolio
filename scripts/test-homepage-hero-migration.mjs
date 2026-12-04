import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const path = new URL("../supabase/migrations/20261204000500_homepage_hero_cms.sql", import.meta.url);
const sql = readFileSync(path, "utf8");

let passed = 0;
function testCase(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}
function definition(name) {
  const start = sql.indexOf(`create or replace function public.${name}(`);
  assert.ok(start >= 0, `${name} must exist`);
  const end = sql.indexOf("$$;", start);
  assert.ok(end > start, `${name} must terminate`);
  return sql.slice(start, end + 3);
}

const create = definition("create_home_section_draft");
const save = definition("save_home_section_draft");
const publish = definition("set_home_section_publication");

testCase("adds homepage section entity type without removing existing types", () => {
  assert.match(sql, /add constraint content_entities_entity_type_check/i);
  for (const type of ["profile", "summary", "project", "experience", "metric", "capability", "service", "certification", "home_section"]) {
    assert.match(sql, new RegExp(`'${type}'`, "i"));
  }
});

testCase("defines exactly three homepage CMS RPC functions", () => {
  const definitions = sql.match(/create or replace function public\.(?:create_home_section_draft|save_home_section_draft|set_home_section_publication)\(/gi) ?? [];
  assert.equal(definitions.length, 3);
});

testCase("all RPCs require active admin and hardened SECURITY DEFINER settings", () => {
  for (const body of [create, save, publish]) {
    assert.match(body, /private\.is_active_admin\(\)/i);
    assert.match(body, /ACCESS_DENIED/i);
    assert.match(body, /security definer/i);
    assert.match(body, /set search_path = ''/i);
  }
});

testCase("creation atomically creates stable hero entity and shared and locale revisions", () => {
  assert.match(create, /values \('home_section', 'hero', 0\)/i);
  assert.match(create, /values \(v_entity_id, 'und'\)/i);
  assert.match(create, /values \(v_shared_unit_id, 1, 1, p_shared_payload/i);
  assert.match(create, /values \(v_entity_id, p_initial_locale\)/i);
  assert.match(create, /values \(v_locale_unit_id, 1, 1, p_localized_payload/i);
  assert.match(create, /set draft_revision_id = v_shared_revision_id/i);
  assert.match(create, /set draft_revision_id = v_locale_revision_id/i);
});

testCase("shared hero payload validates optional HTTPS image URL", () => {
  for (const body of [create, save]) {
    assert.match(body, /imageUrl/i);
    assert.match(body, /INVALID_SHARED_HERO_DATA/i);
    assert.ok(body.includes("'^https://[^[:space:]]+$'"));
    assert.doesNotMatch(body, /imageMode/);
  }
});

testCase("create and save validate HTTPS image URLs and save rejects archived sections", () => {
  for (const body of [create, save]) {
    assert.ok(body.includes("'^https://[^[:space:]]+$'"), "Hero image URLs must require HTTPS when supplied");
  }
  assert.match(save, /archived_at is null/i);
  assert.match(save, /NOT_FOUND_OR_ARCHIVED/i);
});

testCase("draft save validates locale, payload and optimistic revision", () => {
  assert.match(save, /p_locale not in \('en', 'fa', 'ar', 'und'\)/i);
  assert.match(save, /jsonb_typeof\(p_payload\) <> 'object'/i);
  assert.match(save, /for update/i);
  assert.match(save, /v_current_revision is distinct from p_expected_revision/i);
  assert.match(save, /REVISION_CONFLICT/i);
  assert.match(save, /v_next_revision := coalesce\(v_current_revision, 0\) \+ 1/i);
});

testCase("localized drafts require shared draft and revisions remain immutable", () => {
  assert.match(save, /pu\.locale_code = 'und'/i);
  assert.match(save, /SHARED_DRAFT_NOT_FOUND/i);
  assert.match(save, /insert into public\.content_revisions/i);
  assert.match(save, /created_by[\s\S]*?auth\.uid\(\)/i);
  assert.ok(save.indexOf("insert into public.content_revisions") < save.indexOf("set draft_revision_id = v_new_revision_id"));
});

testCase("publication requires all four drafts and changes all locales atomically", () => {
  assert.match(publish, /values \('en'\), \('fa'\), \('ar'\), \('und'\)/i);
  assert.match(publish, /INCOMPLETE_LOCALE_DRAFTS/i);
  assert.match(publish, /for update/i);
  assert.match(publish, /published_revision_id = v_unit\.draft_revision_id/i);
  assert.match(publish, /action[\s\S]*?'publish'/i);
  assert.match(publish, /action[\s\S]*?'unpublish'/i);
});

testCase("publication rejects archived sections and incomplete or unsafe localized content", () => {
  assert.match(publish, /archived_at is null/i);
  assert.match(publish, /NOT_FOUND_OR_ARCHIVED/i);
  assert.match(publish, /join public\.content_revisions cr/i);
  for (const field of ["headline", "description", "primaryCtaLabel", "primaryCtaLink", "secondaryCtaLabel", "secondaryCtaLink"]) {
    assert.match(publish, new RegExp(field, "i"));
  }
  assert.match(publish, /INVALID_OR_INCOMPLETE_HERO_CONTENT/i);
  assert.ok(publish.includes("'^https://[^[:space:]]+$'"), "external CTA URLs must require HTTPS");
  assert.match(publish, /mailto:/i);
  assert.match(publish, /tel:/i);
  assert.match(publish, /locale_code in \('en', 'fa', 'ar'\)/i);
});

testCase("RPC ownership, execute grants and public access restrictions are explicit", () => {
  for (const signature of [
    "create_home_section_draft(text, jsonb, jsonb)",
    "save_home_section_draft(text, text, integer, jsonb)",
    "set_home_section_publication(text, boolean)",
  ]) {
    assert.match(sql, new RegExp(`alter function public\\.${signature.replace(/[()]/g, "\\$&")} owner to postgres`, "i"));
    assert.match(sql, new RegExp(`revoke all on function public\\.${signature.replace(/[()]/g, "\\$&")}[\\s\\S]*?from public, anon, authenticated`, "i"));
    assert.match(sql, new RegExp(`grant execute on function public\\.${signature.replace(/[()]/g, "\\$&")}[\\s\\S]*?to authenticated`, "i"));
  }
});

console.log(`\\n${passed} Homepage Hero migration verification groups passed.`);
console.log("Static SQL inspection only; no database connection or migration execution was performed.");
