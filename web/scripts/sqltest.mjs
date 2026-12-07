// اختبار قاعدة البيانات محلياً بدون Docker (Postgres داخل Node عبر PGlite)
process.on("unhandledRejection", (e) => { console.error("ERROR:", e.message, e.where || "", e.position || ""); process.exit(2); });
// node scripts/sqltest.mjs
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p) => readFileSync(path.join(root, p), "utf8");
const db = new PGlite();
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "PASS " : "FAIL ") + msg); if (!cond) fails++; };

// بديل بسيط لما يوفره Supabase: auth.users و auth.uid() والأدوار
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
`);

// pgcrypto غير موجود في PGlite، و gen_random_uuid() موجودة أصلاً في Postgres 13+
await db.exec(read("supabase/migrations/0001_init.sql").replace(/create extension if not exists pgcrypto;/, ""));
await db.exec(read("supabase/migrations/0002_app.sql"));
const seedPath = "data-private/seed_standards.sql";
if (existsSync(path.join(root, seedPath))) await db.exec(read(seedPath));
await db.exec(read("supabase/demo.sql"));

const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const cnt = async (sql, params) => Number((await one(sql, params)).n);

ok((await cnt("select count(*) n from standards")) === 211, "211 standards loaded");
ok((await cnt("select count(*) n from substandards")) === 925, "925 substandards loaded (2 parser duplicates folded back)");
ok((await cnt("select count(*) n from required_documents")) === 94, "94 required documents");
ok((await cnt("select count(*) n from standards where is_core")) === 5, "5 core standards flagged");

// مستخدمون: مالك + مستشار + شخص من مكتب آخر
const OWNER = "11111111-1111-1111-1111-111111111111";
const CONS = "22222222-2222-2222-2222-222222222222";
const OTHER = "33333333-3333-3333-3333-333333333333";
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values
  ('${OWNER}', 'owner@test.sa', '{"full_name":"مدير تجريبي"}'),
  ('${CONS}', 'cons@test.sa', '{}'), ('${OTHER}', 'other@test.sa', '{}')`);
ok((await cnt("select count(*) n from profiles")) === 3, "profiles auto-created by trigger");

const msg = (await one("select seed_demo('owner@test.sa') m")).m;
ok(msg.startsWith("تم"), "seed_demo: " + msg);

async function as(user, fn) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);`);
  try { return await fn(); } finally { await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);"); }
}

const readiness = await db.query("select * from v_assessment_readiness order by program_code");
for (const r of readiness.rows)
  console.log(`   ${r.program_code}: ${r.overall_pct}% would_pass=${r.would_pass} core_gaps=${r.core_gaps} below_min=${r.standards_below_min} unanswered=${r.unanswered_items}`);
ok(readiness.rows.length === 2, "readiness computed for both demo assessments");

await as(OWNER, async () => {
  ok((await cnt("select count(*) n from facilities")) === 2, "owner sees 2 facilities");
  ok((await cnt("select count(*) n from v_assessment_readiness")) === 2, "owner sees readiness through RLS");
  const org = (await one("select org_id from org_members where user_id = $1", [OWNER])).org_id;
  await db.query("select add_org_member($1, 'cons@test.sa', 'consultant')", [org]);
  const fac = (await one("select id from facilities order by created_at limit 1")).id;
  await db.query("insert into facility_members (facility_id, user_id) values ($1, $2)", [fac, CONS]);
  const a = (await one("select create_assessment($1, 'follow_up', 'متابعة') id", [fac])).id;
  ok(!!a, "create_assessment works for owner");
  const na = await cnt("select count(*) n from assessment_chapters where assessment_id = $1 and not is_applicable", [a]);
  ok(na === 2, `ambulatory follow-up: LB + DPU not applicable (${na} chapters off)`);
});

await as(CONS, async () => {
  ok((await cnt("select count(*) n from facilities")) === 1, "consultant sees only assigned facility");
  ok((await cnt("select count(*) n from clients")) === 1, "consultant sees the client of that facility");
  ok((await cnt("select count(*) n from substandards")) === 925, "consultant reads the library");
  let blocked = false;
  try { await db.query("insert into organizations (name) values ('x')"); } catch { blocked = true; }
  ok(blocked, "consultant cannot insert organizations directly");
});

await as(OTHER, async () => {
  ok((await cnt("select count(*) n from facilities")) === 0, "outsider sees no facilities");
  ok((await cnt("select count(*) n from assessment_responses")) === 0, "outsider sees no responses");
  const org = (await one("select create_organization('مكتب آخر') id")).id;
  ok(!!org, "outsider can create own office");
  let blocked = false;
  try { await db.query("select create_organization('ثاني')"); } catch { blocked = true; }
  ok(blocked, "cannot create a second office");
});

await db.exec("set role anon");
let anonBlocked = false;
try { await db.query("select count(*) from standards"); } catch { anonBlocked = true; }
ok(anonBlocked, "anon cannot read the standards library");
await db.exec("reset role");

ok((await cnt("select count(*) n from audit_log")) > 100, "audit log records changes");
console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
