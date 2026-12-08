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
await db.exec(read("supabase/migrations/0003_clients.sql"));
await db.exec(read("supabase/migrations/0004_viewer_readonly.sql"));
await db.exec(read("supabase/migrations/0005_readiness_docs_policies.sql"));
const seedPath = "data-private/seed_standards.sql";
if (existsSync(path.join(root, seedPath))) await db.exec(read(seedPath));
const docsPath = "data-private/docs_policies.sql";
const hasDocs = existsSync(path.join(root, docsPath));
if (hasDocs) await db.exec(read(docsPath));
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
const CLIENT = "44444444-4444-4444-4444-444444444444";
const CLIENT2 = "55555555-5555-5555-5555-555555555555";
const VIEWER = "66666666-6666-6666-6666-666666666666";
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values
  ('${OWNER}', 'owner@test.sa', '{"full_name":"مدير تجريبي"}'),
  ('${CONS}', 'cons@test.sa', '{}'), ('${OTHER}', 'other@test.sa', '{}'),
  ('${CLIENT}', 'clinic@test.sa', '{}'), ('${CLIENT2}', 'clinic2@test.sa', '{}'), ('${VIEWER}', 'viewer@test.sa', '{}')`);
ok((await cnt("select count(*) n from profiles")) === 6, "profiles auto-created by trigger");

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
  let blocked = false;
  try { await db.query("select create_organization('مكتب آخر')"); } catch { blocked = true; }
  ok(blocked, "nobody can create a second office");
  ok((await one("select office_exists() x")).x === true, "office_exists() true once the office is set up");
});

// ---------------- جهة العميل ----------------
const throws = async (sql, params) => { try { await db.query(sql, params); return false; } catch { return true; } };
let clientFac, selfAsm, officeAsm;
await as(CLIENT, async () => {
  ok(await throws("select register_client('ع', 'أحمد', '0551234567', 'عيادة', 'dental_center', 'الرياض', '{dental}')"), "register_client rejects a 1-letter name");
  ok(await throws("select register_client('عيادات النخبة', 'أحمد', '12345', 'عيادة النخبة', 'dental_center', 'الرياض', '{dental}')"), "register_client rejects a bad phone");
  clientFac = (await one("select register_client('عيادات النخبة', 'أحمد', '0551234567', 'عيادة النخبة', 'dental_center', 'الرياض', '{dental}') id")).id;
  ok(!!clientFac, "client registers own facility");
  ok(await throws("select register_client('ثاني', 'أحمد', '0551234567', 'ثانية', 'dental_center', null, '{dental}')"), "client cannot register twice");
  ok((await one("select contact_phone p from my_client()")).p === "966551234567", "phone normalised to 9665xxxxxxxx");
  ok((await cnt("select count(*) n from facilities")) === 1, "client sees only own facility");
  ok((await cnt("select count(*) n from clients")) === 0, "client cannot read the clients table (office notes)");
  ok((await one("select name from my_client()")).name === "عيادات النخبة", "client reads own name via my_client()");
  ok((await cnt("select count(*) n from assessments")) === 0, "client sees no office assessments");
  ok((await cnt("select count(*) n from action_items")) === 0, "client sees no action items");
  ok((await cnt("select count(*) n from org_members")) === 0, "client sees no office members");
  selfAsm = (await one("select start_self_assessment($1) id", [clientFac])).id;
  ok(selfAsm === (await one("select start_self_assessment($1) id", [clientFac])).id, "start_self_assessment reuses the open one");
  const a = await one("select org_id, facility_id from assessments where id = $1", [selfAsm]);
  const subs = (await db.query(`select ss.id from substandards ss join standards s on s.id = ss.standard_id
    join chapters c on c.id = s.chapter_id join assessments a on a.program_id = c.program_id where a.id = $1 limit 3`, [selfAsm])).rows;
  await db.query("insert into assessment_responses (org_id, facility_id, assessment_id, substandard_id, score) values ($1, $2, $3, $4, 2)", [a.org_id, a.facility_id, selfAsm, subs[0].id]);
  await db.query("insert into assessment_responses (org_id, facility_id, assessment_id, substandard_id, needs_consultant) values ($1, $2, $3, $4, true)", [a.org_id, a.facility_id, selfAsm, subs[1].id]);
  ok((await cnt("select count(*) n from assessment_responses")) === 2, "client saves self-assessment answers");
  ok((await cnt("select count(*) n from v_assessment_readiness")) === 1, "client sees own readiness");
  ok(await throws("update assessments set by_client = false where id = $1", [selfAsm]) || (await cnt("select count(*) n from assessments where not by_client")) === 0, "client cannot flip assessment to office");
  ok(await throws("select create_assessment($1, 'baseline', 'x')", [clientFac]), "client cannot create office assessments");
  ok(await throws("insert into facilities (org_id, client_id, name, facility_type) select org_id, client_id, 'x', 'dental_center' from facilities limit 1"), "client cannot insert facilities directly");
  const req = (await one("select submit_request('visit', 'أحمد', '0551234567', null, null, null, 'نبي زيارة') id")).id;
  ok(!!req, "client submits a visit request");
  ok((await cnt("select count(*) n from my_requests()")) === 1, "client sees own request status via my_requests()");
  ok(await throws("select staff_note from service_requests") || (await cnt("select count(*) n from service_requests")) === 0, "client cannot read request rows (staff notes)");
});

await as(CLIENT2, async () => {
  ok((await cnt("select count(*) n from facilities")) === 0, "another client sees nothing");
  ok((await cnt("select count(*) n from assessment_responses")) === 0, "another client sees no answers");
  ok((await cnt("select count(*) n from service_requests")) === 0, "another client sees no requests");
  ok(await throws("select start_self_assessment($1)", [clientFac]), "another client cannot start an assessment on it");
  const a = await one("select 1 x");
  ok(await throws("insert into assessment_responses (org_id, facility_id, assessment_id, substandard_id, score) select org_id, facility_id, id, (select id from substandards limit 1), 2 from assessments where id = $1", [selfAsm])
     || (await cnt("select count(*) n from assessment_responses")) === 0, "another client cannot write into it");
  void a;
});

await db.exec("set role anon");
ok(!!(await one("select submit_request('consult', 'زائر', '966500000001', 'v@x.sa', 'مجمع', 'جدة', 'استفسار') id")).id, "anon submits a request from the site");
ok(await throws("select submit_request('consult', 'زائر', 'abc')"), "anon request with bad phone rejected");
await db.query("select submit_request('consult', 'زائر', '0500000001')");
await db.query("select submit_request('consult', 'زائر', '0500000001')");
ok(await throws("select submit_request('consult', 'زائر', '0500000001')"), "4th request from same phone in an hour rejected");
ok(await throws("select count(*) from service_requests"), "anon cannot read requests");
ok(await throws("select register_client('a','b','0551234567','c','dental_center',null,'{}')"), "anon cannot register a client");
await db.exec("reset role");

await as(OWNER, async () => {
  ok((await cnt("select count(*) n from service_requests")) === 4, "office sees all requests");
  const pr = await one("select facility_id, source, facility_name from service_requests where kind = 'visit'");
  ok(pr.facility_id === clientFac && pr.source === "portal" && pr.facility_name === "عيادة النخبة", "portal request linked to client facility");
  ok((await cnt("select count(*) n from facilities")) === 3, "office sees the self-registered facility");
  ok((await cnt("select count(*) n from assessment_responses where needs_consultant")) === 1, "office sees needs-consultant items");
  officeAsm = (await one("select create_assessment($1, 'baseline', 'زيارة تقييم') id", [clientFac])).id;
  ok(!!officeAsm, "office starts its own assessment on the client facility (visit)");
  await db.query("update service_requests set status = 'contacted' where kind = 'visit'");
  ok((await cnt("select count(*) n from service_requests where status = 'contacted'")) === 1, "office updates request status");
});
await as(CLIENT, async () => {
  ok((await cnt("select count(*) n from assessments")) === 1, "client still sees only the self-assessment, not the office visit");
});
await as(CONS, async () => {
  ok((await cnt("select count(*) n from facilities")) === 1, "consultant still sees only assigned facility");
});

// ---------------- المشاهد: قراءة فقط في قاعدة البيانات ----------------
let vFac;
await as(OWNER, async () => {
  const org = (await one("select org_id from org_members where user_id = $1", [OWNER])).org_id;
  await db.query("select add_org_member($1, 'viewer@test.sa', 'viewer')", [org]);
  vFac = (await one("select facility_id id from facility_members where user_id = $1", [CONS])).id;
  await db.query("insert into facility_members (facility_id, user_id) values ($1, $2)", [vFac, VIEWER]);
});
const changed = async (sql, params) => { try { return (await db.query(sql, params)).affectedRows ?? 0; } catch { return 0; } };
await as(VIEWER, async () => {
  ok((await cnt("select count(*) n from facilities")) === 1, "viewer sees the assigned facility");
  ok((await cnt("select count(*) n from assessment_responses")) > 0, "viewer reads its answers");
  ok((await cnt("select count(*) n from action_items")) > 0, "viewer reads its action plan");
  ok((await changed("update assessment_responses set score = 0")) === 0, "viewer cannot change answers");
  ok((await changed("delete from assessment_responses")) === 0, "viewer cannot delete answers");
  ok((await changed("update action_items set status = 'done'")) === 0, "viewer cannot change the action plan");
  ok((await changed("update assessments set status = 'completed'")) === 0, "viewer cannot change assessments");
  ok(await throws("insert into action_items (org_id, facility_id, title) select org_id, id, 'x' from facilities limit 1"), "viewer cannot add action items");
  ok(await throws("insert into facility_policies (org_id, facility_id, title) select org_id, id, 'x' from facilities limit 1"), "viewer cannot add policies");
  ok(await throws("select create_assessment($1, 'follow_up', 'x')", [vFac]), "viewer cannot start an assessment");
  ok((await changed("update service_requests set status = 'closed'")) === 0, "viewer cannot change requests");
  ok((await cnt("select count(*) n from service_requests")) === 4, "viewer still reads requests");
});
await as(CONS, async () => {
  ok((await changed("update action_items set status = 'in_progress' where id = (select id from action_items limit 1)")) === 1, "consultant still edits the action plan");
  const a = (await one("select create_assessment($1, 'follow_up', 'متابعة 2') id", [vFac])).id;
  ok(!!a, "consultant still starts assessments");
  ok((await changed("update service_requests set status = 'scheduled' where kind = 'visit'")) === 1, "consultant still updates requests");
});
await as(CLIENT, async () => {
  ok((await changed("update assessment_responses set note = 'x' where needs_consultant")) === 1, "client still edits own self-assessment after 0004");
});

// ---------------- 0005: النسبة على كل البنود + شرح الوثائق + السياسات المطلوبة ----------------
const selfR = await one("select overall_pct, would_pass, core_gaps, unanswered_items from v_assessment_readiness where assessment_id = $1", [selfAsm]);
ok(Number(selfR.overall_pct) > 0 && Number(selfR.overall_pct) < 2, `one met item out of 349 gives ${selfR.overall_pct}%, not 100%`);
ok(selfR.would_pass === false, "an incomplete assessment never passes");
ok(Number(selfR.core_gaps) === 0, "unanswered items are not counted as core gaps");
const noScore = "not exists (select 1 from assessment_responses r where r.assessment_id = v.assessment_id and not r.is_na and r.score is not null)";
ok((await cnt(`select count(*) n from v_assessment_readiness v where ${noScore}`)) > 0
  && (await cnt(`select count(*) n from v_assessment_readiness v where ${noScore} and v.overall_pct is not null`)) === 0,
  "an assessment with nothing scored shows no percentage");
const full = await one(`select v.overall_pct, round(100.0 * sum(r.score) filter (where not r.is_na) / nullif(2 * count(*) filter (where not r.is_na), 0), 1) old_pct
  from v_assessment_readiness v join assessment_responses r on r.assessment_id = v.assessment_id
  where v.unanswered_items = 0 group by v.assessment_id, v.overall_pct limit 1`);
ok(!full || Number(full.overall_pct) === Number(full.old_pct), "a complete assessment keeps the same percentage as before");

if (hasDocs) {
  ok((await cnt("select count(*) n from required_documents where desc_ar is not null and desc_en is not null and related_refs is not null")) === 94, "all 94 documents have an explanation and a linked standard");
  ok((await cnt("select count(*) n from required_policies")) === 68, "68 required policies loaded (33 dental + 35 ambulatory)");
}
await as(CONS, async () => {
  if (hasDocs) ok((await cnt("select count(*) n from required_policies")) === 68, "consultant reads the required policies");
  ok(await throws("insert into required_policies (program_id, name_en) select id, 'x' from standard_programs limit 1"), "consultant cannot add to the required policies library");
  if (hasDocs) {
    const rp = (await one("select rp.id from required_policies rp join standard_programs p on p.id = rp.program_id join facilities f on f.facility_type = p.facility_type where f.id = $1 limit 1", [vFac])).id;
    const org = (await one("select org_id from facilities where id = $1", [vFac])).org_id;
    await db.query("insert into facility_policies (org_id, facility_id, required_policy_id, title, status) values ($1, $2, $3, 'س', 'approved')", [org, vFac, rp]);
    ok(await throws("insert into facility_policies (org_id, facility_id, required_policy_id, title) values ($1, $2, $3, 'س')", [org, vFac, rp]), "a required policy is recorded once per facility");
  }
});
await as(VIEWER, async () => {
  ok(await throws("insert into facility_policies (org_id, facility_id, title) select org_id, id, 'x' from facilities limit 1"), "viewer cannot record policies");
});

await db.exec("set role anon");
let anonBlocked = false;
try { await db.query("select count(*) from standards"); } catch { anonBlocked = true; }
ok(anonBlocked, "anon cannot read the standards library");
await db.exec("reset role");

ok((await cnt("select count(*) n from audit_log")) > 100, "audit log records changes");
console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
