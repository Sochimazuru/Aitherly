// Managed-Postgres (Supabase) migration rehearsal on a DISPOSABLE local PostgreSQL 17 cluster.
// Reproduces the role model measured on aitherly-staging (read-only catalogue queries,
// 2026-11-13): a non-superuser "postgres" with CREATEROLE CREATEDB REPLICATION BYPASSRLS that owns
// the "postgres" database, createrole_self_grant unset, anon/authenticated/service_role and
// Supabase's default privileges on public. Then:
//   1. proves the original 0001 (git HEAD~) fails at SET ROLE for that migrator (expected),
//   2. applies all migrations with the compatibility preamble as that migrator,
//   3. runs the security checks (catalogue gate, fail-closed RLS, Data API roles, ownership),
//   4. runs the full integration suite against the cluster,
//   5. stops the cluster and deletes its data directory.
// Usage: node scripts/supabase-rehearsal.mjs [--keep] [--skip-tests]
import { spawnSync, execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { homedir } from "node:os";
import { randomBytes } from "node:crypto";
import { root, loadEnv } from "./env.mjs";

const pg = createRequire(join(root, "db/package.json"))("pg");
const bin = join(createRequire(join(root, "package.json")).resolve("@embedded-postgres/linux-x64"), "..", "..", "native", "bin");
const PORT = 54331;
const base = join(homedir(), ".cache/aitherly");
mkdirSync(base, { recursive: true });
const dir = mkdtempSync(join(base, "rehearsal-"));
const data = join(dir, "data");
const pw = { admin: randomBytes(18).toString("hex"), postgres: randomBytes(18).toString("hex"), app: randomBytes(18).toString("hex"), site: randomBytes(18).toString("hex") };
const url = (u, p, db) => `postgres://${u}:${p}@127.0.0.1:${PORT}/${db}`;
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`); };
const keep = process.argv.includes("--keep");
const ANSI = new RegExp(String.fromCharCode(27) + "\\[[0-9;]*m", "g");
const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: "utf8", ...opts });

function stop() {
  run(join(bin, "pg_ctl"), ["-D", data, "-m", "fast", "-w", "stop"]);
  if (!keep) rmSync(dir, { recursive: true, force: true });
  console.log(keep ? `[rehearsal] cluster stopped, kept at ${dir}` : "[rehearsal] cluster stopped and deleted");
}

try {
  writeFileSync(join(dir, "pw"), pw.admin);
  let r = run(join(bin, "initdb"), ["-D", data, "-U", "supabase_admin", `--pwfile=${join(dir, "pw")}`, "-A", "scram-sha-256", "-E", "UTF8", "--locale=C"]);
  if (r.status !== 0) throw new Error(`initdb failed: ${r.stderr}`);
  r = run(join(bin, "pg_ctl"), ["-D", data, "-o", `-p ${PORT} -k ${dir} -c listen_addresses=127.0.0.1`, "-l", join(dir, "log"), "-w", "start"]);
  if (r.status !== 0) throw new Error(`pg_ctl start failed: ${r.stderr}`);

  // ── Bootstrap the Supabase role model (as the superuser, like Supabase's image init) ──
  const su = new pg.Client(url("supabase_admin", pw.admin, "postgres"));
  await su.connect();
  for (const sql of [
    `CREATE ROLE postgres NOSUPERUSER INHERIT CREATEROLE CREATEDB LOGIN REPLICATION BYPASSRLS PASSWORD '${pw.postgres}'`,
    `ALTER DATABASE postgres OWNER TO postgres`,
    `CREATE ROLE anon NOLOGIN NOINHERIT`, `CREATE ROLE authenticated NOLOGIN NOINHERIT`, `CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS`,
    `GRANT anon, authenticated, service_role TO postgres WITH ADMIN OPTION`,
    `GRANT pg_signal_backend, pg_read_all_data TO postgres WITH ADMIN OPTION`,
    `CREATE SCHEMA extensions`, `CREATE EXTENSION pgcrypto WITH SCHEMA extensions`,
    `GRANT USAGE ON SCHEMA public, extensions TO anon, authenticated, service_role`,
    `GRANT ALL ON SCHEMA public TO postgres`,
    `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role`,
    `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role`,
    `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role`,
    `ALTER ROLE postgres SET search_path TO "$user", public, extensions`,
  ]) await su.query(sql);
  const self = (await su.query("SHOW createrole_self_grant")).rows[0].createrole_self_grant;
  check("cluster mirrors staging: createrole_self_grant unset", self === "", JSON.stringify(self));
  const attrs = (await su.query("SELECT rolsuper, rolcreaterole, rolcreatedb, rolbypassrls FROM pg_roles WHERE rolname='postgres'")).rows[0];
  check("cluster mirrors staging: postgres is NOSUPERUSER CREATEROLE CREATEDB BYPASSRLS", !attrs.rolsuper && attrs.rolcreaterole && attrs.rolcreatedb && attrs.rolbypassrls);
  await su.query("CREATE DATABASE pre_fix OWNER postgres");
  await su.end();
  if (process.env.REHEARSAL_BOOTSTRAP_ONLY) {
    // Used to test scripts/supabase-staging-a3.mjs: a clean Supabase-like cluster, kept running.
    writeFileSync(join(dir, "info.json"), JSON.stringify({ dir, data, port: PORT, postgres: pw.postgres, admin: pw.admin }));
    console.log(`[rehearsal] bootstrap only: ${join(dir, "info.json")}`);
    process.exit(0);
  }

  // ── 1. Original 0001 must fail for a non-superuser migrator ──
  const original = execFileSync("git", ["show", "902c311:db/migrations/0001_roles_and_schemas.sql"], { cwd: root, encoding: "utf8" });
  const pre = new pg.Client(url("postgres", pw.postgres, "pre_fix"));
  await pre.connect();
  let preErr = "";
  try { await pre.query("BEGIN"); await pre.query(original); await pre.query("COMMIT"); } catch (e) { preErr = e.message; await pre.query("ROLLBACK").catch(() => {}); }
  await pre.end();
  check("original 0001 fails for the managed-Postgres migrator (expected)", /permission denied to set role/i.test(preErr), preErr.slice(0, 90));
  // Roles are cluster-wide: the failed transaction rolled back, so nothing leaked.

  // ── 2. All migrations with the preamble, as "postgres", into the "postgres" database ──
  const env = loadEnv();
  const migEnv = { ...process.env, ...env, NODE_ENV: "test", AITHERLY_PROCESS: "migrate", DATABASE_OWNER_URL: url("postgres", pw.postgres, "postgres"),
    DATABASE_URL: url("app_login", pw.app, "postgres"), SITE_DATABASE_URL: url("site_login", pw.site, "postgres"), AITHERLY_MIGRATE_SKIP_ROLE_PASSWORDS: "true" };
  r = run("pnpm", ["exec", "tsx", "migrate.ts"], { cwd: join(root, "db"), env: migEnv });
  check("all migrations apply as the non-superuser migrator", r.status === 0, (r.stdout + r.stderr).trim().split("\n").slice(-1)[0]);
  check("login role passwords were NOT set (remote write gated)", /not changed/.test(r.stdout));

  // ── 3. Security checks ──
  const a = new pg.Client(url("supabase_admin", pw.admin, "postgres"));
  await a.connect();
  const q = async (sql, p) => (await a.query(sql, p)).rows;
  const nMig = (await q("SELECT count(*)::int n FROM public.schema_migrations"))[0].n;
  const nFiles = readdirSync(join(root, "db/migrations")).filter((f) => /^\d{4}_.+\.sql$/.test(f)).length;
  check("every migration file recorded", nMig === nFiles, `${nMig}/${nFiles}`);
  const own = await q(`SELECT DISTINCT pg_get_userbyid(c.relowner) o FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
                       WHERE n.nspname IN ('core','billing','audit','runtime','jobs','infra','agents','design','founder','growth') AND c.relkind IN ('r','v','S','p')`);
  check("every Aitherly relation is owned by aitherly_owner", own.length === 1 && own[0].o === "aitherly_owner", own.map((x) => x.o).join(","));
  const memb = (await q(`SELECT inherit_option, set_option, admin_option FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.member JOIN pg_roles g ON g.oid=m.roleid
                         WHERE r.rolname='postgres' AND g.rolname='aitherly_owner' AND set_option`))[0];
  check("migrator holds SET but not INHERIT on aitherly_owner", memb && memb.set_option && !memb.inherit_option, JSON.stringify(memb));
  const bypass = await q("SELECT rolname FROM pg_roles WHERE rolbypassrls AND rolname LIKE ANY (ARRAY['app_%','site_%','aitherly_%'])");
  check("only aitherly_owner has BYPASSRLS among Aitherly roles", bypass.length === 1 && bypass[0].rolname === "aitherly_owner", bypass.map((x) => x.rolname).join(","));
  const bad = await q(`SELECT t.table_name FROM core.tenant_table t JOIN pg_class c ON c.oid = t.table_name::regclass
                       WHERE NOT (c.relrowsecurity AND c.relforcerowsecurity)`);
  check("forced RLS on every registered tenant table", bad.length === 0, bad.map((x) => x.table_name).join(","));
  const nTenant = (await q("SELECT count(*)::int n FROM core.tenant_table"))[0].n;
  const dataApi = await q(`SELECT grantee, table_schema, table_name, privilege_type FROM information_schema.role_table_grants
                           WHERE grantee IN ('anon','authenticated','service_role','PUBLIC')
                             AND table_schema IN ('public','core','billing','audit','runtime','jobs','infra','agents','design','founder','growth')`);
  check("anon/authenticated/service_role/PUBLIC hold no table privileges on Aitherly or public tables", dataApi.length === 0,
    dataApi.slice(0, 4).map((x) => `${x.grantee}:${x.table_schema}.${x.table_name}:${x.privilege_type}`).join(" "));
  const usage = await q(`SELECT n.nspname, r.rolname FROM pg_namespace n CROSS JOIN pg_roles r
                         WHERE r.rolname IN ('anon','authenticated','service_role') AND n.nspname IN ('core','billing','audit','runtime','jobs','infra','agents','design','founder','growth')
                           AND has_schema_privilege(r.rolname, n.nspname, 'USAGE')`);
  check("Data API roles have no USAGE on any Aitherly schema", usage.length === 0, usage.map((x) => `${x.rolname}:${x.nspname}`).join(" "));
  const loginGrants = (await q("SELECT count(*)::int n FROM information_schema.role_table_grants WHERE grantee IN ('app_login','site_login')"))[0].n;
  check("login roles own no direct table grants (SET LOCAL ROLE required)", loginGrants === 0);
  await a.query(`ALTER ROLE app_login PASSWORD '${pw.app}'`); // scratch only: enable the fail-closed probe
  const app = new pg.Client(url("app_login", pw.app, "postgres"));
  await app.connect();
  let denied = false;
  try { await app.query("SELECT count(*) FROM core.project"); } catch (e) { denied = /permission denied/.test(e.message); }
  check("app_login without SET LOCAL ROLE is denied", denied);
  await app.query("BEGIN; SET LOCAL ROLE app_core");
  const rows = (await app.query("SELECT count(*)::int n FROM core.project")).rows[0].n;
  await app.query("COMMIT");
  check("module role without workspace context sees 0 rows (fail closed)", rows === 0, `${rows}`);
  await app.end();
  await a.end();
  console.log(`[rehearsal] ${nTenant} tenant tables checked`);

  // ── 4. Full integration suite against the cluster (aitherly_test, created by "postgres") ──
  if (!process.argv.includes("--skip-tests")) {
    const envFile = join(dir, "test.env");
    const lines = readFileSync(join(root, ".env"), "utf8").split(/\r?\n/).filter((l) => !/^(DATABASE_URL|DATABASE_OWNER_URL|SITE_DATABASE_URL|TEST_ASSERT_URL)=/.test(l));
    lines.push(`DATABASE_OWNER_URL=${url("postgres", pw.postgres, "aitherly")}`, `DATABASE_URL=${url("app_login", pw.app, "aitherly")}`,
      `SITE_DATABASE_URL=${url("site_login", pw.site, "aitherly")}`, `TEST_ASSERT_URL=${url("supabase_admin", pw.admin, "aitherly")}`);
    writeFileSync(envFile, lines.join("\n"));
    r = run("pnpm", ["exec", "vitest", "run", "--project", "integration"], { cwd: root, env: { ...process.env, AITHERLY_TEST_ENV_FILE: envFile }, maxBuffer: 64 * 1024 * 1024 });
    const summary = (r.stdout.match(/Tests\s+.*$/m) ?? ["(no summary)"])[0].replace(ANSI, "");
    check("integration suite passes with migrations applied by the non-superuser migrator", r.status === 0, summary);
    if (r.status !== 0) console.log(r.stdout.replace(ANSI, "").split("\n").filter((l) => /FAIL|×|Error/.test(l)).slice(0, 20).join("\n"));
  }
} catch (e) {
  check("rehearsal completed without an unexpected error", false, e.message.slice(0, 200));
} finally {
  stop();
}
const failed = results.filter((x) => !x.ok);
console.log(`[rehearsal] ${results.length - failed.length}/${results.length} checks passed`);
process.exitCode = failed.length ? 1 : 0;
