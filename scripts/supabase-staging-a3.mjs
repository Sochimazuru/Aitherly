// A3: first remote write to Supabase "aitherly-staging" (owner-approved 2026-11-13).
// Run by the OWNER in their own terminal (passwords are typed at hidden prompts and never
// leave this process):   node scripts/supabase-staging-a3.mjs
//
// Steps: guards (project, commit, checksums, Data API) → hidden postgres password → read-only
// preflight → explicit APPLY → existing migration runner over the session pooler (5432) with
// verified TLS → app_login / site_login passwords set like psql's \password (only a SCRAM
// verifier is sent) → read-only verification → TLS login tests → result file without secrets.
// It stops at the first failure and never repairs, resets, seeds or retries.
import { spawnSync } from "node:child_process";
import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { root } from "./env.mjs";

const pg = createRequire(join(root, "db/package.json"))("pg");

// ── Fixed target (staging only) ──────────────────────────────────────────────────
const REF = "jbjhkvvuhrxdzegmdeuo";
const NAME = "aitherly-staging";
const POOLER = "aws-0-eu-west-1.pooler.supabase.com";
const SESSION_PORT = 5432, TXN_PORT = 6543;
const CA_FILE = join(root, "deploy/certs/supabase-root-2021-ca.crt");
const EXPECTED_COMMIT_FILES = {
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
  "0016_auth.sql": null, // filled from the file at commit c9f0bd1 (verified below with git)
};
const RUNNER_SHA = "917e662f5bddd69b66c8192dec1d1993630ec04d46b01ebf5e4819296eceadc0";
const SCHEMAS = ["core", "billing", "audit", "runtime", "jobs", "infra", "agents", "design", "founder", "growth"];
const ROLES = ["aitherly_owner", "app_login", "site_login", "app_core", "app_billing", "app_audit", "app_runtime", "app_infra", "app_vault",
  "app_agents", "app_design", "app_founder", "app_growth", "app_auth", "site_reader", "site_writer"];
const LOGIN_MEMBERS = {
  app_login: ["app_agents", "app_audit", "app_auth", "app_billing", "app_core", "app_design", "app_founder", "app_growth", "app_infra", "app_runtime", "app_vault"],
  site_login: ["site_reader", "site_writer"],
};

// Test mode (local rehearsal of this script only): loopback target and scripted inputs.
const TEST = process.env.A3_TEST_TARGET ? JSON.parse(process.env.A3_TEST_TARGET) : null;
if (TEST && !["127.0.0.1", "localhost"].includes(TEST.host)) { console.error("A3_TEST_TARGET must be loopback"); process.exit(2); }
const testInputs = TEST ? [...TEST.inputs] : null;

const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const step = (m) => console.log(`\n▸ ${m}`);
const ok = (m) => console.log(`  ✓ ${m}`);
function stop(m) { console.error(`\n✗ STOPPED: ${m}\n  Nothing further was done.`); process.exit(1); }
const result = { project: NAME, ref: REF, started_at: new Date().toISOString(), steps: {} };
const saveResult = () => { mkdirSync(join(root, "deploy/staging"), { recursive: true }); writeFileSync(join(root, TEST ? "deploy/staging/a3-test-result.json" : "deploy/staging/a3-result.json"), JSON.stringify(result, null, 1)); };

// ── Hidden input (no echo, nothing written to history or logs) ───────────────────
function askHidden(prompt) {
  if (testInputs) return Promise.resolve(testInputs.shift() ?? "");
  return new Promise((resolve) => {
    const stdin = process.stdin;
    if (!stdin.isTTY) stop("Run this in an interactive terminal (hidden password prompts need a TTY).");
    process.stdout.write(prompt);
    stdin.setRawMode(true); stdin.resume(); stdin.setEncoding("utf8");
    let buf = "";
    const onData = (ch) => {
      for (const c of ch) {
        if (c === "\r" || c === "\n") { stdin.setRawMode(false); stdin.pause(); stdin.off("data", onData); process.stdout.write("\n"); return resolve(buf); }
        if (c === "\u0003") { process.stdout.write("\n"); process.exit(130); }
        if (c === "\u007f" || c === "\b") buf = buf.slice(0, -1); else buf += c;
      }
    };
    stdin.on("data", onData);
  });
}
async function askVisible(prompt) {
  if (testInputs) return testInputs.shift() ?? "";
  process.stdout.write(prompt);
  return new Promise((r) => { process.stdin.resume(); process.stdin.setEncoding("utf8"); process.stdin.once("data", (d) => { process.stdin.pause(); r(String(d).trim()); }); });
}

// SCRAM-SHA-256 verifier, computed locally exactly as psql's \password does (RFC 7677).
function scramVerifier(password) {
  const salt = randomBytes(16), iter = 4096;
  const salted = pbkdf2Sync(Buffer.from(password, "utf8"), salt, iter, 32, "sha256");
  const clientKey = createHmac("sha256", salted).update("Client Key").digest();
  const storedKey = createHash("sha256").update(clientKey).digest();
  const serverKey = createHmac("sha256", salted).update("Server Key").digest();
  return `SCRAM-SHA-256$${iter}:${salt.toString("base64")}$${storedKey.toString("base64")}:${serverKey.toString("base64")}`;
}

const ca = readFileSync(CA_FILE, "utf8");
const userFor = (role) => (TEST ? role : `${role}.${REF}`);
function client(role, password, port) {
  return new pg.Client({
    host: TEST ? TEST.host : POOLER, port: TEST ? TEST.port : port, database: "postgres", user: userFor(role), password,
    ssl: TEST ? false : { ca, rejectUnauthorized: true, servername: POOLER }, connectionTimeoutMillis: 15_000,
  });
}

/** Client-side TLS state: encrypted and the server certificate verified against the Supabase CA. */
const tlsOf = (c) => { const st = c.connection?.stream; return !!(st && st.encrypted && st.authorized); };

// ── 1. Guards ────────────────────────────────────────────────────────────────────
step("Guards: repository, checksums, Supabase project and Data API");
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" }).stdout.trim();
const head = git("rev-parse", "HEAD");
const dbDirty = git("status", "--porcelain", "--", "db");
if (dbDirty) stop("db/ has uncommitted changes. Migrations must match the rehearsed commit.");
const changedSince = git("diff", "--name-only", "c9f0bd1", "HEAD", "--", "db");
if (changedSince) stop(`db/ differs from the rehearsed commit c9f0bd1: ${changedSince}`);
EXPECTED_COMMIT_FILES["0016_auth.sql"] = sha256(spawnSync("git", ["show", "c9f0bd1:db/migrations/0016_auth.sql"], { cwd: root }).stdout);
const files = readdirSync(join(root, "db/migrations")).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
if (files.join() !== Object.keys(EXPECTED_COMMIT_FILES).join()) stop(`Migration set differs: ${files.join(", ")}`);
for (const f of files) if (sha256(readFileSync(join(root, "db/migrations", f))) !== EXPECTED_COMMIT_FILES[f]) stop(`Checksum mismatch: ${f}`);
if (sha256(readFileSync(join(root, "db/migrate.ts"))) !== RUNNER_SHA) stop("Checksum mismatch: db/migrate.ts");
ok(`HEAD ${head.slice(0, 7)}; 16 migration files and the runner match the rehearsed checksums`);
result.steps.guards = { head, migrations: files, checksums: EXPECTED_COMMIT_FILES, runner_sha256: RUNNER_SHA };

if (!TEST) {
  const linked = readFileSync(join(root, "supabase/.temp/project-ref"), "utf8").trim();
  if (linked !== REF) stop(`Supabase CLI is linked to ${linked}, not ${REF}.`);
  const tokenFile = join(homedir(), ".supabase/access-token");
  if (!existsSync(tokenFile)) stop("Supabase CLI is not authenticated (no access token).");
  const api = async (path) => (await fetch(`https://api.supabase.com/v1/projects/${REF}${path}`, { headers: { Authorization: `Bearer ${readFileSync(tokenFile, "utf8").trim()}` } })).json();
  const proj = await api("");
  if (proj.name !== NAME || proj.status !== "ACTIVE_HEALTHY") stop(`Project check failed (${proj.name}, ${proj.status}).`);
  const rest = await api("/postgrest");
  if (rest.db_schema !== "" && rest.db_schema !== "pg_pgrst_no_exposed_schemas") stop(`Data API is ENABLED (exposed: ${rest.db_schema}). Not changed under this approval.`);
  const sslEnf = await api("/ssl-enforcement");
  if (!sslEnf?.currentConfig?.database) stop("SSL enforcement is off.");
  ok(`Project ${NAME} (${REF}) healthy; CLI linked; Data API disabled; SSL enforced`);
  result.steps.project = { name: proj.name, region: proj.region, data_api: "disabled", ssl_enforced: true };
}

// ── 2. Owner password and read-only preflight ────────────────────────────────────
step("Connect as postgres through the session pooler (5432) with verified TLS");
const ownerPw = await askHidden(`  Database password for "postgres" on ${NAME} (hidden): `);
if (!ownerPw) stop("No password entered.");
const owner = client("postgres", ownerPw, SESSION_PORT);
try { await owner.connect(); } catch (e) { stop(`Could not connect as postgres: ${e.code ?? ""} ${e.message}`); }
const one = async (sql, p) => (await owner.query(sql, p)).rows[0];
await owner.query("BEGIN READ ONLY");
const who = { ...(await one("SELECT current_user u, (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) su, (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) by, (SELECT rolcreaterole FROM pg_roles WHERE rolname = current_user) cr, current_setting('createrole_self_grant') csg")), tls: tlsOf(owner) };
const pre = await one(`SELECT (SELECT count(*) FROM pg_namespace WHERE nspname = ANY($1))::int schemas, (SELECT count(*) FROM pg_roles WHERE rolname = ANY($2))::int roles,
  (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'schema_migrations')::int migtable`, [SCHEMAS, ROLES]);
await owner.query("ROLLBACK");
if (who.u !== "postgres" || who.su || !who.by || !who.cr) stop(`Unexpected migrator attributes: ${JSON.stringify(who)}`);
if (!TEST && !who.tls) stop("The connection is not encrypted.");
if (pre.schemas || pre.roles || pre.migtable) stop(`Aitherly objects already exist (schemas ${pre.schemas}, roles ${pre.roles}, migration table ${pre.migtable}). Not overwriting.`);
ok(`postgres: NOSUPERUSER, BYPASSRLS, CREATEROLE; TLS ${who.tls ? "verified" : "n/a (test)"}; no Aitherly schemas, roles or migration history`);
result.steps.preflight = { migrator: who, aitherly_objects_before: pre };

const confirm = await askVisible(`\n  Apply 16 migrations to ${NAME} (${REF}) now? Type APPLY to continue: `);
if (confirm !== "APPLY") stop("Not confirmed.");

// ── 3. Migrations with the existing runner ───────────────────────────────────────
step("Run the existing migration runner (db/migrate.ts)");
const ownerUrl = TEST
  ? `postgres://postgres:${encodeURIComponent(ownerPw)}@${TEST.host}:${TEST.port}/postgres`
  : `postgresql://${encodeURIComponent(`postgres.${REF}`)}:${encodeURIComponent(ownerPw)}@${POOLER}:${SESSION_PORT}/postgres`;
const childEnv = {
  ...process.env, NODE_ENV: TEST ? "test" : "production", AITHERLY_PROCESS: "migrate", AITHERLY_DEMO_AUTH: "false", AITHERLY_LOCAL_BUILD: "false",
  AITHERLY_PROVIDER_MODE: "mock", DATABASE_OWNER_URL: ownerUrl, AITHERLY_MIGRATE_SKIP_ROLE_PASSWORDS: "true",
  // Required by the environment schema; not used to connect (no password).
  DATABASE_URL: TEST ? `postgres://app_login@${TEST.host}:${TEST.port}/postgres` : `postgresql://${encodeURIComponent(`app_login.${REF}`)}@${POOLER}:${TXN_PORT}/postgres`,
  ...(TEST ? {} : { DATABASE_SSL_CA_FILE: CA_FILE }),
};
delete childEnv.DATABASE_SSL_CA;
const mig = spawnSync("pnpm", ["exec", "tsx", "migrate.ts"], { cwd: join(root, "db"), env: childEnv, encoding: "utf8" });
const migOut = `${mig.stdout}\n${mig.stderr}`.replace(/postgres(ql)?:\/\/[^\s@]+@/g, "postgres://<redacted>@");
const applied = [...migOut.matchAll(/\[migrate\] applied (\S+)/g)].map((m) => m[1]);
result.steps.migrations = { applied, exit: mig.status };
if (mig.status !== 0) {
  saveResult();
  console.error(migOut.split("\n").filter((l) => /migrate|failed|error/i.test(l)).slice(-8).join("\n"));
  stop(`Migration runner failed. Last successful migration: ${applied.at(-1) ?? "none"}.`);
}
for (const f of applied) console.log(`  · ${f}`);
ok(`${applied.length} migration(s) applied`);

// ── 4. Login role passwords (like \password: only a SCRAM verifier leaves this machine) ──
step("Set passwords for app_login and site_login");
console.log("  Generate each password in your password manager (24+ printable ASCII characters, no spaces),\n  save it there first, then paste it here. Nothing is shown or stored by this script.");
const loginPw = {};
for (const role of ["app_login", "site_login"]) {
  for (;;) {
    const a = await askHidden(`  New password for ${role} (hidden): `);
    const b = await askHidden(`  Repeat password for ${role} (hidden): `);
    if (a !== b) { console.log("  The two entries differ. Try again."); continue; }
    if (a.length < 24 || !/^[\x21-\x7e]+$/.test(a)) { console.log("  Use at least 24 printable ASCII characters without spaces."); continue; }
    if (a === ownerPw || Object.values(loginPw).includes(a)) { console.log("  Use a password that is not used for any other role."); continue; }
    loginPw[role] = a; break;
  }
  await owner.query(`ALTER ROLE ${role} PASSWORD ${owner.escapeLiteral(scramVerifier(loginPw[role]))}`);
  ok(`${role}: password set (SCRAM-SHA-256 verifier)`);
}
result.steps.passwords = { app_login: "set", site_login: "set", method: "client-side SCRAM-SHA-256 verifier" };

// ── 5. Verification (read-only) ──────────────────────────────────────────────────
step("Verify");
await owner.query("BEGIN READ ONLY");
const v = {};
v.migrations = (await owner.query("SELECT name FROM public.schema_migrations ORDER BY name")).rows.map((r) => r.name);
v.schemas = (await owner.query("SELECT nspname FROM pg_namespace WHERE nspname = ANY($1) ORDER BY 1", [SCHEMAS])).rows.map((r) => r.nspname);
v.roles = (await owner.query("SELECT rolname FROM pg_roles WHERE rolname = ANY($1) ORDER BY 1", [ROLES])).rows.map((r) => r.rolname);
v.tenant_tables = (await one("SELECT count(*)::int n FROM core.tenant_table")).n;
v.tenant_tables_not_forced = (await owner.query(`SELECT t.table_name FROM core.tenant_table t JOIN pg_class c ON c.oid = t.table_name::regclass
  WHERE NOT (c.relrowsecurity AND c.relforcerowsecurity) OR NOT EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname || '.' || p.tablename = t.table_name)`)).rows.map((r) => r.table_name);
v.owners = (await owner.query(`SELECT DISTINCT pg_get_userbyid(c.relowner) o FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = ANY($1)`, [SCHEMAS])).rows.map((r) => r.o);
v.login_roles = (await owner.query(`SELECT rolname, rolcanlogin, rolinherit, rolbypassrls, rolsuper, rolcreaterole, rolcreatedb FROM pg_roles WHERE rolname IN ('app_login','site_login') ORDER BY 1`)).rows;
v.login_memberships = {};
for (const r of ["app_login", "site_login"]) v.login_memberships[r] = (await owner.query(`SELECT g.rolname FROM pg_auth_members m JOIN pg_roles g ON g.oid = m.roleid JOIN pg_roles u ON u.oid = m.member WHERE u.rolname = $1 ORDER BY 1`, [r])).rows.map((x) => x.rolname);
v.login_owned_relations = (await one(`SELECT count(*)::int n FROM pg_class WHERE pg_get_userbyid(relowner) IN ('app_login','site_login')`)).n;
v.login_direct_grants = (await one(`SELECT count(*)::int n FROM information_schema.role_table_grants WHERE grantee IN ('app_login','site_login')`)).n;
v.only_owner_bypassrls = (await owner.query(`SELECT rolname FROM pg_roles WHERE rolbypassrls AND rolname = ANY($1)`, [ROLES])).rows.map((r) => r.rolname);
v.data_api_roles_privileges = (await one(`SELECT count(*)::int n FROM information_schema.role_table_grants WHERE grantee IN ('anon','authenticated','service_role','PUBLIC')
  AND (table_schema = ANY($1) OR (table_schema = 'public' AND table_name = 'schema_migrations'))`, [SCHEMAS])).n;
v.migrator_membership = await one(`SELECT m.inherit_option, m.set_option FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.member JOIN pg_roles g ON g.oid = m.roleid WHERE r.rolname = 'postgres' AND g.rolname = 'aitherly_owner' AND m.set_option`);
await owner.query("ROLLBACK");
await owner.end();

const checks = [
  ["16 migrations recorded, in order", v.migrations.join() === files.join()],
  ["10 Aitherly schemas exist", v.schemas.length === 10],
  ["16 Aitherly roles exist", v.roles.length === 16],
  [`forced RLS and a policy on all ${v.tenant_tables} tenant tables`, v.tenant_tables > 0 && v.tenant_tables_not_forced.length === 0],
  ["every Aitherly relation owned by aitherly_owner", v.owners.length === 1 && v.owners[0] === "aitherly_owner"],
  ["login roles: LOGIN, NOINHERIT, no BYPASSRLS/SUPERUSER/CREATEROLE/CREATEDB", v.login_roles.length === 2 && v.login_roles.every((r) => r.rolcanlogin && !r.rolinherit && !r.rolbypassrls && !r.rolsuper && !r.rolcreaterole && !r.rolcreatedb)],
  ["app_login memberships exactly the 11 module roles", v.login_memberships.app_login.join() === LOGIN_MEMBERS.app_login.join()],
  ["site_login memberships exactly site_reader, site_writer", v.login_memberships.site_login.join() === LOGIN_MEMBERS.site_login.join()],
  ["login roles own no relations and hold no direct table grants", v.login_owned_relations === 0 && v.login_direct_grants === 0],
  ["only aitherly_owner has BYPASSRLS", v.only_owner_bypassrls.join() === "aitherly_owner"],
  ["anon/authenticated/service_role/PUBLIC: no privileges on Aitherly tables or schema_migrations", v.data_api_roles_privileges === 0],
  ["migrator holds SET but not INHERIT on aitherly_owner", !!v.migrator_membership && v.migrator_membership.set_option && !v.migrator_membership.inherit_option],
];

// ── 6. Login tests over the pooler with verified TLS ─────────────────────────────
async function loginTest(role, port, probe) {
  const c = client(role, loginPw[role], port);
  try {
    await c.connect();
    const r = { ...(await c.query("SELECT current_user u")).rows[0], tls: tlsOf(c) };
    await c.query("BEGIN"); const p = await probe(c); await c.query("ROLLBACK");
    return { ok: r.u === role && (TEST || r.tls === true) && p, user: r.u, tls: r.tls };
  } catch (e) { return { ok: false, error: `${e.code ?? ""} ${String(e.message).slice(0, 120)}` }; }
  finally { await c.end().catch(() => {}); }
}
const failClosed = async (c) => {
  let denied = false;
  try { await c.query("SELECT 1 FROM core.project LIMIT 1"); } catch (e) { denied = e.code === "42501"; }
  await c.query("ROLLBACK"); await c.query("BEGIN");
  await c.query("SET LOCAL ROLE app_core");
  const n = (await c.query("SELECT count(*)::int n FROM core.project")).rows[0].n;
  return denied && n === 0;
};
const siteProbe = async (c) => { await c.query("SET LOCAL ROLE site_reader"); return (await c.query("SELECT 1 AS ok")).rows[0].ok === 1; };
const logins = {
  app_login_session_5432: await loginTest("app_login", SESSION_PORT, failClosed),
  site_login_session_5432: await loginTest("site_login", SESSION_PORT, siteProbe),
  ...(TEST ? {} : { app_login_transaction_6543: await loginTest("app_login", TXN_PORT, failClosed) }),
};
for (const [k, r] of Object.entries(logins)) checks.push([`login ${k}${TEST ? "" : " with verified TLS"}${k.startsWith("app_login") ? " (denied without SET LOCAL ROLE; fail-closed with it)" : " (site_reader reachable)"}`, r.ok]);
for (const k of Object.keys(loginPw)) loginPw[k] = null;

let failed = 0;
for (const [name, pass] of checks) { console.log(`  ${pass ? "✓" : "✗"} ${name}`); if (!pass) failed++; }
result.steps.verification = { checks: checks.map(([name, pass]) => ({ name, pass })), details: v, logins };
result.finished_at = new Date().toISOString();
result.outcome = failed ? `completed with ${failed} failed check(s)` : "success";
saveResult();
console.log(`\n${failed ? "✗" : "✓"} A3 ${result.outcome}. Result written to deploy/staging/${TEST ? "a3-test-result.json" : "a3-result.json"} (no secrets).`);
process.exit(failed ? 1 : 0);
