// Manual, encrypted backups of Supabase "aitherly-production" (Free plan: no automatic backups or PITR)
// and restore into a NEW project. Run by the OWNER in their own interactive terminal.
//
//   node scripts/supabase-production-backup.mjs backup  [--out-dir ~/aitherly-backups] [--pooler-host <host>]
//   node scripts/supabase-production-backup.mjs verify  --file <backup.dump.gpg>
//   node scripts/supabase-production-backup.mjs restore --file <backup.dump.gpg> --target-ref <ref> --target-name <name> [--pooler-host <host>]
//
// backup:  verified-TLS session-pooler connection → one REPEATABLE READ snapshot, exported →
//          migration history (as the migrator) and every table's row count (as aitherly_owner) read
//          in that snapshot → pg_dump --snapshot=<that snapshot> --role=aitherly_owner, so the
//          manifest and the archive describe exactly the same state even under live traffic →
//          gpg AES-256 symmetric encryption (gpg asks for the passphrase) → SHA-256 manifest →
//          readability check. Plaintext exists only in a private tmpfs (RAM) directory and is deleted
//          at once; if no tmpfs is available the script refuses. Files are created owner-only.
// verify:  SHA-256 against the manifest, then the decrypted archive must list cleanly.
// restore: into a NEW project only (never aitherly-production). Before anything is written it requires
//          (1) the target's identity from the Management API (ref, name, region, healthy, Data API off,
//          SSL on, pooler), (2) the success result of `supabase-production-bootstrap.mjs
//          --restore-target <ref> --restore-name <name>` for exactly that project, and (3) that the
//          database still matches that result: same migration history (names and applied_at) and the
//          same row count in every table, i.e. untouched since the fresh bootstrap. Then it empties the
//          migration-inserted reference rows, restores all data in one transaction as aitherly_owner,
//          and compares every table's row count with the manifest.
// Requires PostgreSQL 17 client tools (pg_dump, pg_restore) and gpg. Never prints or stores secrets.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, createReadStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { root } from "./env.mjs";
import { POOLER_RE, SCHEMAS, assertPrivate, checkProject, fail, makeIo, migrationHistory, ramTmpDir, keepPath, removeNow, runMain, tableCounts, tlsOf, trackForRemoval } from "./lib/supabase-ops.mjs";

process.umask(0o077); // every file and directory this process creates is owner-only

const pg = createRequire(join(root, "db/package.json"))("pg");
const PRODUCTION = { ref: "cgavsbzsvwvbpsjdmjef", name: "aitherly-production" };
const SESSION_PORT = 5432;
const CA_FILE = join(root, "deploy/certs/supabase-root-2021-ca.crt");
const GPG_ENCRYPT = ["--symmetric", "--cipher-algo", "AES256", "--s2k-mode", "3", "--s2k-digest-algo", "SHA512", "--s2k-count", "65011712", "--compress-algo", "none"];

const [cmd, ...argv] = process.argv.slice(2);
const arg = (n) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined; };
const ok = (m) => console.log(`  ✓ ${m}`);

// Rehearsal only: loopback database with a local CA, loopback Management API, scripted inputs, a passphrase file.
const TEST = process.env.PROD_BACKUP_TEST ? JSON.parse(process.env.PROD_BACKUP_TEST) : null;
if (TEST) {
  const loop = (h) => ["127.0.0.1", "localhost"].includes(h);
  if (!loop(TEST.host) || (TEST.mgmtBase && !loop(new URL(TEST.mgmtBase).hostname))) { console.error("PROD_BACKUP_TEST must point at loopback"); process.exit(2); }
}
const io = makeIo(TEST?.inputs);
const BIN = TEST?.pgBin ?? process.env.PG_BIN ?? ""; // optional directory holding pg_dump/pg_restore 17
const RAM_BASE = TEST?.ramBase ?? "/dev/shm";
const GPG = TEST?.gpgBin ?? "gpg"; // rehearsal may substitute a failing stand-in

const tool = (name) => (BIN ? join(BIN, name) : name);
function toolMajor(name) {
  const r = spawnSync(tool(name), ["--version"], { encoding: "utf8" });
  if (r.status !== 0) return null;
  const m = r.stdout.match(/(\d+)(?:\.\d+)?/);
  return m ? Number(m[1]) : null;
}
function requireTools(needed) {
  for (const t of needed) {
    const major = toolMajor(t);
    if (major == null) fail(`${t} not found. Install the PostgreSQL 17 client tools (runbook section 4.2) or set PG_BIN to their directory.`);
    if (major < 17) fail(`${t} ${major} is too old; the server is PostgreSQL 17 (use client tools 17 or newer).`);
  }
  if (spawnSync(GPG, ["--version"]).status !== 0) fail("gpg not found (apt install gnupg).");
}
const sha256File = (f) => new Promise((res, rej) => { const h = createHash("sha256"); createReadStream(f).on("data", (d) => h.update(d)).on("end", () => res(h.digest("hex"))).on("error", rej); });
function run(bin, args, opts = {}) {
  return new Promise((res) => {
    const p = spawn(bin, args, { stdio: ["inherit", "inherit", "pipe"], ...opts });
    let err = "";
    p.stderr?.on("data", (d) => { err += d; });
    p.on("close", (code) => res({ code, err }));
  });
}
const gpgPass = () => (TEST ? ["--batch", "--yes", "--pinentry-mode", "loopback", "--passphrase-file", TEST.passphraseFile] : []);
const redact = (s, pw) => (pw ? s.split(pw).join("<redacted>") : s).trim().split("\n").slice(-3).join(" ");

function poolerHostArg(ref) {
  let h = arg("pooler-host");
  if (!h && ref === PRODUCTION.ref) {
    const f = join(root, "deploy/production/bootstrap-result.json");
    if (existsSync(f)) h = JSON.parse(readFileSync(f, "utf8")).steps?.project?.pooler_host;
  }
  if (TEST) return TEST.host;
  if (!h) fail("Pass --pooler-host <host> (Dashboard → Connect → Session pooler).");
  if (!POOLER_RE.test(h)) fail(`${h} is not an eu-west-1 Supabase session pooler host.`);
  return h;
}
function connInfo(ref, host) {
  return { user: TEST ? "postgres" : `postgres.${ref}`, port: TEST ? TEST.port : SESSION_PORT, host, caFile: TEST ? TEST.caFile : CA_FILE };
}
function pgClient(ci, password) {
  return new pg.Client({ host: ci.host, port: ci.port, database: "postgres", user: ci.user, password, connectionTimeoutMillis: 15_000, application_name: "aitherly-backup",
    ssl: { ca: readFileSync(ci.caFile, "utf8"), rejectUnauthorized: true, servername: ci.host } });
}
const libpqEnv = (ci, password) => ({ ...process.env, PGPASSWORD: password, PGSSLMODE: "verify-full", PGSSLROOTCERT: ci.caFile, PGCONNECT_TIMEOUT: "15", PGAPPNAME: "aitherly-backup" });
async function connect(ci, password) {
  const c = pgClient(ci, password);
  try { await c.connect(); } catch (e) { await c.end().catch(() => {}); fail(`Could not connect: ${e.code ?? ""} ${e.message}`); }
  if (!tlsOf(c)) { await c.end().catch(() => {}); fail("The connection is not TLS-verified."); }
  return c;
}
/** Runs fn with a connected client and always closes it (rolling back anything still open). */
async function withClient(ci, password, fn) {
  const c = await connect(ci, password);
  try { return await fn(c); }
  finally { await c.query("ROLLBACK").catch(() => {}); await c.end().catch(() => {}); }
}
/** Migration history (as the migrator) and row counts (as aitherly_owner) in one read-only snapshot. */
async function snapshotFacts(c) {
  await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  try {
    const server_version_num = Number((await c.query("SHOW server_version_num")).rows[0].server_version_num);
    const migrations = await migrationHistory(c);
    const row_counts = await tableCounts(c);
    return { server_version_num, migrations, row_counts };
  } finally { await c.query("ROLLBACK"); }
}

/** Every foreign key on Aitherly tables, with its exact definition (catalogue read; any role). */
const FK_SQL = `SELECT cn.nspname || '.' || cc.relname child, pn.nspname || '.' || pc.relname parent, k.conname,
  quote_ident(cn.nspname) || '.' || quote_ident(cc.relname) qchild, quote_ident(k.conname) qname, pg_get_constraintdef(k.oid) def
  FROM pg_constraint k JOIN pg_class cc ON cc.oid = k.conrelid JOIN pg_namespace cn ON cn.oid = cc.relnamespace
  JOIN pg_class pc ON pc.oid = k.confrelid JOIN pg_namespace pn ON pn.oid = pc.relnamespace
  WHERE k.contype = 'f' AND cn.nspname = ANY($1)`;

/**
 * Rewrites a `pg_restore --list` so TABLE DATA entries come parents-first by foreign key (Kahn's algorithm,
 * alphabetical among equals; self-references are fine within one COPY). Other entries keep their order after
 * the table data. Foreign keys that form a cycle between tables cannot be satisfied by any load order without
 * a superuser; they are returned as `deferred`: dropped on the restore target just before the load and
 * re-added with their exact definitions afterwards, which re-validates every row.
 */
export function restoreOrder(listing, fks) {
  const lines = listing.split("\n");
  const data = new Map(), other = [];
  for (const l of lines) {
    const m = l.match(/^\s*\d+;\s+\d+\s+\d+\s+TABLE DATA\s+(\S+)\s+(\S+)\s/);
    if (m) data.set(`${m[1]}.${m[2]}`, l); else other.push(l);
  }
  const edges = fks.filter((k) => k.child !== k.parent && data.has(k.child) && data.has(k.parent));
  const deferred = [];
  const order = [], done = new Set();
  while (order.length < data.size) {
    const active = edges.filter((k) => !deferred.includes(k));
    const ready = [...data.keys()].filter((t) => !done.has(t) && active.every((k) => k.child !== t || done.has(k.parent))).sort();
    if (ready.length) { for (const t of ready) { order.push(t); done.add(t); } continue; }
    // Only a cycle remains among the unplaced tables: defer the foreign keys between them.
    const left = new Set([...data.keys()].filter((t) => !done.has(t)));
    const cyc = active.filter((k) => left.has(k.child) && left.has(k.parent));
    if (!cyc.length) fail("Could not order the restore (no ready table and no cycle). Nothing was written.");
    deferred.push(...cyc);
  }
  return { list: [...order.map((t) => data.get(t)), ...other].join("\n") + "\n", deferred };
}

// ── backup ───────────────────────────────────────────────────────────────────────
async function backup() {
  requireTools(["pg_dump", "pg_restore"]);
  const outDir = resolve(arg("out-dir") ?? (TEST ? TEST.outDir : join(homedir(), "aitherly-backups")));
  if (outDir === root || outDir.startsWith(`${root}/`)) fail("The backup directory must be outside the repository.");
  mkdirSync(outDir, { recursive: true, mode: 0o700 });
  chmodSync(outDir, 0o700);
  assertPrivate(outDir, "Backup directory");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const name = `${PRODUCTION.name}-${stamp}.dump.gpg`;
  const out = join(outDir, name), part = `${out}.part`, manifestPath = `${out}.manifest.json`;
  const tmp = ramTmpDir(RAM_BASE); // fail closed before any connection if no RAM-backed space exists
  trackForRemoval(part);
  let complete = false;
  try {
    const ci = connInfo(PRODUCTION.ref, poolerHostArg(PRODUCTION.ref));
    console.log(`\n▸ Back up ${PRODUCTION.name} (${PRODUCTION.ref}) from ${ci.host}:${ci.port} with verified TLS`);
    const password = await io.hidden(`  Database password for "postgres" on ${PRODUCTION.name} (hidden): `);
    if (!password) fail("No password entered.");
    const plain = join(tmp, "db.dump");
    const dumpMajor = toolMajor("pg_dump");
    // One snapshot for the manifest facts and the dump: exported here, imported by pg_dump, held open until it finishes.
    const f = await withClient(ci, password, async (c) => {
      await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      const snapshot = (await c.query("SELECT pg_export_snapshot() s")).rows[0].s;
      const server_version_num = Number((await c.query("SHOW server_version_num")).rows[0].server_version_num);
      const migrations = await migrationHistory(c);   // as the migrator, which created the table
      const row_counts = await tableCounts(c);        // as aitherly_owner
      if (Math.floor(server_version_num / 10000) > dumpMajor) fail(`pg_dump ${dumpMajor} is older than the server (${server_version_num}).`);
      ok(`connected; PostgreSQL ${server_version_num}; ${migrations.length} migrations; ${Object.keys(row_counts).length} tables counted in snapshot ${snapshot}`);
      const d = await run(tool("pg_dump"), ["--host", ci.host, "--port", String(ci.port), "--username", ci.user, "--dbname", "postgres", "--no-password",
        "--role", "aitherly_owner", "--snapshot", snapshot, "--format", "custom", "--compress", "6", ...SCHEMAS.flatMap((s) => ["--schema", s]), "--file", plain], { env: libpqEnv(ci, password) });
      if (d.code !== 0) fail(`pg_dump failed: ${redact(d.err, password)}`);
      return { server_version_num, migrations, row_counts, snapshot_consistent: true };
    });
    chmodSync(plain, 0o600);
    ok(`pg_dump complete from the same snapshot, as aitherly_owner (${statSync(plain).size} bytes, plaintext in RAM only)`);
    console.log("  gpg will now ask for the backup passphrase (keep it in your password manager, separate from database passwords).");
    const g = await run(GPG, [...gpgPass(), ...GPG_ENCRYPT, "--output", part, plain]);
    if (g.code !== 0) fail(`gpg encryption failed: ${redact(g.err)}`);
    removeNow(tmp); // plaintext gone before anything else happens
    renameSync(part, out);
    trackForRemoval(out); trackForRemoval(manifestPath); // removed again unless the backup completes and verifies
    const manifest = {
      file: name, bytes: statSync(out).size, sha256: await sha256File(out), created_at: new Date().toISOString(),
      project: PRODUCTION, schemas: SCHEMAS, format: "pg_dump custom (role aitherly_owner, exported snapshot), gpg symmetric AES256 (S2K SHA512)", pg_dump_major: dumpMajor, ...f,
    };
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 1), { mode: 0o600 });
    assertPrivate(out, "Backup file"); assertPrivate(manifestPath, "Manifest");
    ok(`encrypted backup ${out} (mode 600)`);
    ok(`manifest ${manifestPath} (mode 600; sha256 ${manifest.sha256.slice(0, 16)}…; no secrets)`);
    await verifyFile(out);
    complete = true;
  } finally {
    removeNow(tmp); removeNow(part);
    if (complete) { keepPath(out); keepPath(manifestPath); } // the verified backup survives exit
    else { removeNow(out); removeNow(manifestPath); }        // never leave an unverified or partial backup
  }
  console.log(`\nNext: copy BOTH files off-site (runbook section 4.5), then record the backup in the log.`);
}

// ── verify ───────────────────────────────────────────────────────────────────────
async function verifyFile(file) {
  requireTools(["pg_restore"]);
  const manifest = JSON.parse(readFileSync(`${file}.manifest.json`, "utf8"));
  if (manifest.file !== basename(file)) fail("The manifest belongs to a different file.");
  if ((await sha256File(file)) !== manifest.sha256) fail("SHA-256 mismatch: the backup file is damaged or not the one in the manifest.");
  ok("SHA-256 matches the manifest");
  const tmp = ramTmpDir(RAM_BASE), plain = join(tmp, "db.dump");
  try {
    const g = await run(GPG, [...gpgPass(), "--quiet", "--decrypt", "--output", plain, file]);
    if (g.code !== 0) fail("gpg could not decrypt the backup (wrong passphrase or damaged file).");
    const l = spawnSync(tool("pg_restore"), ["--list", plain], { encoding: "utf8" });
    if (l.status !== 0) fail("pg_restore cannot read the decrypted archive.");
    const dataEntries = (l.stdout.match(/ TABLE DATA /g) ?? []).length;
    if (dataEntries < Object.keys(manifest.row_counts).length) fail(`The archive lists ${dataEntries} table data entries; the manifest has ${Object.keys(manifest.row_counts).length} tables.`);
    ok(`decrypts and lists cleanly (${dataEntries} table data entries)`);
  } finally { removeNow(tmp); }
  return manifest;
}

// ── restore (into a NEW, freshly bootstrapped project only) ───────────────────────
async function restore() {
  requireTools(["pg_restore"]);
  const file = resolve(arg("file") ?? fail("--file is required"));
  const ref = arg("target-ref"), name = arg("target-name");
  if (!ref || !name) fail("--target-ref and --target-name are required.");
  if (ref === PRODUCTION.ref || name === PRODUCTION.name) fail("Restore only into a NEW project, never over aitherly-production.");
  if (!/^[a-z]{20}$/.test(ref)) fail("--target-ref must be a 20-letter Supabase project ref.");
  const manifest = await verifyFile(file);

  // (1) Identity of the target project, read-only, from the Management API.
  console.log(`\n▸ Restore target ${name} (${ref}): identity`);
  let token = await io.hidden("  Supabase personal access token (hidden; press Enter to use your Supabase CLI login token): ");
  if (!token && !TEST) { const t = join(homedir(), ".supabase/access-token"); if (existsSync(t)) token = readFileSync(t, "utf8").trim(); }
  if (!token) fail("No Management API token.");
  const project = await checkProject({ base: TEST ? TEST.mgmtBase : "https://api.supabase.com", token, ref, name, poolerArg: TEST ? undefined : arg("pooler-host"), ok })
    .catch((e) => fail(e.message));
  token = null;

  // (2) Evidence that this exact project was freshly bootstrapped as a restore target.
  const evidenceFile = TEST?.bootstrapResult ?? join(root, `deploy/production/restore-target-${ref}-result.json`);
  if (!existsSync(evidenceFile)) fail(`No bootstrap evidence for ${ref} (${evidenceFile}). Bootstrap the target first with --restore-target ${ref} --restore-name ${name}.`);
  const ev = JSON.parse(readFileSync(evidenceFile, "utf8"));
  const evChecks = [
    ["bootstrap outcome success", ev.outcome === "success"],
    ["bootstrapped as a restore target", ev.mode === "bootstrap" && ev.target?.mode === "restore-target"],
    ["same project ref and name", ev.target?.ref === ref && ev.target?.name === name && ev.steps?.project?.id === ref],
    ["same session pooler", TEST || ev.steps?.project?.pooler_host === project.pooler_host],
    ["bootstrapped with the backup's migrations", (ev.steps?.verification?.details?.migrations ?? []).map((m) => m.name).join() === manifest.migrations.map((m) => m.name ?? m).join()],
    ["no customer data at bootstrap", ev.steps?.verification?.details?.data?.users === 0 && ev.steps?.verification?.details?.data?.workspaces === 0],
  ];
  const badEv = evChecks.filter(([, p]) => !p).map(([n]) => n);
  if (badEv.length) fail(`Bootstrap evidence does not match this restore: ${badEv.join("; ")}.`);
  ok(`bootstrap evidence: ${evChecks.map(([n]) => n).join("; ")}`);

  // (3) The database is still exactly as that bootstrap left it. Everything that can refuse runs before any write.
  const ci = connInfo(ref, TEST ? TEST.host : project.pooler_host);
  const password = await io.hidden(`  Database password for "postgres" on ${name} (hidden): `);
  const tmp = ramTmpDir(RAM_BASE), plain = join(tmp, "db.dump"), listFile = join(tmp, "restore-order.list");
  let fksBefore = [], deferred = [];
  try {
    const g = await run(GPG, [...gpgPass(), "--quiet", "--decrypt", "--output", plain, file]);
    if (g.code !== 0) fail("gpg could not decrypt the backup.");
    const listing = spawnSync(tool("pg_restore"), ["--list", plain], { encoding: "utf8" });
    if (listing.status !== 0) fail("pg_restore cannot read the decrypted archive.");

    await withClient(ci, password, async (c) => {
      const now = await snapshotFacts(c);
      const sameHistory = JSON.stringify(now.migrations) === JSON.stringify(ev.steps.verification.details.migrations);
      const changed = Object.keys({ ...now.row_counts, ...ev.steps.verification.details.row_counts }).filter((t) => now.row_counts[t] !== ev.steps.verification.details.row_counts[t]);
      if (!sameHistory) fail("The target's migration history (names and applied_at) differs from its bootstrap evidence. Not this fresh restore target.");
      if (changed.length) fail(`The target changed since its bootstrap (${changed.slice(0, 5).join(", ")}). Restore only into an untouched, freshly bootstrapped project.`);
      if (Math.floor(now.server_version_num / 10000) < Math.floor(manifest.server_version_num / 10000)) fail("The target's PostgreSQL is older than the backup's.");
      ok("database matches its bootstrap evidence exactly: same migration history, same row count in every table");

      // Load order: a data-only restore cannot disable foreign keys without a superuser, so table data is
      // restored parents-first, from the target's own foreign keys (catalogue read), via pg_restore -L.
      fksBefore = (await c.query(FK_SQL, [SCHEMAS])).rows;
      const plan = restoreOrder(listing.stdout, fksBefore);
      deferred = plan.deferred;
      writeFileSync(listFile, plan.list, { mode: 0o600 });
      ok(`restore order computed from ${fksBefore.length} foreign keys (parents first)`);
      if (deferred.length) console.log(`  · ${deferred.length} foreign key(s) form a cycle and will be dropped for the load, then re-added with their exact definitions (re-validating every row):\n${deferred.map((k) => `      ${k.child}.${k.conname}`).join("\n")}`);

      const confirm = await io.visible(`  Restore ${basename(file)} into ${name} (${ref})? Type the target project name: `);
      if (confirm !== name) fail("Not confirmed. Nothing was written.");
      // The migrations inserted reference rows (plans, prices, table registry); the backup holds the authoritative copy.
      const tables = Object.keys(now.row_counts).map((t) => t.split(".").map((x) => `"${x}"`).join("."));
      await c.query("BEGIN"); await c.query("SET LOCAL ROLE aitherly_owner");
      await c.query(`TRUNCATE ${tables.join(", ")} CASCADE`);
      for (const k of deferred) await c.query(`ALTER TABLE ${k.qchild} DROP CONSTRAINT ${k.qname}`);
      await c.query("COMMIT");
      ok(`emptied ${tables.length} tables of migration-inserted reference rows${deferred.length ? `; dropped ${deferred.length} cyclic foreign key(s) for the load` : ""}`);
    });

    const r = await run(tool("pg_restore"), ["--host", ci.host, "--port", String(ci.port), "--username", ci.user, "--dbname", "postgres", "--no-password",
      "--data-only", "--no-owner", "--role", "aitherly_owner", "--single-transaction", "--exit-on-error", "--use-list", listFile,
      ...SCHEMAS.flatMap((s) => ["--schema", s]), plain], { env: libpqEnv(ci, password) });
    if (r.code !== 0) fail(`pg_restore failed and rolled back; the target was already emptied${deferred.length ? " and its cyclic foreign keys dropped" : ""}, so delete this target project and start again: ${redact(r.err, password)}`);
  } finally { removeNow(tmp); }
  ok("data restored in one transaction as aitherly_owner");

  // Re-add the deferred foreign keys exactly as they were (validates every restored row), then prove that
  // every foreign key on the target is identical to before the restore.
  await withClient(ci, password, async (c) => {
    if (deferred.length) {
      try {
        await c.query("BEGIN"); await c.query("SET LOCAL ROLE aitherly_owner");
        for (const k of deferred) await c.query(`ALTER TABLE ${k.qchild} ADD CONSTRAINT ${k.qname} ${k.def}`);
        await c.query("COMMIT");
      } catch (e) {
        await c.query("ROLLBACK").catch(() => {});
        fail(`Re-adding the foreign keys failed (${e.message}); the restored data is inconsistent. Delete this target project.`);
      }
      ok(`re-added ${deferred.length} foreign key(s) with their exact definitions; every row validated`);
    }
    const sig = (rows) => rows.map((k) => `${k.child}|${k.conname}|${k.def}`).sort().join("\n");
    if (sig((await c.query(FK_SQL, [SCHEMAS])).rows) !== sig(fksBefore)) fail("Foreign key definitions differ from before the restore. Delete this target project.");
    ok(`all ${fksBefore.length} foreign keys identical to before the restore`);
  });

  const after = await withClient(ci, password, (c) => snapshotFacts(c));
  const diff = Object.entries(manifest.row_counts).filter(([t, n]) => String(after.row_counts[t]) !== String(n));
  if (diff.length) fail(`Row counts differ after restore: ${diff.slice(0, 5).map(([t, n]) => `${t} ${after.row_counts[t]}≠${n}`).join(", ")}`);
  ok(`row counts match the manifest for all ${Object.keys(manifest.row_counts).length} tables`);
  console.log(`\nNext: node scripts/supabase-production-bootstrap.mjs --verify-only --restore-target ${ref} --restore-name ${name}, then the runbook checks before pointing any service at this project.`);
}

runMain(async () => {
  if (cmd === "backup") await backup();
  else if (cmd === "verify") await verifyFile(resolve(arg("file") ?? fail("--file is required")));
  else if (cmd === "restore") await restore();
  else fail("Usage: supabase-production-backup.mjs backup|verify|restore … (see the header).");
  return 0;
});
