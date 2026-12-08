// تجهيز قاعدة بيانات Supabase من جهازك (بدون لصق ملفات في المتصفح)
//
//   npm run db:setup                 ← يطبّق 0001 و0002 ومكتبة المعايير (data-private/seed_standards.sql)
//   npm run db:demo -- you@mail.com  ← يضيف بيانات العرض التجريبية لحسابك (سجّل في المنصة أولاً)
//
// يقرأ رابط قاعدة البيانات من web/.env.db (لا يرفع على GitHub):
//   DATABASE_URL=postgresql://postgres.xxxx:PASSWORD@aws-0-xx.pooler.supabase.com:5432/postgres
import pg from "pg";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const envFile = path.resolve(here, "../.env.db");

function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  if (!existsSync(envFile)) {
    console.error("ما لقيت web/.env.db. أنشئه وحط فيه سطر واحد: DATABASE_URL=...");
    process.exit(1);
  }
  const line = readFileSync(envFile, "utf8").split(/\r?\n/).find((l) => l.startsWith("DATABASE_URL="));
  if (!line) { console.error("web/.env.db ما فيه DATABASE_URL="); process.exit(1); }
  return line.slice("DATABASE_URL=".length).trim().replace(/^["']|["']$/g, "");
}

const client = new pg.Client({ connectionString: databaseUrl(), ssl: { rejectUnauthorized: false } });
await client.connect();

async function applied(name) {
  await client.query(`create table if not exists public._schema_migrations (name text primary key, applied_at timestamptz default now());
                      revoke all on public._schema_migrations from anon, authenticated;`);
  const r = await client.query("select 1 from public._schema_migrations where name = $1", [name]);
  return r.rowCount > 0;
}

async function run(name, file, { once = true } = {}) {
  const full = path.join(root, file);
  if (!existsSync(full)) { console.log(`- تخطي ${name}: الملف غير موجود (${file})`); return; }
  if (once && await applied(name)) { console.log(`- ${name}: مطبّق مسبقاً`); return; }
  process.stdout.write(`- تطبيق ${name} ... `);
  await client.query(readFileSync(full, "utf8"));
  if (once) await client.query("insert into public._schema_migrations (name) values ($1) on conflict do nothing", [name]);
  console.log("تم");
}

try {
  const cmd = process.argv[2];
  if (cmd === "demo") {
    const email = process.argv[3];
    if (!email) throw new Error("اكتب بريدك: npm run db:demo -- you@mail.com");
    await run("demo_function", "supabase/demo.sql", { once: false });
    const r = await client.query("select seed_demo($1) as m", [email]);
    console.log(r.rows[0].m);
  } else {
    await run("0001_init", "supabase/migrations/0001_init.sql");
    await run("0002_app", "supabase/migrations/0002_app.sql");
    await run("0003_clients", "supabase/migrations/0003_clients.sql");
    await run("0004_viewer_readonly", "supabase/migrations/0004_viewer_readonly.sql");
    // مكتبة المعايير قابلة لإعادة التشغيل (تحدّث النص لو تغير)
    await run("seed_standards", "data-private/seed_standards.sql", { once: false });
    const c = await client.query("select (select count(*) from standards) s, (select count(*) from substandards) ss, (select count(*) from required_documents) d");
    console.log(`المكتبة: ${c.rows[0].s} معيار، ${c.rows[0].ss} معيار فرعي، ${c.rows[0].d} وثيقة مطلوبة`);
  }
} catch (e) {
  console.error("\nخطأ:", e.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
