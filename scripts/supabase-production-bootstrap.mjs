// Production bootstrap: first migration of Supabase "aitherly-production" (cgavsbzsvwvbpsjdmjef, eu-west-1).
// Run by the OWNER in their own interactive terminal (every secret is typed at a hidden prompt and
// never leaves this process):
//
//   node scripts/supabase-production-bootstrap.mjs                    bootstrap production (once)
//   node scripts/supabase-production-bootstrap.mjs --verify-only      read-only re-check, any time later
//
// Order: repository guards → Management API checks (project id, name, region, status, Data API
// disabled, SSL enforcement on, session pooler host) → hidden postgres password → TLS-verified
// read-only preflight (nothing Aitherly exists) → typed confirmation → the existing migration runner
// (all migrations, in order, each in its own transaction) → app_login / site_login passwords at
// hidden prompts (only a SCRAM-SHA-256 verifier is sent) → read-only verification → TLS login tests →
// result file without secrets. It stops at the first failure. It never seeds, resets, repairs,
// retries, drops or overwrites anything, and it never reads or changes the Supabase CLI link
// (supabase/.temp). The target is fixed in this file; no environment variable can redirect it.
//
// Role context (migration 0001 grants the migrator SET, not INHERIT, on aitherly_owner): catalogues
// and public.schema_migrations are read as the migrator; Aitherly tables only after
// SET LOCAL ROLE aitherly_owner. Nothing depends on Supabase's default pg_read_all_data membership.
//
// Disaster recovery only: `--restore-target <ref> --restore-name <name>` bootstraps a NEW, empty
// project to restore a backup into (see deploy/production/PRODUCTION_DATABASE_RUNBOOK.md). That mode
// refuses the production ref and runs exactly the same checks against the named project; its result
// file is the evidence the restore script requires.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { root } from "./env.mjs";
import { POOLER_RE, REGION, ROLES, SCHEMAS, checkProject, fail, makeIo, runMain, scramVerifier, tlsOf, verifyDatabase } from "./lib/supabase-ops.mjs";

const pg = createRequire(join(root, "db/package.json"))("pg");

// ── Fixed target ─────────────────────────────────────────────────────────────────
const PRODUCTION = { ref: "cgavsbzsvwvbpsjdmjef", name: "aitherly-production" };
const SESSION_PORT = 5432, TXN_PORT = 6543;
const CA_FILE = join(root, "deploy/certs/supabase-root-2021-ca.crt");
const REHEARSED_DB_COMMIT = "1e7ebe7"; // db/ is byte-identical to this commit (rehearsed)
const EXPECTED_MIGRATIONS = {
  "0001_roles_and_schemas.sql": "47ab942669280a6a26b85f55e9fa00ae930a8ea35c779c45c29d8d4f32852120",
  "0002_core.sql": "56123f6d27b40076aa22fc5f087838b07264561d7a61a9dd40d3f15d3381f161",
  "0003_billing.sql": "edd2c21b27ec16753f73032ef419a09934c63d5d39805e977e264c8e1c529e0b",
  "0004_runtime_and_jobs.sql": "63e407b5719350d0651a25e66d2f8abf7fae053f572e02c9869fd3fdc0d90607",
  "0005_infra.sql": "a84b1a2f2f583818604cc00456ce82554d4f9cc5d4248a247e313a6e2cddb327",
  "0006_modules.sql": "2a66fa6f007d72b5b3e017c06363ea035a32c01529850362c46fd9d632ebc4c8",
  "0007_grants.sql": "926b6ae67c99a02c40f9c6fe6c57da9ef1c8d52fdfc5ce8f3a9b8dd3f49afcce",
  "0008_reference_data.sql": "2eb7a10babeba2deae4670edbad35d9379d43b7bba0caee6854e55d727217cdd",
  "0009_recovery_functions.sql": "627a0e350e62e5108d81c171d7274dd41efc45a2b7cffa9fd5a3256c70936600",
  "0010_grant_fixes.sql": "c7156ae3f429fbd059db2c874a6a89e74524a4943aad5afcdd4f67154e93264d",
  "0011_user_name_reads.sql": "cc8cf4ba3a9fff6b388660b94cd60c4a824f2760b2cdc095cd21d0006930b4ab",
  "0012_contact.sql": "c09dbdfcfae8232f6573e17e7cfcc6ac9734bf1ec37aa0e9a0e6d81906fa507e",
  "0013_notifications.sql": "a7834af632c9d4d1e0f17f7ae0e40f74bd27527bf8a5a3f4f6acb6e70fb06792",
  "0014_demo_personas.sql": "794f400b8614c35396712b47b1c100e2ae26949e98d8006a966de20ea436c9c1",
  "0015_payments.sql": "69397b0905685c9c4852b86fb3104e3a0d7d5715cd2542419a131b858935c7f7",
  "0016_auth.sql": "c0e090a72bc03ee21c7f827656d210593c71e5208e6bceeb24011458f1010f3a",
  "0017_ai_usage.sql": "c4e26c354588b78002578bc7056a58ac820596fd43581878325a88398fa99081",
  "0018_legal_consent_and_deletion.sql": "d20a71d565b8b1dcb1541a6dee55a034fd53a56975fba632cb6f02780eb08e9a",
  "0019_invitations_and_product_tour.sql": "af443d09c122c5700c709bda2e6b10ce1202589417421c3296ffe406611cd8eb",
  "0020_admin_and_analytics.sql": "bd800ffc60499d7e61ab957d56d728e4cf9050cc3027156dd27ae5b0c054a90e",
  "0021_openrouter_budget_and_fx.sql": "1be8f4e5c6e58f15dd28110410123547106a8a0de2ba7b722045547c519188f8",
};
const RUNNER_SHA = "917e662f5bddd69b66c8192dec1d1993630ec04d46b01ebf5e4819296eceadc0";

runMain(async () => {
// ── Arguments ────────────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const arg = (n) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined; };
const verifyOnly = argv.includes("--verify-only");
const restoreRef = arg("restore-target"), restoreName = arg("restore-name"), poolerArg = arg("pooler-host");
if ((restoreRef && !restoreName) || (!restoreRef && restoreName)) fail("--restore-target and --restore-name must be given together.");
if (restoreRef && (restoreRef === PRODUCTION.ref || restoreName === PRODUCTION.name)) fail("A restore target must be a NEW project, never aitherly-production.");
if (restoreRef && !/^[a-z]{20}$/.test(restoreRef)) fail("--restore-target must be a 20-letter Supabase project ref.");
if (poolerArg && !POOLER_RE.test(poolerArg)) fail(`--pooler-host must be an ${REGION} session pooler host (aws-N-${REGION}.pooler.supabase.com).`);
const TARGET = restoreRef ? { ref: restoreRef, name: restoreName, mode: "restore-target" } : { ...PRODUCTION, mode: "production" };

// Rehearsal only: a loopback database, a loopback stand-in for the Management API and scripted inputs.
const TEST = process.env.PROD_BOOTSTRAP_TEST ? JSON.parse(process.env.PROD_BOOTSTRAP_TEST) : null;
if (TEST) {
  const loop = (h) => ["127.0.0.1", "localhost"].includes(h);
  if (!loop(TEST.host) || !loop(new URL(TEST.mgmtBase).hostname)) { console.error("PROD_BOOTSTRAP_TEST must point at loopback only"); process.exit(2); }
}
const io = makeIo(TEST?.inputs);
const MGMT = TEST ? TEST.mgmtBase : "https://api.supabase.com";

const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const step = (m) => console.log(`\n▸ ${m}`);
const ok = (m) => console.log(`  ✓ ${m}`);
const kind = verifyOnly ? "verify" : TARGET.mode === "production" ? "bootstrap" : `restore-target-${TARGET.ref}`;
const RESULT_FILE = TEST ? TEST.resultFile : join(root, `deploy/production/${kind}-result.json`);
const result = { target: TARGET, mode: verifyOnly ? "verify-only" : "bootstrap", started_at: new Date().toISOString(), steps: {} };
const saveResult = () => { mkdirSync(dirname(RESULT_FILE), { recursive: true }); writeFileSync(RESULT_FILE, JSON.stringify(result, null, 1), { mode: 0o600 }); };
function stop(m) { result.outcome = `stopped: ${m}`; result.finished_at = new Date().toISOString(); saveResult(); fail(m); }

let owner = null; // closed in the finally below on every path
try {
// ── 1. Repository guards ─────────────────────────────────────────────────────────
step("Guards: repository, migration checksums and runner");
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" });
const head = git("rev-parse", "HEAD").stdout.trim();
if (git("status", "--porcelain", "--", "db").stdout.trim()) stop("db/ has uncommitted changes. Migrations must match the rehearsed files.");
const since = git("diff", "--name-only", REHEARSED_DB_COMMIT, "HEAD", "--", "db");
if (since.status !== 0) stop(`Cannot compare db/ with the rehearsed commit ${REHEARSED_DB_COMMIT}.`);
if (since.stdout.trim()) stop(`db/ differs from the rehearsed commit ${REHEARSED_DB_COMMIT}: ${since.stdout.trim()}`);
const files = readdirSync(join(root, "db/migrations")).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
if (files.join() !== Object.keys(EXPECTED_MIGRATIONS).join()) stop(`Migration set differs from the rehearsed set: ${files.join(", ")}`);
for (const f of files) if (sha256(readFileSync(join(root, "db/migrations", f))) !== EXPECTED_MIGRATIONS[f]) stop(`Checksum mismatch: ${f}`);
if (sha256(readFileSync(join(root, "db/migrate.ts"))) !== RUNNER_SHA) stop("Checksum mismatch: db/migrate.ts");
if (!existsSync(CA_FILE)) stop(`Missing CA certificate ${CA_FILE}`);
ok(`HEAD ${head.slice(0, 7)}; ${files.length} migration files and the runner match the rehearsed checksums`);
result.steps.guards = { head, rehearsed_db_commit: REHEARSED_DB_COMMIT, migrations: files, runner_sha256: RUNNER_SHA };

// ── 2. Management API (read-only GETs) ───────────────────────────────────────────
step(`Management API: ${TARGET.name} (${TARGET.ref})`);
let token = await io.hidden("  Supabase personal access token (hidden; press Enter to use your Supabase CLI login token): ");
if (!token && !TEST) {
  const f = join(homedir(), ".supabase/access-token"); // the CLI login token, not the project link
  if (existsSync(f)) token = readFileSync(f, "utf8").trim();
}
if (!token) stop("No Management API token. Create one at supabase.com → Account → Access Tokens, or log in with the Supabase CLI.");
let project;
try { project = await checkProject({ base: MGMT, token, ref: TARGET.ref, name: TARGET.name, poolerArg, ok }); } catch (e) { stop(e.message); }
token = null;
const poolerHost = project.pooler_host;
result.steps.project = project;

// ── 3. Owner connection (session pooler, verified TLS) and read-only preflight ───
const ca = readFileSync(TEST?.tls ? TEST.tls.caFile : CA_FILE, "utf8");
const userFor = (role) => (TEST ? role : `${role}.${TARGET.ref}`);
function client(role, password, port) {
  return new pg.Client({
    host: TEST ? TEST.host : poolerHost, port: TEST ? TEST.port : port, database: "postgres", user: userFor(role), password,
    ssl: TEST && !TEST.tls ? false : { ca, rejectUnauthorized: true, servername: TEST ? TEST.host : poolerHost },
    connectionTimeoutMillis: 15_000,
  });
}
const tlsRequired = !TEST || !!TEST.tls;

step(`Connect as postgres to ${TARGET.name} through the session pooler with verified TLS`);
const ownerPw = await io.hidden(`  Database password for "postgres" on ${TARGET.name} (hidden): `);
if (!ownerPw) stop("No password entered.");
owner = client("postgres", ownerPw, SESSION_PORT);
try { await owner.connect(); } catch (e) { stop(`Could not connect as postgres: ${e.code ?? ""} ${e.message}`); }
const one = async (sql, p) => (await owner.query(sql, p)).rows[0];
await owner.query("BEGIN READ ONLY");
const who = { ...(await one(`SELECT session_user u, current_database() db, current_setting('server_version_num')::int ver, current_setting('createrole_self_grant') csg,
  r.rolsuper su, r.rolbypassrls by, r.rolcreaterole cr, pg_has_role(session_user, 'pg_read_all_data', 'USAGE') reads_all FROM pg_roles r WHERE r.rolname = session_user`)), tls: tlsOf(owner) };
const pre = await one(`SELECT (SELECT count(*) FROM pg_namespace WHERE nspname = ANY($1))::int schemas, (SELECT count(*) FROM pg_roles WHERE rolname = ANY($2))::int roles,
  (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r','p','v','m','S','f'))::int public_relations`, [SCHEMAS, ROLES]);
await owner.query("ROLLBACK");
if (tlsRequired && !who.tls) stop("The connection is not TLS-encrypted with a verified certificate.");
if (who.u !== "postgres" || who.db !== "postgres" || who.su || !who.by || !who.cr) stop(`Unexpected migrator: ${JSON.stringify({ ...who, tls: undefined })}`);
if (Math.floor(who.ver / 10000) !== 17) stop(`Server is PostgreSQL ${who.ver}; the migrations were rehearsed on 17.`);
ok(`postgres on PostgreSQL ${who.ver}: NOSUPERUSER, BYPASSRLS, CREATEROLE; TLS ${who.tls ? "verified" : "off (rehearsal without TLS)"}; pg_read_all_data ${who.reads_all ? "held (not relied on)" : "not held"}`);
result.steps.preflight = { migrator: who, before: pre };

if (verifyOnly) {
  // ── Read-only re-check of an existing bootstrap (no writes, no prompts for login passwords) ──
  step("Verify (read-only)");
  let ver;
  try { ver = await verifyDatabase(owner, { files, expectEmpty: false }); } finally { await owner.end(); }
  let failedV = 0;
  for (const [name, pass] of ver.checks) { console.log(`  ${pass ? "✓" : "✗"} ${name}`); if (!pass) failedV++; }
  console.log(`  · data: ${ver.details.data.users} users, ${ver.details.data.workspaces} workspaces, ${ver.details.data.projects} projects`);
  result.steps.verification = { checks: ver.checks.map(([name, pass]) => ({ name, pass })), details: ver.details };
  result.finished_at = new Date().toISOString();
  result.outcome = failedV ? `verification found ${failedV} failed check(s)` : "verified";
  saveResult();
  console.log(`\n${failedV ? "✗" : "✓"} ${TARGET.name}: ${result.outcome}. Result: ${RESULT_FILE} (no secrets).`);
  return failedV ? 1 : 0;
}

if (pre.schemas || pre.roles || pre.public_relations) { await owner.end(); stop(`The database is not empty (Aitherly schemas ${pre.schemas}, Aitherly roles ${pre.roles}, relations in public ${pre.public_relations}). Nothing is overwritten.`); }
ok("empty: no Aitherly schemas or roles, no relations in public (no migration history)");

const confirm = await io.visible(`\n  Apply ${files.length} migrations to ${TARGET.name} (${TARGET.ref}) now? Type the project name to continue: `);
if (confirm !== TARGET.name) { await owner.end(); stop("Not confirmed. Nothing was written."); }

// ── 4. Migrations with the existing runner ───────────────────────────────────────
step("Run the existing migration runner (db/migrate.ts), all migrations in order");
const host = TEST ? TEST.host : poolerHost, port = TEST ? TEST.port : SESSION_PORT;
const ownerUrl = `postgresql://${encodeURIComponent(userFor("postgres"))}:${encodeURIComponent(ownerPw)}@${host}:${port}/postgres`;
const noPw = (role, p) => `postgresql://${encodeURIComponent(userFor(role))}@${host}:${p}/postgres`;
const childEnv = {
  ...process.env, NODE_ENV: "production", AITHERLY_ENV: "production", AITHERLY_PROCESS: "migrate",
  AITHERLY_DEMO_AUTH: "false", AITHERLY_LOCAL_BUILD: "false", DATABASE_OWNER_URL: ownerUrl,
  AITHERLY_MIGRATE_SKIP_ROLE_PASSWORDS: "true", // passwords are set below from hidden prompts
  // Required by the environment schema; never used to connect (no password).
  DATABASE_URL: noPw("app_login", TEST ? port : TXN_PORT), SITE_DATABASE_URL: noPw("site_login", TEST ? port : SESSION_PORT),
  ...(tlsRequired ? { DATABASE_SSL_CA_FILE: TEST?.tls ? TEST.tls.caFile : CA_FILE } : {}),
};
delete childEnv.DATABASE_SSL_CA;
const mig = spawnSync("pnpm", ["exec", "tsx", "migrate.ts"], { cwd: join(root, "db"), env: childEnv, encoding: "utf8" });
const migOut = `${mig.stdout}\n${mig.stderr}`.split(ownerPw).join("<redacted>").replace(/postgres(ql)?:\/\/[^\s@]+@/g, "postgres://<redacted>@");
const applied = [...migOut.matchAll(/\[migrate\] applied (\S+)/g)].map((m) => m[1]);
result.steps.migrations = { applied, exit: mig.status, role_passwords_skipped: /login role passwords not changed/.test(migOut) };
if (mig.status !== 0) {
  await owner.end();
  console.error(migOut.split("\n").filter((l) => /migrat|failed|error/i.test(l)).slice(-8).join("\n"));
  stop(`Migration runner failed. Last successful migration: ${applied.at(-1) ?? "none"}. Do not rerun; see the runbook.`);
}
if (!result.steps.migrations.role_passwords_skipped) { await owner.end(); stop("The runner did not confirm that login passwords were left unchanged."); }
for (const f of applied) console.log(`  · ${f}`);
ok(`${applied.length} migration(s) applied; login passwords untouched by the runner`);

// ── 5. Login role passwords (only a SCRAM verifier leaves this machine) ──────────
step("Set passwords for app_login and site_login");
console.log("  Generate each password in your password manager (24+ printable ASCII characters, no spaces), save it\n  there first, then paste it here. New values only: never reuse a staging password. Nothing is shown or stored.");
const loginPw = {};
for (const role of ["app_login", "site_login"]) {
  for (let attempt = 1; ; attempt++) {
    if (attempt > 5) { await owner.end(); stop(`Too many attempts for ${role}. Migrations are applied; do not rerun this script (it refuses a non-empty database). Ask for the reviewed password-only step in the runbook.`); }
    const a = await io.hidden(`  New password for ${role} (hidden): `);
    const b = await io.hidden(`  Repeat password for ${role} (hidden): `);
    if (a !== b) { console.log("  The two entries differ. Try again."); continue; }
    if (a.length < 24 || !/^[\x21-\x7e]+$/.test(a)) { console.log("  Use at least 24 printable ASCII characters without spaces."); continue; }
    if (a === ownerPw || Object.values(loginPw).includes(a)) { console.log("  Use a password that is not used for any other role."); continue; }
    loginPw[role] = a; break;
  }
  await owner.query(`ALTER ROLE ${role} PASSWORD ${owner.escapeLiteral(scramVerifier(loginPw[role]))}`);
  ok(`${role}: password set (SCRAM-SHA-256 verifier)`);
}
result.steps.passwords = { app_login: "set", site_login: "set", method: "client-side SCRAM-SHA-256 verifier" };

// ── 6. Verification (read-only, role-correct, catalogue ACLs) ────────────────────
step("Verify");
let ver;
try { ver = await verifyDatabase(owner, { files, expectEmpty: true }); } finally { await owner.end(); }
const checks = [...ver.checks];

// ── 7. Login tests over the pooler with verified TLS ─────────────────────────────
async function loginTest(role, p, probe) {
  const c = client(role, loginPw[role], p);
  try {
    await c.connect();
    const r = { ...(await c.query("SELECT current_user u")).rows[0], tls: tlsOf(c) };
    await c.query("BEGIN"); const ok2 = await probe(c); await c.query("ROLLBACK");
    return { ok: r.u === role && (!tlsRequired || r.tls === true) && ok2, user: r.u, tls: r.tls };
  } catch (e) { return { ok: false, error: `${e.code ?? ""} ${String(e.message).slice(0, 120)}` }; }
  finally { await c.end().catch(() => {}); }
}
const failClosed = async (c) => {
  let denied = false;
  try { await c.query("SELECT 1 FROM core.project LIMIT 1"); } catch (e) { denied = e.code === "42501"; }
  await c.query("ROLLBACK"); await c.query("BEGIN");
  await c.query("SET LOCAL ROLE app_core");
  return denied && (await c.query("SELECT count(*)::int n FROM core.project")).rows[0].n === 0;
};
const siteProbe = async (c) => { await c.query("SET LOCAL ROLE site_reader"); return (await c.query("SELECT 1 AS ok")).rows[0].ok === 1; };
const logins = {
  app_login_session_5432: await loginTest("app_login", SESSION_PORT, failClosed),
  site_login_session_5432: await loginTest("site_login", SESSION_PORT, siteProbe),
  ...(TEST ? {} : { app_login_transaction_6543: await loginTest("app_login", TXN_PORT, failClosed), site_login_transaction_6543: await loginTest("site_login", TXN_PORT, siteProbe) }),
};
for (const [k, r] of Object.entries(logins)) checks.push([`login ${k}${tlsRequired ? " with verified TLS" : ""}${k.startsWith("app_login") ? " (denied without SET LOCAL ROLE; fail-closed with it)" : " (site_reader reachable)"}`, r.ok]);
for (const k of Object.keys(loginPw)) loginPw[k] = null;

let failed = 0;
for (const [name, pass] of checks) { console.log(`  ${pass ? "✓" : "✗"} ${name}`); if (!pass) failed++; }
// details.migrations (names + applied_at) and details.row_counts are the evidence a later restore checks.
result.steps.verification = { checks: checks.map(([name, pass]) => ({ name, pass })), details: ver.details, logins };
result.finished_at = new Date().toISOString();
result.outcome = failed ? `completed with ${failed} failed check(s)` : "success";
saveResult();
console.log(`\n${failed ? "✗" : "✓"} Bootstrap of ${TARGET.name}: ${result.outcome}. Result: ${RESULT_FILE} (no secrets).`);
return failed ? 1 : 0;
} finally {
  if (owner && !owner._ending) await owner.end().catch(() => {});
}
});
