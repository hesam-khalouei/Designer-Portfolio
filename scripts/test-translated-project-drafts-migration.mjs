import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const path = new URL("../supabase/migrations/20261203000400_save_translated_project_drafts.sql", import.meta.url);
const sql = readFileSync(path, "utf8");

const start = sql.indexOf("create or replace function public.save_translated_project_drafts(");
const end = sql.indexOf("$$;", start);
assert.ok(start >= 0 && end > start, "Translation RPC must exist");
const fn = sql.slice(start, end + 3);

assert.match(fn, /security definer/i);
assert.match(fn, /set search_path = ''/i);
assert.match(fn, /private\.is_active_admin\(\)/i);
assert.match(fn, /p_source_locale is null/i);
assert.match(fn, /p_first_target_locale is null/i);
assert.match(fn, /p_second_target_locale is null/i);
assert.match(fn, /p_first_payload is null/i);
assert.match(fn, /p_second_payload is null/i);
assert.match(fn, /SHARED_DRAFT_NOT_FOUND/i);
assert.match(fn, /PROJECT_ARCHIVED/i);
assert.match(fn, /order by pu\.locale_code\s+for update/i);
assert.match(fn, /v_current_revision is distinct from v_expected_revision/i);
assert.match(fn, /insert into public\.content_revisions/i);
assert.match(fn, /set draft_revision_id = v_new_revision_id/i);
assert.match(fn, /'first_revision'/i);
assert.match(fn, /'second_revision'/i);
assert.match(sql, /revoke all on function public\.save_translated_project_drafts[\s\S]*?from public,\s*anon,\s*authenticated/i);
assert.match(sql, /grant execute on function public\.save_translated_project_drafts[\s\S]*?to authenticated/i);

console.log("PASS translated draft RPC authorization, validation, atomic writes and concurrency contract.");
console.log("Static SQL verification only; no database connection was used.");
