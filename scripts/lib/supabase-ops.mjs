// Shared helpers for the owner-run Supabase production scripts (bootstrap, backup, restore).
// Role context, by design of migration 0001 (GRANT aitherly_owner TO <migrator> WITH INHERIT FALSE, SET TRUE):
//  - "postgres" (the session user) reads catalogues and public.schema_migrations, which it created;
//  - Aitherly tables are read only after SET LOCAL ROLE aitherly_owner, which owns them.
// Nothing here relies on Supabase's default pg_read_all_data membership.
import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

export const REGION = "eu-west-1";
export const POOLER_RE = /^aws-\d+-eu-west-1\.pooler\.supabase\.com$/;
export const SCHEMAS = ["core", "billing", "audit", "runtime", "jobs", "infra", "agents", "design", "founder", "growth"];
export const MODULE_ROLES = ["app_agents", "app_audit", "app_auth", "app_billing", "app_core", "app_design", "app_founder", "app_growth", "app_infra", "app_runtime", "app_vault"];
export const ROLES = ["aitherly_owner", "app_login", "site_login", ...MODULE_ROLES, "app_admin", "site_reader", "site_writer"];
export const LOGIN_MEMBERS = { app_login: [...MODULE_ROLES, "app_admin"].sort(), site_login: ["site_reader", "site_writer"] };
export const MODEL_PRICE_ROWS = 9; // reference data: 5 rows from 0017, 4 OpenRouter rows from 0021

// ── Failure handling ─────────────────────────────────────────────────────────────
// fail() THROWS, so every finally block (closing connections, deleting plaintext and partial files)
// runs before the process ends. runMain() reports the error and exits only after that unwinding.
export class OpError extends Error {}
export function fail(m) { throw new OpError(m); }
export async function runMain(main) {
  let code = 1;
  try { code = (await main()) ?? 0; }
  catch (e) {
    if (e instanceof OpError) console.error(`\n✗ STOPPED: ${e.message}\n  Nothing further was done.`);
    else console.error(`\n✗ STOPPED: unexpected error: ${e?.message ?? e}`);
    code = 1;
  }
  process.exit(code); // after all finally blocks; also ends any lingering sockets
}

// Last line of defence for plaintext: tracked paths are removed synchronously when the process exits
// for ANY reason (normal end, process.exit, Ctrl-C, SIGTERM, SIGHUP). Normal paths remove them earlier.
const tracked = new Set();
let exitHooks = false;
export function trackForRemoval(path) {
  tracked.add(path);
  if (!exitHooks) {
    exitHooks = true;
    process.on("exit", () => { for (const p of tracked) { try { rmSync(p, { recursive: true, force: true }); } catch {} } });
    for (const [sig, n] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]]) process.on(sig, () => { console.error(`\n✗ Interrupted (${sig}); temporary files removed.`); process.exit(n); });
  }
  return path;
}
export function removeNow(path) { if (!path) return; rmSync(path, { recursive: true, force: true }); tracked.delete(path); }
/** Stop tracking a path that must survive (a completed, verified backup). */
export function keepPath(path) { tracked.delete(path); }

// ── Prompts (hidden input never echoes; test mode reads a scripted queue) ─────────
export function makeIo(testInputs) {
  const q = testInputs ? [...testInputs] : null;
  return {
    hidden(prompt) {
      if (q) return Promise.resolve(q.shift() ?? "");
      return new Promise((resolve) => {
        const stdin = process.stdin;
        if (!stdin.isTTY) fail("Run this in an interactive terminal (hidden prompts need a TTY).");
        process.stdout.write(prompt);
        stdin.setRawMode(true); stdin.resume(); stdin.setEncoding("utf8");
        let buf = "";
        const onData = (ch) => {
          for (const c of ch) {
            if (c === "\r" || c === "\n") { stdin.setRawMode(false); stdin.pause(); stdin.off("data", onData); process.stdout.write("\n"); return resolve(buf); }
            if (c === "\u0003") { process.stdout.write("\n"); process.exit(130); } // exit hook removes tracked temp paths
            if (c === "\u007f" || c === "\b") buf = buf.slice(0, -1); else buf += c;
          }
        };
        stdin.on("data", onData);
      });
    },
    visible(prompt) {
      if (q) return Promise.resolve(q.shift() ?? "");
      process.stdout.write(prompt);
      return new Promise((r) => { process.stdin.resume(); process.stdin.setEncoding("utf8"); process.stdin.once("data", (d) => { process.stdin.pause(); r(String(d).trim()); }); });
    },
  };
}

/** SCRAM-SHA-256 verifier computed locally, exactly as psql's \password does (RFC 7677). */
export function scramVerifier(password) {
  const salt = randomBytes(16), iter = 4096;
  const salted = pbkdf2Sync(Buffer.from(password, "utf8"), salt, iter, 32, "sha256");
  const clientKey = createHmac("sha256", salted).update("Client Key").digest();
  const storedKey = createHash("sha256").update(clientKey).digest();
  const serverKey = createHmac("sha256", salted).update("Server Key").digest();
  return `SCRAM-SHA-256$${iter}:${salt.toString("base64")}$${storedKey.toString("base64")}:${serverKey.toString("base64")}`;
}

/** Client-side TLS state: encrypted and the server certificate verified against the given CA. */
export const tlsOf = (c) => { const st = c.connection?.stream; return !!(st && st.encrypted && st.authorized); };

// ── Plaintext scratch space: RAM-backed or nothing ───────────────────────────────
/** Filesystem type of the mount that holds `path` (after resolving symlinks), from /proc/mounts. */
export function fsTypeOf(path) {
  const real = realpathSync(path);
  const mounts = readFileSync("/proc/mounts", "utf8").trim().split("\n").map((l) => l.split(" ")).map(([, mnt, type]) => ({ mnt: mnt.replace(/\\040/g, " "), type }));
  const m = mounts.filter((x) => real === x.mnt || real.startsWith(x.mnt === "/" ? "/" : `${x.mnt}/`)).sort((a, b) => b.mnt.length - a.mnt.length)[0];
  return { real, type: m?.type ?? "unknown", mount: m?.mnt ?? "?" };
}
/** A private (0700, owned by us) directory on tmpfs. Fails closed: never falls back to disk. */
export function ramTmpDir(base = "/dev/shm") {
  let info;
  try { info = fsTypeOf(base); } catch { fail(`${base} is not available. Plaintext backup data is only ever held in RAM (tmpfs); refusing to use disk.`); }
  if (info.type !== "tmpfs" && info.type !== "ramfs") fail(`${base} (${info.real}) is on ${info.type}, not RAM-backed tmpfs. Refusing to write plaintext backup data to disk.`);
  const d = trackForRemoval(mkdtempSync(join(info.real, "aitherly-db-")));
  const st = statSync(d);
  if ((st.mode & 0o777) !== 0o700 || st.uid !== process.getuid()) { removeNow(d); fail("Could not create a private RAM-backed directory (expected mode 0700, owned by you)."); }
  return d;
}
/** Group/other permission bits must be clear (fails on filesystems that ignore chmod, e.g. /mnt/c). */
export function assertPrivate(path, label) {
  const mode = statSync(path).mode & 0o777;
  if (mode & 0o077) fail(`${label} ${path} has mode ${mode.toString(8)}; it must not be readable by others. Use a Linux path such as ~/aitherly-backups (not /mnt/c).`);
}

// ── Management API (read-only GETs) ──────────────────────────────────────────────
/** Verifies project identity, region, status, Data API off and SSL enforcement on; returns the session pooler host. */
export async function checkProject({ base, token, ref, name, poolerArg, ok }) {
  const get = async (path, tolerant = false) => {
    let res;
    try { res = await fetch(`${base}/v1/projects/${ref}${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, signal: AbortSignal.timeout(20_000) }); }
    catch (e) { if (tolerant) return null; throw new Error(`Management API unreachable for ${path || "the project"} (${e.name}).`); }
    if (res.status !== 200) { if (tolerant) return null; throw new Error(`Management API returned ${res.status} for ${path || "the project"} (token valid for this project's organisation?).`); }
    return res.json();
  };
  const proj = await get("");
  const id = proj.id ?? proj.ref;
  if (id !== ref) throw new Error(`Project id mismatch: expected ${ref}, got ${id}.`);
  if (proj.name !== name) throw new Error(`Project name mismatch: expected ${name}, got ${proj.name}.`);
  if (proj.region !== REGION) throw new Error(`Region mismatch: expected ${REGION}, got ${proj.region}.`);
  if (proj.status !== "ACTIVE_HEALTHY") throw new Error(`Project status is ${proj.status}, not ACTIVE_HEALTHY.`);
  ok(`project id ${id}, name ${proj.name}, region ${proj.region}, ${proj.status}`);
  const rest = await get("/postgrest");
  if (!(rest.db_schema === "" || rest.db_schema === "pg_pgrst_no_exposed_schemas")) throw new Error(`The Data API is ENABLED (exposed schemas: ${rest.db_schema}). Disable it in Settings → Data API first.`);
  ok("Data API disabled (no exposed schemas)");
  const ssl = await get("/ssl-enforcement");
  if (ssl?.currentConfig?.database !== true || ssl?.appliedSuccessfully === false) throw new Error("SSL enforcement is not on. Enable it in Settings → Database → SSL Configuration first.");
  ok("SSL enforcement on (non-TLS connections are rejected)");
  // Tolerant: if this endpoint is unavailable, --pooler-host (Dashboard → Connect) is required instead.
  const pooler = await get("/config/database/pooler", true);
  const entry = Array.isArray(pooler) ? (pooler.find((p) => p.database_type === "PRIMARY") ?? pooler[0]) : null;
  const apiHost = entry?.db_host ?? null;
  if (apiHost && poolerArg && apiHost !== poolerArg) throw new Error(`--pooler-host ${poolerArg} differs from the project's pooler ${apiHost}.`);
  const host = poolerArg ?? apiHost;
  if (!host) throw new Error("Could not read the session pooler host. Copy it from Dashboard → Connect → Session pooler and pass --pooler-host <host>.");
  if (!POOLER_RE.test(host)) throw new Error(`Pooler host ${host} is not an ${REGION} Supabase pooler.`);
  if (entry?.db_user && entry.db_user !== `postgres.${ref}`) throw new Error(`Pooler user ${entry.db_user} does not belong to ${ref}.`);
  ok(`session pooler ${host}`);
  return { id, name: proj.name, region: proj.region, status: proj.status, data_api: "disabled", ssl_enforced: true, pooler_host: host };
}

// ── Database facts, each read in the role that is entitled to it ─────────────────
const UTC = `to_char(applied_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
/** As the session user (the migrator that created the table). Call inside a transaction with no role set. */
export async function migrationHistory(c) {
  return (await c.query(`SELECT name, ${UTC} AS applied_at FROM public.schema_migrations ORDER BY name`)).rows;
}
/** Row count of every Aitherly table, as aitherly_owner (SET LOCAL: the caller's transaction scopes it). */
export async function tableCounts(c) {
  await c.query("SET LOCAL ROLE aitherly_owner");
  const tables = (await c.query(`SELECT quote_ident(n.nspname) || '.' || quote_ident(c.relname) q, n.nspname || '.' || c.relname t
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind IN ('r','p') AND n.nspname = ANY($1) ORDER BY 2`, [SCHEMAS])).rows;
  const counts = {};
  for (const { q, t } of tables) counts[t] = String((await c.query(`SELECT count(*)::bigint n FROM ${q}`)).rows[0].n);
  await c.query("RESET ROLE");
  return counts;
}

/**
 * Read-only verification of a bootstrapped database. One REPEATABLE READ snapshot; catalogue and
 * migration history as the session user, Aitherly table contents as aitherly_owner. Grant checks
 * read the ACLs from the catalogue (aclexplode), so they never depend on which grants the current
 * role is allowed to see.
 */
export async function verifyDatabase(c, { files, expectEmpty = true }) {
  const rows = async (sql, p) => (await c.query(sql, p)).rows;
  const one = async (sql, p) => (await rows(sql, p))[0];
  const v = {};
  await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  try {
    v.session_user = (await one("SELECT session_user u")).u;
    v.migrations = await migrationHistory(c);
    v.migration_table_owner = (await one("SELECT pg_get_userbyid(relowner) o FROM pg_class WHERE oid = 'public.schema_migrations'::regclass")).o;
    v.schemas = (await rows("SELECT nspname FROM pg_namespace WHERE nspname = ANY($1) ORDER BY 1", [SCHEMAS])).map((r) => r.nspname);
    v.schema_owners = (await rows("SELECT DISTINCT pg_get_userbyid(nspowner) o FROM pg_namespace WHERE nspname = ANY($1)", [SCHEMAS])).map((r) => r.o);
    v.roles = (await rows("SELECT rolname FROM pg_roles WHERE rolname = ANY($1) ORDER BY 1", [ROLES])).map((r) => r.rolname);
    v.owners = (await rows(`SELECT DISTINCT pg_get_userbyid(c.relowner) o FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = ANY($1)`, [SCHEMAS])).map((r) => r.o);
    v.login_roles = await rows(`SELECT rolname, rolcanlogin, rolinherit, rolbypassrls, rolsuper, rolcreaterole, rolcreatedb, rolreplication FROM pg_roles WHERE rolname IN ('app_login','site_login') ORDER BY 1`);
    v.other_roles_that_can_login = (await rows(`SELECT rolname FROM pg_roles WHERE rolname = ANY($1) AND rolname NOT IN ('app_login','site_login') AND rolcanlogin`, [ROLES])).map((r) => r.rolname);
    v.login_memberships = {};
    for (const r of ["app_login", "site_login"]) v.login_memberships[r] = (await rows(`SELECT g.rolname FROM pg_auth_members m JOIN pg_roles g ON g.oid = m.roleid JOIN pg_roles u ON u.oid = m.member WHERE u.rolname = $1 ORDER BY 1`, [r])).map((x) => x.rolname);
    v.login_owned_relations = (await one(`SELECT count(*)::int n FROM pg_class WHERE pg_get_userbyid(relowner) IN ('app_login','site_login')`)).n;
    v.bypassrls_roles = (await rows(`SELECT rolname FROM pg_roles WHERE rolbypassrls AND rolname = ANY($1) ORDER BY 1`, [ROLES])).map((r) => r.rolname);
    v.migrator_membership = await one(`SELECT m.inherit_option, m.set_option FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.member JOIN pg_roles g ON g.oid = m.roleid WHERE r.rolname = session_user AND g.rolname = 'aitherly_owner' AND m.set_option`);
    // ACL-based grant checks (relation and column privileges), independent of the reader's role.
    const aclCount = async (grantees, includePublic, relWhere) => (await one(`
      WITH g AS (SELECT oid FROM pg_roles WHERE rolname = ANY($2) ${includePublic ? "UNION ALL SELECT 0::oid" : ""}),
      rel AS (SELECT c.oid, c.relacl FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE ${relWhere})
      SELECT (SELECT count(*) FROM rel, aclexplode(rel.relacl) a WHERE a.grantee IN (SELECT oid FROM g))::int
           + (SELECT count(*) FROM rel JOIN pg_attribute att ON att.attrelid = rel.oid, aclexplode(att.attacl) a WHERE a.grantee IN (SELECT oid FROM g))::int AS n`, [SCHEMAS, grantees])).n;
    const AITHERLY_OR_MIGRATIONS = "(n.nspname = ANY($1) OR c.oid = 'public.schema_migrations'::regclass)";
    v.data_api_privileges = await aclCount(["anon", "authenticated", "service_role"], true, AITHERLY_OR_MIGRATIONS);
    v.login_direct_privileges = await aclCount(["app_login", "site_login"], false, "(n.nspname = ANY($1) OR n.nspname = 'public')");
    v.app_admin_privileges = await aclCount(["app_admin"], false, "n.nspname = ANY($1)");
    v.data_api_schema_usage = (await rows(`SELECT r.rolname || ':' || n.nspname x FROM pg_namespace n CROSS JOIN pg_roles r
      WHERE r.rolname IN ('anon','authenticated','service_role') AND n.nspname = ANY($1) AND has_schema_privilege(r.rolname, n.nspname, 'USAGE')`, [SCHEMAS])).map((r) => r.x);
    v.app_admin = await one("SELECT rolcanlogin, rolbypassrls FROM pg_roles WHERE rolname = 'app_admin'");
    // Monthly AI ceiling: platform accounting reachable only through its definer functions.
    v.budget_tables = await rows(`SELECT c.relname, c.relrowsecurity AS rls, c.relforcerowsecurity AS forced FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'infra' AND c.relname IN ('ai_budget_month','ai_budget_reservation','ai_budget_alert') ORDER BY 1`);
    v.budget_table_grants = await aclCount(["app_core", "app_runtime", "app_infra", "app_admin", "app_billing", "app_login", "site_login"], true, "n.nspname = ANY($1) AND n.nspname = 'infra' AND c.relname LIKE 'ai\\_budget\\_%'");
    // Aitherly table contents: as the owner role.
    v.row_counts = await tableCounts(c);
    await c.query("SET LOCAL ROLE aitherly_owner");
    v.tenant_tables = (await one("SELECT count(*)::int n FROM core.tenant_table")).n;
    v.tenant_tables_not_forced = (await rows(`SELECT t.table_name FROM core.tenant_table t JOIN pg_class c ON c.oid = t.table_name::regclass
      WHERE NOT (c.relrowsecurity AND c.relforcerowsecurity) OR NOT EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname || '.' || p.tablename = t.table_name)`)).map((r) => r.table_name);
    v.data = await one(`SELECT (SELECT count(*) FROM core."user")::int users, (SELECT count(*) FROM core.workspace)::int workspaces, (SELECT count(*) FROM core.project)::int projects,
      (SELECT count(*) FROM core."user" WHERE is_demo OR demo_persona)::int demo_users, (SELECT count(*) FROM billing.plan)::int plans,
      (SELECT count(*) FROM billing.price_catalog)::int price_catalog, (SELECT count(*) FROM infra.model_price)::int model_prices`);
  } finally {
    await c.query("ROLLBACK");
  }
  const checks = [
    [`${files.length} migrations recorded, in order`, v.migrations.map((m) => m.name).join() === files.join()],
    ["public.schema_migrations owned by the migrator (session user)", v.migration_table_owner === v.session_user],
    [`${SCHEMAS.length} Aitherly schemas exist, owned by aitherly_owner`, v.schemas.length === SCHEMAS.length && v.schema_owners.join() === "aitherly_owner"],
    [`${ROLES.length} Aitherly roles exist`, v.roles.length === ROLES.length],
    [`forced RLS and a policy on all ${v.tenant_tables} tenant tables`, v.tenant_tables > 0 && v.tenant_tables_not_forced.length === 0],
    ["every Aitherly relation owned by aitherly_owner", v.owners.length === 1 && v.owners[0] === "aitherly_owner"],
    ["login roles: LOGIN, NOINHERIT, no BYPASSRLS/SUPERUSER/CREATEROLE/CREATEDB/REPLICATION", v.login_roles.length === 2 && v.login_roles.every((r) => r.rolcanlogin && !r.rolinherit && !r.rolbypassrls && !r.rolsuper && !r.rolcreaterole && !r.rolcreatedb && !r.rolreplication)],
    ["no other Aitherly role can log in", v.other_roles_that_can_login.length === 0],
    [`app_login memberships exactly the ${LOGIN_MEMBERS.app_login.length} module and admin roles`, v.login_memberships.app_login.join() === LOGIN_MEMBERS.app_login.join()],
    ["site_login memberships exactly site_reader, site_writer", v.login_memberships.site_login.join() === LOGIN_MEMBERS.site_login.join()],
    ["login roles own no relations and hold no direct table or column privileges (catalogue ACLs)", v.login_owned_relations === 0 && v.login_direct_privileges === 0],
    ["only aitherly_owner has BYPASSRLS", v.bypassrls_roles.join() === "aitherly_owner"],
    ["app_admin: NOLOGIN, no BYPASSRLS, no table or column privileges (catalogue ACLs)", !!v.app_admin && !v.app_admin.rolcanlogin && !v.app_admin.rolbypassrls && v.app_admin_privileges === 0],
    ["anon/authenticated/service_role/PUBLIC: no table or column privileges on Aitherly tables or schema_migrations (catalogue ACLs)", v.data_api_privileges === 0],
    ["anon/authenticated/service_role: no USAGE on any Aitherly schema", v.data_api_schema_usage.length === 0],
    ["monthly AI ceiling tables: forced RLS and no direct privileges for any application role (definer functions only)", v.budget_tables.length === 3 && v.budget_tables.every((t) => t.rls && t.forced) && v.budget_table_grants === 0],
    ["migrator holds SET but not INHERIT on aitherly_owner", !!v.migrator_membership && v.migrator_membership.set_option && !v.migrator_membership.inherit_option],
    [`reference data present (plans, price catalogue, ${MODEL_PRICE_ROWS} model prices)`, v.data.plans > 0 && v.data.price_catalog > 0 && v.data.model_prices === MODEL_PRICE_ROWS],
  ];
  if (expectEmpty) checks.push(["no demo or customer data: 0 users, 0 workspaces, 0 projects", v.data.users === 0 && v.data.workspaces === 0 && v.data.projects === 0 && v.data.demo_users === 0]);
  return { checks, details: v };
}
