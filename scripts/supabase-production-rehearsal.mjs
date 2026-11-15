// Local rehearsal of the production bootstrap, read-only verification and (when PostgreSQL 17 client
// tools are present) the encrypted backup → verify → restore cycle, against DISPOSABLE PostgreSQL 17
// clusters. Nothing remote is contacted: the Management API is a loopback stand-in, every database is local.
//
// Clusters mirror Supabase: a non-superuser "postgres" (CREATEROLE CREATEDB REPLICATION BYPASSRLS) owning
// the "postgres" database, anon/authenticated/service_role with Supabase's default privileges on public,
// TLS-only access (hostssl; plaintext is refused, like SSL enforcement) with a local CA. Two variants:
//   "supabase": postgres inherits pg_read_all_data, as measured on aitherly-staging;
//   "strict":   postgres does NOT hold pg_read_all_data, proving the scripts never rely on it.
//
// Usage: node scripts/supabase-production-rehearsal.mjs [--keep]    (PG_BIN=<dir> to use specific client tools)
import { spawn, spawnSync } from "node:child_process";
import { chmodSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { root } from "./env.mjs";

const pg = createRequire(join(root, "db/package.json"))("pg");
const bin = join(createRequire(join(root, "package.json")).resolve("@embedded-postgres/linux-x64"), "..", "..", "native", "bin");
const PROD = { ref: "cgavsbzsvwvbpsjdmjef", name: "aitherly-production" };
const RESTORE = { ref: "restoretargetrehears", name: "aitherly-restore-rehearsal" };
const base = join(homedir(), ".cache/aitherly");
mkdirSync(base, { recursive: true });
const dir = mkdtempSync(join(base, "prod-rehearsal-"));
const keep = process.argv.includes("--keep");
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`); };
const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: "utf8", ...opts });
const secret = () => randomBytes(18).toString("base64url");
const ANSI = new RegExp(String.fromCharCode(27) + "\\[[0-9;]*m", "g");
const clusters = [];
const shmBefore = new Set(existsSync("/dev/shm") ? readdirSync("/dev/shm").filter((f) => f.startsWith("aitherly-db-")) : []);

// ── TLS material: a local CA and a server certificate for localhost ────────────
function makeCa(name) {
  const d = join(dir, name); mkdirSync(d);
  run("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", `/CN=${name} rehearsal CA`, "-keyout", join(d, "ca.key"), "-out", join(d, "ca.crt")]);
  return d;
}
const caDir = makeCa("ca"), otherCaDir = makeCa("other-ca");
const CA = join(caDir, "ca.crt");
writeFileSync(join(caDir, "san.cnf"), "subjectAltName=DNS:localhost,IP:127.0.0.1,IP:::1\n");
run("openssl", ["req", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=localhost", "-keyout", join(caDir, "server.key"), "-out", join(caDir, "server.csr")]);
run("openssl", ["x509", "-req", "-in", join(caDir, "server.csr"), "-CA", CA, "-CAkey", join(caDir, "ca.key"), "-CAcreateserial", "-days", "2", "-extfile", join(caDir, "san.cnf"), "-out", join(caDir, "server.crt")]);
spawnSync("chmod", ["600", join(caDir, "server.key")]);

// ── A disposable Supabase-like cluster (TLS only) ──────────────────────────────
async function cluster(port, { readAll }) {
  const data = join(dir, `data-${port}`);
  const pw = { admin: secret(), postgres: secret() };
  writeFileSync(join(dir, `pw-${port}`), pw.admin);
  let r = run(join(bin, "initdb"), ["-D", data, "-U", "supabase_admin", `--pwfile=${join(dir, `pw-${port}`)}`, "-A", "scram-sha-256", "-E", "UTF8", "--locale=C"]);
  if (r.status !== 0) throw new Error(`initdb: ${r.stderr}`);
  rmSync(join(dir, `pw-${port}`));
  writeFileSync(join(data, "pg_hba.conf"), "local all all scram-sha-256\nhostssl all all 127.0.0.1/32 scram-sha-256\nhostssl all all ::1/128 scram-sha-256\n");
  r = run(join(bin, "pg_ctl"), ["-D", data, "-o", `-p ${port} -k ${dir} -c listen_addresses=localhost -c shared_buffers=32MB -c max_connections=40 -c ssl=on -c ssl_cert_file=${join(caDir, "server.crt")} -c ssl_key_file=${join(caDir, "server.key")}`, "-l", join(dir, `log-${port}`), "-w", "start"]);
  if (r.status !== 0) {
    const log = existsSync(join(dir, `log-${port}`)) ? readFileSync(join(dir, `log-${port}`), "utf8").trim().split("\n").slice(-6).join(" | ") : "no log";
    throw new Error(`pg_ctl start on ${port}: ${r.stderr.trim()} :: ${log}`);
  }
  clusters.push(data);
  const ssl = { ca: readFileSync(CA, "utf8"), rejectUnauthorized: true, servername: "localhost" };
  const su = new pg.Client({ host: "localhost", port, user: "supabase_admin", password: pw.admin, database: "postgres", ssl });
  await su.connect();
  for (const sql of [
    `CREATE ROLE postgres NOSUPERUSER INHERIT CREATEROLE CREATEDB LOGIN REPLICATION BYPASSRLS PASSWORD '${pw.postgres}'`,
    `ALTER DATABASE postgres OWNER TO postgres`,
    `CREATE ROLE anon NOLOGIN NOINHERIT`, `CREATE ROLE authenticated NOLOGIN NOINHERIT`, `CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS`,
    `GRANT anon, authenticated, service_role TO postgres WITH ADMIN OPTION`,
    readAll ? `GRANT pg_signal_backend, pg_read_all_data TO postgres WITH ADMIN OPTION` : `GRANT pg_signal_backend TO postgres WITH ADMIN OPTION`,
    `CREATE SCHEMA extensions`, `CREATE EXTENSION pgcrypto WITH SCHEMA extensions`,
    `GRANT USAGE ON SCHEMA public, extensions TO anon, authenticated, service_role`,
    `GRANT ALL ON SCHEMA public TO postgres`,
    `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role`,
    `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role`,
    `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role`,
    `ALTER ROLE postgres SET search_path TO "$user", public, extensions`,
  ]) await su.query(sql);
  await su.end();
  return { port, pw, ssl, data };
}
/** Stops a cluster that is no longer needed (frees memory in WSL). */
function stopCluster(c) {
  run(join(bin, "pg_ctl"), ["-D", c.data, "-m", "fast", "-w", "stop"]);
  clusters.splice(clusters.indexOf(c.data), 1);
}
async function admin(c, sql) {
  const a = new pg.Client({ host: "localhost", port: c.port, user: "supabase_admin", password: c.pw.admin, database: "postgres", ssl: c.ssl });
  await a.connect();
  try { const r = await a.query(sql); return Array.isArray(r) ? r.at(-1).rows : r.rows; } finally { await a.end(); }
}

// ── Loopback stand-in for the Supabase Management API (two projects) ───────────
const TOKEN = secret();
let scenario = {};
const api = createServer((req, res) => {
  const send = (s, b) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(b)); };
  if (req.headers.authorization !== `Bearer ${TOKEN}` || scenario.unauthorized) return send(401, { message: "Unauthorized" });
  const m = req.url.match(/^\/v1\/projects\/([a-z]+)(\/.*)?$/);
  const proj = m && [PROD, RESTORE].find((p) => p.ref === m[1]);
  if (!proj) return send(404, { message: "not found" });
  const sub = m[2] ?? "";
  if (sub === "") return send(200, { id: proj.ref, organization_id: "org", name: scenario.name ?? proj.name, region: scenario.region ?? "eu-west-1", status: scenario.status ?? "ACTIVE_HEALTHY" });
  if (sub === "/postgrest") return send(200, { db_schema: scenario.dbSchema ?? "", max_rows: 1000 });
  if (sub === "/ssl-enforcement") return send(200, { currentConfig: { database: scenario.ssl ?? true }, appliedSuccessfully: true });
  if (sub === "/config/database/pooler") return send(200, [{ database_type: "PRIMARY", db_host: scenario.pooler ?? "aws-1-eu-west-1.pooler.supabase.com", db_port: 6543, db_user: `postgres.${proj.ref}`, pool_mode: "transaction" }]);
  send(404, { message: "not found" });
});
await new Promise((r) => api.listen(0, "127.0.0.1", r));
const mgmtBase = `http://127.0.0.1:${api.address().port}`;

function child(script, env, args) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [join(root, script), ...args], { cwd: root, env: { ...process.env, ...env } });
    let out = "";
    p.stdout.on("data", (d) => { out += d; }); p.stderr.on("data", (d) => { out += d; });
    p.on("close", (code) => resolve({ code, out }));
  });
}
/** Runs the bootstrap script as a child with scripted inputs. */
async function bootstrap(c, inputs, { tlsCa = CA, args = [], scen = {}, resultFile = join(dir, `result-${randomBytes(4).toString("hex")}.json`) } = {}) {
  scenario = scen;
  const r = await child("scripts/supabase-production-bootstrap.mjs", { PROD_BOOTSTRAP_TEST: JSON.stringify({ host: "localhost", port: c.port, mgmtBase, inputs, tls: { caFile: tlsCa }, resultFile }) }, args);
  scenario = {};
  return { ...r, resultFile, result: existsSync(resultFile) ? readFileSync(resultFile, "utf8") : "" };
}
const failedChecks = (r) => (r.result ? JSON.parse(r.result).steps?.verification?.checks ?? [] : []).filter((x) => !x.pass).map((x) => x.name);
async function aitherlyObjects(c) {
  return (await admin(c, `SELECT (SELECT count(*) FROM pg_namespace WHERE nspname IN ('core','billing'))::int s, (SELECT count(*) FROM pg_roles WHERE rolname LIKE 'app\\_%' OR rolname LIKE 'site\\_%' OR rolname = 'aitherly_owner')::int r,
    (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public')::int p`))[0];
}
const empty = (o) => o.s === 0 && o.r === 0 && o.p === 0;

const linkFile = join(root, "supabase/.temp/project-ref");
const hashOf = (f) => (existsSync(f) ? createHash("sha256").update(readFileSync(f)).digest("hex") : "absent");
const linkBefore = hashOf(linkFile);

try {
  // ── RAM-only plaintext storage (no client tools needed) ──
  const probeCode = `import { ramTmpDir } from ${JSON.stringify(join(root, "scripts/lib/supabase-ops.mjs"))}; import { rmSync, statSync } from "node:fs";
const d = ramTmpDir(process.argv[1]); console.log("dir", (statSync(d).mode & 0o777).toString(8)); rmSync(d, { recursive: true });`;
  const ramProbe = (b) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["--input-type=module", "-e", probeCode, b]);
    let out = ""; p.stdout.on("data", (d) => { out += d; }); p.stderr.on("data", (d) => { out += d; });
    p.on("close", (code) => resolve({ code, out }));
  });
  const shmOk = await ramProbe("/dev/shm");
  check("plaintext scratch: /dev/shm resolves to tmpfs and gives a private 0700 directory", shmOk.code === 0 && /dir 700/.test(shmOk.out), shmOk.out.trim().split("\n").pop());
  const diskRefused = await ramProbe(dir);
  check("plaintext scratch fails closed on a disk-backed path (no fallback)", diskRefused.code === 1 && /not RAM-backed tmpfs/.test(diskRefused.out));
  const missingRefused = await ramProbe(join(dir, "no-such-dir"));
  check("plaintext scratch fails closed when the RAM path is missing", missingRefused.code === 1 && /is not available/.test(missingRefused.out));

  const A = await cluster(54341, { readAll: true });
  const S = await cluster(54343, { readAll: false });
  const appPw = secret() + secret(), sitePw = secret() + secret();
  check("strict cluster: postgres does NOT hold pg_read_all_data", (await admin(S, "SELECT pg_has_role('postgres','pg_read_all_data','USAGE') x"))[0].x === false);

  let plainRefused = false;
  try { const c = new pg.Client({ host: "localhost", port: A.port, user: "postgres", password: A.pw.postgres, database: "postgres", ssl: false }); await c.connect(); await c.end(); }
  catch (e) { plainRefused = /no pg_hba.conf entry|SSL off/i.test(e.message); }
  check("cluster accepts TLS only (plaintext connection refused)", plainRefused);

  // ── Guards that must stop BEFORE any write ──
  const guard = async (label, opts, pattern, inputs = [TOKEN, A.pw.postgres, PROD.name]) => {
    const r = await bootstrap(A, inputs, opts);
    check(`guard: ${label}`, r.code === 1 && pattern.test(r.out) && empty(await aitherlyObjects(A)), r.out.match(/STOPPED: (.*)/)?.[1]?.slice(0, 90));
  };
  await guard("wrong project name", { scen: { name: "aitherly-staging" } }, /Project name mismatch/);
  await guard("wrong region", { scen: { region: "us-east-1" } }, /Region mismatch/);
  await guard("project not healthy", { scen: { status: "PAUSED" } }, /not ACTIVE_HEALTHY/);
  await guard("Data API enabled", { scen: { dbSchema: "public,graphql_public" } }, /Data API is ENABLED/);
  await guard("SSL enforcement off", { scen: { ssl: false } }, /SSL enforcement is not on/);
  await guard("pooler outside eu-west-1", { scen: { pooler: "aws-0-us-east-1.pooler.supabase.com" } }, /not an eu-west-1 Supabase pooler/);
  await guard("Management API token rejected", { scen: { unauthorized: true } }, /returned 401/);
  await guard("certificate from an untrusted CA", { tlsCa: join(otherCaDir, "ca.crt") }, /Could not connect as postgres/);
  await guard("wrong postgres password", {}, /Could not connect as postgres/, [TOKEN, "wrong-password", PROD.name]);
  await guard("confirmation not typed", {}, /Not confirmed/, [TOKEN, A.pw.postgres, "yes"]);
  await guard("restore target equal to production refused", { args: ["--restore-target", PROD.ref, "--restore-name", "x"] }, /never aitherly-production/);
  await guard("pooler-host argument outside eu-west-1", { args: ["--pooler-host", "aws-0-us-east-1.pooler.supabase.com"] }, /must be an eu-west-1 session pooler/);

  // ── Full bootstrap on both cluster variants ──
  let prodEvidence = "";
  const inputsFor = (c) => [TOKEN, c.pw.postgres, PROD.name, appPw, appPw + "x", "short", "short", appPw, appPw, sitePw, sitePw];
  for (const [label, c] of [["supabase-like (pg_read_all_data held)", A], ["strict (no pg_read_all_data)", S]]) {
    const r = await bootstrap(c, inputsFor(c));
    const res = r.result ? JSON.parse(r.result) : null;
    const vc = res?.steps?.verification?.checks ?? [];
    check(`bootstrap ${label}: success, all ${vc.length} checks pass`, r.code === 0 && vc.length >= 21 && vc.every((x) => x.pass), failedChecks(r).join("; ") || r.out.match(/STOPPED: (.*)/)?.[1]);
    check(`bootstrap ${label}: 21 migrations by the existing runner, passwords untouched by it`, res?.steps?.migrations?.applied?.length === 21 && res?.steps?.migrations?.role_passwords_skipped === true);
    check(`bootstrap ${label}: owner connection and logins over verified TLS`, res?.steps?.preflight?.migrator?.tls === true && Object.values(res?.steps?.verification?.logins ?? {}).every((l) => l.tls === true));
    check(`bootstrap ${label}: evidence recorded (migration history with applied_at, row count of every table)`, (res?.steps?.verification?.details?.migrations ?? []).every((m) => /Z$/.test(m.applied_at)) && Object.keys(res?.steps?.verification?.details?.row_counts ?? {}).length > 50);
    const leaked = [c.pw.postgres, appPw, sitePw, TOKEN].filter((s) => r.out.includes(s) || r.result.includes(s));
    check(`bootstrap ${label}: no password or token in output or result file`, leaked.length === 0, `${leaked.length} leaked`);
    if (c === S) prodEvidence = r.resultFile;
    if (c === A) {
      check("password confirmation mismatch was caught and re-asked", /The two entries differ/.test(r.out));
      check("weak password was rejected", /at least 24 printable/.test(r.out));
    }
  }
  check("result files are owner-only (mode 600)", readdirSync(dir).filter((f) => f.startsWith("result-")).every((f) => (statSync(join(dir, f)).mode & 0o077) === 0));

  const app = new pg.Client({ host: "localhost", port: S.port, user: "app_login", password: appPw, database: "postgres", ssl: S.ssl });
  await app.connect();
  let denied = false;
  try { await app.query("SELECT 1 FROM core.project"); } catch (e) { denied = e.code === "42501"; }
  await app.end();
  check("app_login connects with its new password and is denied without SET LOCAL ROLE", denied);

  // ── Never overwrite ──
  const again = await bootstrap(A, [TOKEN, A.pw.postgres, PROD.name]);
  const nMig = (await admin(A, "SELECT count(*)::int n FROM public.schema_migrations"))[0].n;
  check("a second run refuses (database not empty) and changes nothing", again.code === 1 && /not empty/.test(again.out) && nMig === 21);
  stopCluster(A); // the supabase-like cluster is not used after this point

  // ── --verify-only catches planted violations (proves the checks are not vacuous) ──
  const verify = (c) => bootstrap(c, [TOKEN, c.pw.postgres], { args: ["--verify-only"] });
  const clean = await verify(S);
  check("verify-only on the strict cluster: passes, read-only, no prompts for login passwords", clean.code === 0 && /verified/.test(clean.out), failedChecks(clean).join("; "));
  const plants = [
    ["table grant to anon", "GRANT SELECT ON core.project TO anon", "REVOKE SELECT ON core.project FROM anon", /anon\/authenticated\/service_role\/PUBLIC: no table or column privileges/],
    ["column grant to authenticated", "GRANT UPDATE (title) ON core.\"user\" TO authenticated", "REVOKE UPDATE (title) ON core.\"user\" FROM authenticated", /anon\/authenticated\/service_role\/PUBLIC: no table or column privileges/],
    ["direct table grant to app_login", "GRANT SELECT ON core.project TO app_login", "REVOKE SELECT ON core.project FROM app_login", /login roles own no relations and hold no direct/],
    ["table grant to app_admin", "GRANT SELECT ON core.project TO app_admin", "REVOKE SELECT ON core.project FROM app_admin", /app_admin: NOLOGIN, no BYPASSRLS, no table/],
    ["forced RLS removed", "ALTER TABLE core.project NO FORCE ROW LEVEL SECURITY", "ALTER TABLE core.project FORCE ROW LEVEL SECURITY", /forced RLS and a policy/],
  ];
  for (const [label, plant, undo, expect] of plants) {
    await admin(S, `SET ROLE aitherly_owner; ${plant}`);
    const r = await verify(S);
    await admin(S, `SET ROLE aitherly_owner; ${undo}`);
    const f = failedChecks(r);
    check(`verify-only detects ${label}`, r.code === 1 && f.length === 1 && expect.test(f[0]), f.join("; "));
  }
  const cleanAgain = await verify(S);
  check("verify-only passes again after the plants are reverted", cleanAgain.code === 0);


  // ── Failure injection: cleanup on every failure path (stand-in tools; no PostgreSQL client tools needed) ──
  const fake = join(dir, "fake"); mkdirSync(fake);
  const MARK = "PGDMP-PLAINTEXT-MARKER";
  const tool = (sub, name, body) => { mkdirSync(join(fake, sub), { recursive: true }); const f = join(fake, sub, name); writeFileSync(f, `#!/bin/bash\n${body}\n`); chmodSync(f, 0o755); return join(fake, sub); };
  const verLine = (n) => `[ "$1" = "--version" ] && { echo "${n} (PostgreSQL) 17.5"; exit 0; }`;
  const outArg = (flag) => `f=""; prev=""; for a in "$@"; do [ "$prev" = "${flag}" ] && f="$a"; prev="$a"; done`;
  const dumpFails = tool("dump-fails", "pg_dump", `${verLine("pg_dump")}\n${outArg("--file")}\nprintf '${MARK} partial' > "$f"; echo "pg_dump: error: injected failure" >&2; exit 1`);
  tool("dump-fails", "pg_restore", `${verLine("pg_restore")}\nexit 1`);
  const dumpOk = tool("dump-ok", "pg_dump", `${verLine("pg_dump")}\n${outArg("--file")}\nprintf '${MARK} complete' > "$f"; exit 0`);
  tool("dump-ok", "pg_restore", `${verLine("pg_restore")}\nif [ "$1" = "--list" ]; then for i in $(seq 1 400); do echo "$i; 0 0 TABLE DATA x y z"; done; exit 0; fi\necho "pg_restore: error: injected failure" >&2; exit 1`);
  const dumpSlow = tool("dump-slow", "pg_dump", `${verLine("pg_dump")}\n${outArg("--file")}\nprintf '${MARK} partial' > "$f"; exec sleep 8`);
  tool("dump-slow", "pg_restore", `${verLine("pg_restore")}\nexit 0`);
  const gpgEncFails = join(tool("gpg-enc-fails", "gpg", `[ "$1" = "--version" ] && { echo "gpg (GnuPG) 2.2"; exit 0; }\n${outArg("--output")}\nprintf 'partial ciphertext' > "$f"; echo "gpg: injected encryption failure" >&2; exit 2`), "gpg");
  const gpgDecFails = join(tool("gpg-dec-fails", "gpg", `[ "$1" = "--version" ] && { echo "gpg (GnuPG) 2.2"; exit 0; }\n${outArg("--output")}\nprintf '${MARK} partially decrypted' > "$f"; echo "gpg: injected decryption failure" >&2; exit 2`), "gpg");
  const gpgOk = join(tool("gpg-ok", "gpg", `[ "$1" = "--version" ] && { echo "gpg (GnuPG) 2.2"; exit 0; }\n${outArg("--output")}\ncp "\${@: -1}" "$f"`), "gpg");

  const injOut = join(dir, "inj-backups");
  const passFile0 = join(dir, "inj-pass"); writeFileSync(passFile0, secret(), { mode: 0o600 });
  // Test-only preload that disables the exit/signal cleanup backstop, so the finally blocks alone must clean up.
  const noBackstop = join(dir, "no-backstop.mjs");
  writeFileSync(noBackstop, `const on = process.on.bind(process); process.on = (ev, fn) => (["exit", "SIGINT", "SIGTERM", "SIGHUP"].includes(ev) ? process : on(ev, fn));\n`);
  let backstop = true;
  const bkInj = (cmd, c, inputs, extra, over) => child("scripts/supabase-production-backup.mjs", { PROD_BACKUP_TEST: JSON.stringify({ host: "localhost", port: c.port, caFile: CA, inputs, passphraseFile: passFile0, outDir: injOut, mgmtBase, ...over }),
    ...(backstop ? {} : { NODE_OPTIONS: `--import ${noBackstop}` }) }, [cmd, ...extra]);
  const newShm = () => readdirSync("/dev/shm").filter((f) => f.startsWith("aitherly-db-") && !shmBefore.has(f));
  const markerFiles = (d) => (existsSync(d) ? readdirSync(d, { recursive: true }).map((f) => join(d, String(f))).filter((f) => { try { return statSync(f).isFile() && readFileSync(f).includes(MARK); } catch { return false; } }) : []);
  const openConns = async (c) => (await admin(c, "SELECT count(*)::int n FROM pg_stat_activity WHERE application_name = 'aitherly-backup'"))[0].n;
  const cleanAfter = async (label, r, pattern, c) => {
    const shm = newShm(), outFiles = existsSync(injOut) ? readdirSync(injOut) : [], marks = [...markerFiles("/dev/shm"), ...markerFiles(injOut)];
    const conns = c ? await openConns(c) : 0;
    check(`failure injection${backstop ? "" : " (exit backstop disabled: finally blocks only)"}: ${label} → stops, no aitherly-db-* dir, no plaintext, no partial or unverified backup, no open connection`,
      r.code === 1 && pattern.test(r.out) && shm.length === 0 && outFiles.length === 0 && marks.length === 0 && conns === 0,
      `${r.out.match(/STOPPED: (.*)/)?.[1]?.slice(0, 60) ?? r.out.slice(-80)}; dirs ${shm.length}, files ${outFiles.join(",") || 0}, plaintext ${marks.length}, conns ${conns}`);
  };
  // A stand-in encrypted backup with a correct manifest, for the decryption and restore failures.
  const fakeDir = join(dir, "fake-backup"); mkdirSync(fakeDir);
  const fakeFile = join(fakeDir, "aitherly-production-fake.dump.gpg"); writeFileSync(fakeFile, randomBytes(256));
  const writeManifest = (extra) => writeFileSync(`${fakeFile}.manifest.json`, JSON.stringify({ file: "aitherly-production-fake.dump.gpg", sha256: createHash("sha256").update(readFileSync(fakeFile)).digest("hex"), ...extra }));
  writeManifest({ row_counts: {}, migrations: [], server_version_num: 170005 });
  let F = await cluster(54344, { readAll: false });
  let fEvidence = join(dir, "inj-restore-evidence.json");
  let fb = await bootstrap(F, [TOKEN, F.pw.postgres, RESTORE.name, appPw, appPw, sitePw, sitePw], { args: ["--restore-target", RESTORE.ref, "--restore-name", RESTORE.name], resultFile: fEvidence });
  let fev = JSON.parse(fb.result || "{}");
  writeManifest({ row_counts: fev.steps?.verification?.details?.row_counts ?? {}, migrations: fev.steps?.verification?.details?.migrations ?? [], server_version_num: fev.steps?.preflight?.migrator?.ver ?? 170005 });
  for (const mode of [true, false]) {
    backstop = mode;
    await cleanAfter("pg_dump fails after writing partial plaintext", await bkInj("backup", S, [S.pw.postgres], [], { pgBin: dumpFails }), /pg_dump failed/, S);
    await cleanAfter("gpg encryption fails after writing partial ciphertext", await bkInj("backup", S, [S.pw.postgres], [], { pgBin: dumpOk, gpgBin: gpgEncFails }), /gpg encryption failed/, S);
    await cleanAfter("database connection fails (wrong password)", await bkInj("backup", S, ["wrong-password"], [], { pgBin: dumpOk }), /Could not connect/, S);
    await cleanAfter("gpg decryption fails after writing partial plaintext (verify)", await bkInj("verify", S, [], ["--file", fakeFile], { pgBin: dumpOk, gpgBin: gpgDecFails }), /could not decrypt/, null);
    if (!mode) {
      // pg_restore emptied F's reference rows in the first pass; bootstrap a second fresh target.
      stopCluster(F);
      F = await cluster(54345, { readAll: false });
      fEvidence = join(dir, "inj-restore-evidence-2.json");
      fb = await bootstrap(F, [TOKEN, F.pw.postgres, RESTORE.name, appPw, appPw, sitePw, sitePw], { args: ["--restore-target", RESTORE.ref, "--restore-name", RESTORE.name], resultFile: fEvidence });
      fev = JSON.parse(fb.result || "{}");
      writeManifest({ row_counts: fev.steps?.verification?.details?.row_counts ?? {}, migrations: fev.steps?.verification?.details?.migrations ?? [], server_version_num: fev.steps?.preflight?.migrator?.ver ?? 170005 });
    }
    await cleanAfter("pg_restore fails (restore into a verified fresh target)", await bkInj("restore", F, [TOKEN, F.pw.postgres, RESTORE.name], ["--file", fakeFile, "--target-ref", RESTORE.ref, "--target-name", RESTORE.name], { pgBin: dumpOk, gpgBin: gpgOk, bootstrapResult: fEvidence }), /pg_restore failed/, F);
  }
  backstop = true;
  stopCluster(F); // the failure-injection restore targets are no longer needed
  // Interrupted while pg_dump holds plaintext in RAM: the exit hook removes it.
  const slow = spawn(process.execPath, [join(root, "scripts/supabase-production-backup.mjs"), "backup"], { cwd: root, env: { ...process.env, PROD_BACKUP_TEST: JSON.stringify({ host: "localhost", port: S.port, caFile: CA, inputs: [S.pw.postgres], passphraseFile: passFile0, outDir: injOut, pgBin: dumpSlow }) } });
  let slowOut = ""; slow.stdout.on("data", (d) => { slowOut += d; }); slow.stderr.on("data", (d) => { slowOut += d; });
  for (let i = 0; i < 100 && markerFiles("/dev/shm").length === 0; i++) await new Promise((r) => setTimeout(r, 100));
  const sawPlain = markerFiles("/dev/shm").length > 0;
  slow.kill("SIGTERM");
  const slowCode = await new Promise((r) => slow.on("close", r));
  check("interrupted (SIGTERM) while plaintext is in RAM → exit hook removes it", sawPlain && slowCode === 143 && newShm().length === 0 && markerFiles("/dev/shm").length === 0 && /Interrupted \(SIGTERM\)/.test(slowOut), `plaintext seen ${sawPlain}, exit ${slowCode}, dirs left ${newShm().length}`);

  // ── Static safety properties ──
  const src = readFileSync(join(root, "scripts/supabase-production-bootstrap.mjs"), "utf8").replace(/^\/\/.*$/gm, "");
  check("bootstrap never seeds, resets or calls the Supabase CLI", !/seed\.ts|--reset|db push|spawnSync\("supabase"|supabase\/\.temp/.test(src));
  check("Supabase CLI link file unchanged", hashOf(linkFile) === linkBefore, linkBefore === "absent" ? "no link file" : "hash equal");

  // ── Backup → verify → restore (needs PostgreSQL 17 client tools) ──
  const pgBin = process.env.PG_BIN ?? "";
  const ver = (t) => { const r = run(pgBin ? join(pgBin, t) : t, ["--version"]); return r.status === 0 ? Number(r.stdout.match(/(\d+)/)?.[1]) : null; };
  if ((ver("pg_dump") ?? 0) >= 17 && (ver("pg_restore") ?? 0) >= 17) {
    // Synthetic data in the disposable strict source (the seed's demo accounts never touch production).
    // db/seed.ts writes one flag through its owner connection without SET ROLE (fine for the local superuser it
    // was written for), so here its owner URL is this disposable cluster's superuser. db/ stays untouched, which
    // the bootstrap's "identical to the rehearsed commit" guard requires. The backup itself still runs as the
    // non-superuser "postgres" without pg_read_all_data.
    const seed = run("pnpm", ["exec", "tsx", "seed.ts"], { cwd: join(root, "db"), env: { ...process.env, NODE_ENV: "test", AITHERLY_PROCESS: "migrate", AITHERLY_PROVIDER_MODE: "mock", DATABASE_SSL_CA_FILE: CA,
      DATABASE_OWNER_URL: `postgres://supabase_admin:${encodeURIComponent(S.pw.admin)}@localhost:${S.port}/postgres`, DATABASE_URL: `postgres://app_login:${encodeURIComponent(appPw)}@localhost:${S.port}/postgres`,
      SITE_DATABASE_URL: `postgres://site_login:${encodeURIComponent(sitePw)}@localhost:${S.port}/postgres` } });
    // Useful lines: drop blanks, lone braces and dumped "key: undefined" properties of error objects.
    const tail = (t) => (t || "").replace(ANSI, "").split("\n").map((l) => l.trimEnd())
      .filter((l) => l.trim() && !/^\s*[{}[\]],?$/.test(l) && !/^\s*\w+: (undefined|null),?$/.test(l)).slice(-15);
    check("synthetic data loaded into the disposable strict source", seed.status === 0, seed.status === 0 ? "" : `exit ${seed.status}`);
    if (seed.status !== 0) console.log(`  seed stdout (last 15 lines):\n${tail(seed.stdout).map((l) => `    ${l}`).join("\n")}\n  seed stderr (last 15 lines):\n${tail(seed.stderr).map((l) => `    ${l}`).join("\n")}`);
    const passFile = join(dir, "backup-pass"); writeFileSync(passFile, secret(), { mode: 0o600 });
    const out = join(dir, "backups");
    const bk = (cmd, c, inputs, extra = [], over = {}) => child("scripts/supabase-production-backup.mjs", { PROD_BACKUP_TEST: JSON.stringify({ host: "localhost", port: c.port, caFile: CA, inputs, passphraseFile: passFile, outDir: out, pgBin, mgmtBase, ...over }) }, [cmd, ...extra]);

    // Concurrent writes during the backup: the manifest and the archive must still agree.
    let writing = true, writes = 0;
    const w = new pg.Client({ host: "localhost", port: S.port, user: "postgres", password: S.pw.postgres, database: "postgres", ssl: S.ssl });
    await w.connect();
    const writer = (async () => { while (writing) { await w.query("BEGIN; SET LOCAL ROLE aitherly_owner; INSERT INTO infra.product_event(name) VALUES ('rehearsal.write'); COMMIT"); writes++; } })();
    const b = await bk("backup", S, [S.pw.postgres]);
    writing = false; await writer; await w.end();
    check(`encrypted backup from the strict source under ${writes} concurrent writes, verified readable`, b.code === 0 && writes > 0, b.out.trim().split("\n").filter((l) => /✓|STOPPED/.test(l)).slice(-1)[0]);
    const file = readdirSync(out).find((f) => f.endsWith(".dump.gpg"));
    const manifest = file ? JSON.parse(readFileSync(join(out, `${file}.manifest.json`), "utf8")) : {};
    const liveEvents = Number((await admin(S, "SET ROLE aitherly_owner; SELECT count(*)::int n FROM infra.product_event"))[0].n);
    check("manifest counts come from one snapshot taken before later writes", Number(manifest.row_counts?.["infra.product_event"]) < liveEvents && manifest.snapshot_consistent === true, `${manifest.row_counts?.["infra.product_event"]} in manifest, ${liveEvents} live`);
    const head = file ? readFileSync(join(out, file)).subarray(0, 16).toString("latin1") : "";
    check("backup file is encrypted (no plaintext PGDMP header)", !!file && !head.includes("PGDMP"));
    check("backup directory 700, backup and manifest 600", (statSync(out).mode & 0o777) === 0o700 && [file, `${file}.manifest.json`].every((f) => (statSync(join(out, f)).mode & 0o777) === 0o600));
    const ramFail = await bk("backup", S, [S.pw.postgres], [], { ramBase: dir });
    check("backup refuses to run when the scratch path is not RAM-backed", ramFail.code === 1 && /not RAM-backed tmpfs/.test(ramFail.out));

    // Restore target: a fresh cluster bootstrapped in restore-target mode.
    const R = await cluster(54342, { readAll: false });
    const rEvidence = join(dir, "restore-target-evidence.json");
    const rb = await bootstrap(R, [TOKEN, R.pw.postgres, RESTORE.name, appPw, appPw, sitePw, sitePw], { args: ["--restore-target", RESTORE.ref, "--restore-name", RESTORE.name], resultFile: rEvidence });
    check("restore target bootstrapped in restore-target mode", rb.code === 0, failedChecks(rb).join("; "));
    const restoreArgs = ["--file", join(out, file ?? "missing"), "--target-ref", RESTORE.ref, "--target-name", RESTORE.name];
    // Row count of every Aitherly table in the target (read by the cluster superuser, outside the scripts under test).
    const targetState = async () => {
      const tables = (await admin(R, "SELECT quote_ident(n.nspname) || '.' || quote_ident(c.relname) q FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind IN ('r','p') AND n.nspname IN ('core','billing','audit','runtime','jobs','infra','agents','design','founder','growth') ORDER BY 1")).map((r) => r.q);
      const counts = await admin(R, `SELECT ${tables.map((t, i) => `(SELECT count(*) FROM ${t})::bigint c${i}`).join(", ")}`);
      return JSON.stringify(tables.map((t, i) => [t, counts[0][`c${i}`]]));
    };
    // Each refused attempt must leave the target exactly as it was when that attempt began.
    const refused = async (label, inputs, over, pattern, args = restoreArgs) => {
      const before = await targetState();
      if (over.scen) scenario = over.scen;
      const r = await bk("restore", R, inputs, args, over.test ?? {});
      scenario = {};
      check(`restore refused: ${label} (target untouched)`, r.code === 1 && pattern.test(r.out) && (await targetState()) === before, r.out.match(/STOPPED: (.*)/)?.[1]?.slice(0, 90));
    };
    await refused("production ref as target", [TOKEN], {}, /never over aitherly-production/, ["--file", join(out, file), "--target-ref", PROD.ref, "--target-name", PROD.name]);
    await refused("Management API reports another project name", [TOKEN], { scen: { name: "something-else" }, test: { bootstrapResult: rEvidence } }, /Project name mismatch/);
    await refused("evidence is a production-mode bootstrap", [TOKEN, R.pw.postgres], { test: { bootstrapResult: prodEvidence } }, /bootstrapped as a restore target/);
    await admin(R, "SET ROLE aitherly_owner; INSERT INTO infra.product_event(name) VALUES ('rehearsal.touch')");
    await refused("target changed since its bootstrap", [TOKEN, R.pw.postgres], { test: { bootstrapResult: rEvidence } }, /changed since its bootstrap/);
    await admin(R, "SET ROLE aitherly_owner; DELETE FROM infra.product_event WHERE name = 'rehearsal.touch'");
    await refused("confirmation not typed", [TOKEN, R.pw.postgres, "yes"], { test: { bootstrapResult: rEvidence } }, /Not confirmed/);

    const rs = await bk("restore", R, [TOKEN, R.pw.postgres, RESTORE.name], restoreArgs, { bootstrapResult: rEvidence });
    check("restore into the verified fresh target: every table's row count matches the manifest", rs.code === 0 && /row counts match/.test(rs.out), rs.out.match(/STOPPED: (.*)/)?.[1]);
    check("restore loads parents first, re-adds the cyclic foreign keys with their exact definitions and finds every foreign key identical",
      /restore order computed from \d+ foreign keys/.test(rs.out) && /re-added \d+ foreign key\(s\) with their exact definitions; every row validated/.test(rs.out) && /all \d+ foreign keys identical to before the restore/.test(rs.out),
      (rs.out.match(/re-added (\d+) foreign key/) ?? [])[0]);
    const rv = await bootstrap(R, [TOKEN, R.pw.postgres], { args: ["--verify-only", "--restore-target", RESTORE.ref, "--restore-name", RESTORE.name] });
    check("verify-only on the restored target passes (roles, grants, RLS, ownership intact)", rv.code === 0, failedChecks(rv).join("; "));

    const tamper = join(out, "tampered.dump.gpg"); writeFileSync(tamper, Buffer.concat([readFileSync(join(out, file)), Buffer.from("x")]));
    writeFileSync(`${tamper}.manifest.json`, readFileSync(join(out, `${file}.manifest.json`), "utf8").replace(file, "tampered.dump.gpg"));
    const vt = await bk("verify", S, [], ["--file", tamper]);
    check("a modified backup is rejected (SHA-256 mismatch)", vt.code === 1 && /SHA-256 mismatch/.test(vt.out));
    const leftovers = readdirSync("/dev/shm").filter((f) => f.startsWith("aitherly-db-") && !shmBefore.has(f));
    check("no plaintext left in /dev/shm", leftovers.length === 0, leftovers.join(","));
  } else {
    console.log("SKIP backup → verify → restore rehearsal: PostgreSQL 17 client tools (pg_dump, pg_restore) are not installed here.");
  }
} catch (e) {
  check("rehearsal completed without an unexpected error", false, String(e.stack ?? e.message).slice(0, 300));
} finally {
  api.close();
  for (const d of clusters) run(join(bin, "pg_ctl"), ["-D", d, "-m", "fast", "-w", "stop"]);
  if (!keep) rmSync(dir, { recursive: true, force: true });
  console.log(keep ? `[rehearsal] clusters stopped, kept at ${dir}` : "[rehearsal] clusters stopped and deleted");
}
const failed = results.filter((x) => !x.ok);
console.log(`[rehearsal] ${results.length - failed.length}/${results.length} checks passed`);
process.exitCode = failed.length ? 1 : 0;
