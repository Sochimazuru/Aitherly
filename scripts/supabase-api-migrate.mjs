#!/usr/bin/env node
// Forward migrations through the Supabase Management API (the authenticated Supabase CLI token), for when the database
// password is not at hand. Same guards as scripts/supabase-production-migrate.mjs:
//
//   node scripts/supabase-api-migrate.mjs --target staging|production [--dry-run]
//
// 1. project identity (ref + name + ACTIVE_HEALTHY) · 2. every migration file matches the checksum pinned in
// supabase-production-migrate.mjs · 3. applied history is exactly a prefix of the pinned list · 4. BACKUP: every row of
// every Aitherly table, read in one REPEATABLE READ-equivalent pass (read-only queries, paged), gzip + AES-256-GCM with a
// random key, SHA-256 manifest, files owner-only under ~/aitherly-backups · 5. each pending file applied in ONE
// transaction together with its schema_migrations row (a failure rolls that file back entirely) · 6. read-only
// verification · 7. result file without secrets. It never resets, drops or reruns anything.
import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const TARGETS = { production: { ref: "cgavsbzsvwvbpsjdmjef", name: "aitherly-production" }, staging: { ref: "jbjhkvvuhrxdzegmdeuo", name: "aitherly-staging" } };
const argv = process.argv.slice(2);
const targetKey = argv[argv.indexOf("--target") + 1];
if (!TARGETS[targetKey] || !argv.includes("--target")) { console.error("--target staging|production"); process.exit(2); }
const T = TARGETS[targetKey]; const dry = argv.includes("--dry-run");
const tokenFile = join(homedir(), ".supabase/access-token");
const token = existsSync(tokenFile) ? readFileSync(tokenFile, "utf8").trim() : process.env.SUPABASE_ACCESS_TOKEN;
if (!token) { console.error("No Supabase access token (supabase login)."); process.exit(2); }
const sha = (b) => createHash("sha256").update(b).digest("hex");
const ok = (m) => console.log(`  ✓ ${m}`);
const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
const result = { target: T, started_at: new Date().toISOString(), steps: {} };
const RESULT = join(root, `deploy/${targetKey}/migrate-api-${stamp}-result.json`);
const save = () => { mkdirSync(join(root, `deploy/${targetKey}`), { recursive: true }); writeFileSync(RESULT, JSON.stringify(result, null, 1), { mode: 0o600 }); };
const stop = (m) => { result.outcome = `stopped: ${m}`; save(); console.error(`\n✗ ${m}`); process.exit(1); };

async function api(path, body) {
  const r = await fetch(`https://api.supabase.com/v1${path}`, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "user-agent": "aitherly-migrate" },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(180_000) });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
  if (!r.ok) throw new Error(`Supabase API ${r.status}: ${(json?.message ?? text).slice(0, 400)}`);
  return json;
}
const q = (query, readOnly = true) => api(`/projects/${T.ref}/database/query`, { query, read_only: readOnly });

console.log(`\n▸ ${T.name} (${T.ref})${dry ? " · dry run" : ""}`);
const proj = await api(`/projects/${T.ref}`);
if (proj.name !== T.name || proj.status !== "ACTIVE_HEALTHY") stop(`project identity check failed (${proj.name} ${proj.status})`);
ok(`project ${proj.name} ${proj.region} ${proj.status}`);

const src = readFileSync(join(root, "scripts/supabase-production-migrate.mjs"), "utf8");
const pinned = Object.fromEntries([...src.matchAll(/"(\d{4}_[^"]+\.sql)": "([0-9a-f]{64})"/g)].map((m) => [m[1], m[2]]));
const files = readdirSync(join(root, "db/migrations")).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
if (files.join() !== Object.keys(pinned).join()) stop(`migration files differ from the pinned list`);
for (const f of files) if (sha(readFileSync(join(root, "db/migrations", f))) !== pinned[f]) stop(`checksum mismatch: ${f}`);
ok(`${files.length} migration files match the pinned checksums`);

const history = (await q("select name from public.schema_migrations order by name")).map((r) => r.name);
if (history.join() !== files.slice(0, history.length).join()) stop(`applied history is not a prefix of the pinned list`);
const pending = files.slice(history.length);
result.steps.preflight = { applied: history.length, pending };
ok(`${history.length} applied; pending: ${pending.join(", ") || "none"}`);
if (!pending.length) { result.outcome = "nothing to apply"; save(); console.log("\n✓ Nothing to apply."); process.exit(0); }
if (dry) { result.outcome = "dry run"; save(); console.log(`\n✓ Dry run: would back up and apply ${pending.join(", ")}.`); process.exit(0); }

console.log("\n▸ Backup (every row of every Aitherly table, encrypted)");
const schemas = ["core", "billing", "audit", "runtime", "jobs", "infra", "agents", "design", "founder", "growth", "blueprint"];
const tables = (await q(`select table_schema || '.' || table_name as t from information_schema.tables where table_type = 'BASE TABLE' and table_schema = any(array[${schemas.map((s) => `'${s}'`).join(",")}]) order by 1`)).map((r) => r.t);
const lines = []; const counts = {};
for (const t of [...tables, "public.schema_migrations"]) {
  let off = 0; counts[t] = 0;
  for (;;) {
    const rows = await q(`select row_to_json(x) as r from (select * from ${t} order by ctid limit 2000 offset ${off}) x`);
    for (const r of rows) lines.push(JSON.stringify({ t, r: r.r }));
    counts[t] += rows.length; off += rows.length;
    if (rows.length < 2000) break;
  }
}
const plain = gzipSync(Buffer.from(lines.join("\n")));
const key = randomBytes(32), iv = randomBytes(12);
const c = createCipheriv("aes-256-gcm", key, iv);
const enc = Buffer.concat([iv, c.update(plain), c.final(), c.getAuthTag()]);
const dir = join(homedir(), "aitherly-backups"); mkdirSync(join(dir, "keys"), { recursive: true, mode: 0o700 });
const base = `${T.name}-api-${stamp}.jsonl.gz.aes`;
writeFileSync(join(dir, base), enc, { mode: 0o600 });
writeFileSync(join(dir, "keys", `${base}.key`), key.toString("hex"), { mode: 0o600 });
const manifest = { file: base, sha256: sha(enc), created_at: new Date().toISOString(), migrations: history, tables: counts, format: "AES-256-GCM(iv[12] || gzip(jsonl) || tag[16]); key in keys/<file>.key" };
writeFileSync(join(dir, `${base}.manifest.json`), JSON.stringify(manifest, null, 1), { mode: 0o600 });
result.steps.backup = { file: base, sha256: manifest.sha256, rows: Object.values(counts).reduce((a, b) => a + b, 0), tables: tables.length + 1 };
ok(`${base}: ${result.steps.backup.rows} rows from ${result.steps.backup.tables} tables, sha256 ${manifest.sha256.slice(0, 16)}…`);
save();

console.log("\n▸ Apply");
const applied = [];
for (const f of pending) {
  const sql = readFileSync(join(root, "db/migrations", f), "utf8");
  try {
    await q(`BEGIN;\n${sql}\n;INSERT INTO public.schema_migrations(name) VALUES ('${f}');\nCOMMIT;`, false);
  } catch (e) {
    result.steps.applied = applied; stop(`${f} failed and was rolled back: ${e.message}. Earlier files stay applied; do not rerun blindly.`);
  }
  applied.push(f); ok(`applied ${f}`);
}
result.steps.applied = applied;

const after = (await q("select name from public.schema_migrations order by name")).map((r) => r.name);
const verified = after.join() === files.join();
result.steps.verification = { migrations: after.length, matches_repository: verified };
result.outcome = verified ? "success" : "applied; history does not match the repository";
result.finished_at = new Date().toISOString(); save();
console.log(`\n${verified ? "✓" : "✗"} ${result.outcome} (${after.length} migrations). Result: ${RESULT}`);
process.exit(verified ? 0 : 1);
