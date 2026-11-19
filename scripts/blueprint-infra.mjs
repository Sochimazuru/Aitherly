#!/usr/bin/env node
// Aitherly Blueprint infrastructure for one environment (idempotent). Secret values are read from the providers' own
// APIs and written straight into the other providers' secret stores; nothing secret is printed or written to disk.
//
//   node scripts/blueprint-infra.mjs --target staging|production [--dry-run]
//
// 1. Supabase: service key (Management API, authenticated CLI token) → private buckets videos-inbox / packages with the
//    project's per-file limit.  2. Vercel (aitherly-web): SUPABASE_URL, SUPABASE_SERVICE_ROLE, BLUEPRINT_MAX_UPLOAD_MB for
//    the target (Production, or Preview on the staging branch).  3. Render: the Docker Python analysis worker
//    (worker/Dockerfile) on the target branch, with DATABASE_URL / DATABASE_SSL_CA / OPENROUTER_API_KEY copied from that
//    environment's existing Node worker, created if missing, never auto-deployed by pushes (the release deploys it).
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const argv = process.argv.slice(2);
const target = argv[argv.indexOf("--target") + 1];
const dry = argv.includes("--dry-run");
const ENVS = {
  staging: { ref: "jbjhkvvuhrxdzegmdeuo", name: "aitherly-staging", branch: "staging", nodeWorker: "srv-dbroo93bc2fs73corhig", worker: "aitherly-blueprint-worker-staging",
    vercel: { target: ["preview"], gitBranch: "staging" }, plan: "standard" },
  production: { ref: "cgavsbzsvwvbpsjdmjef", name: "aitherly-production", branch: "main", nodeWorker: "srv-dbsovt8ae00c738lt8sg", worker: "aitherly-blueprint-worker-prod",
    vercel: { target: ["production"] }, plan: "pro" },
};
const E = ENVS[target]; if (!E) { console.error("--target staging|production"); process.exit(2); }
const VERCEL = { team: "team_tqQbiw3ao5EldbcFiiu3cqxM", project: "prj_1XswSHRk1O5QeiVzjjj5clgoM9nt" };
const OWNER = "tea-db9mjb2jnfac73cs2c10"; // the Aitherly Render workspace (shared account: never touch other workspaces' services)
const REPO = "https://github.com/Sochimazuru/Aitherly";
const ok = (m) => console.log(`  ✓ ${m}`);
const die = (m) => { console.error(`\n✗ ${m}`); process.exit(1); };

const tokens = {
  supabase: readFileSync(join(homedir(), ".supabase/access-token"), "utf8").trim(),
  vercel: JSON.parse(readFileSync(join(homedir(), ".local/share/com.vercel.cli/auth.json"), "utf8")).token,
  render: /(?:key|token|api_key):\s*(\S+)/.exec(readFileSync(join(homedir(), ".render/cli.yaml"), "utf8"))?.[1],
};
async function http(url, { method = "GET", token, body, headers = {} } = {}) {
  const r = await fetch(url, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { "content-type": "application/json" } : {}), "user-agent": "aitherly-infra", ...headers },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60_000) });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
  return { ok: r.ok, status: r.status, json, text };
}
const sb = (p) => http(`https://api.supabase.com/v1${p}`, { token: tokens.supabase });
const vercel = (p, o = {}) => http(`https://api.vercel.com${p}${p.includes("?") ? "&" : "?"}teamId=${VERCEL.team}`, { token: tokens.vercel, ...o });
const render = (p, o = {}) => http(`https://api.render.com/v1${p}`, { token: tokens.render, headers: { accept: "application/json" }, ...o });

console.log(`\n▸ ${target}: ${E.name}${dry ? " (dry run)" : ""}`);
// 1. Supabase storage
const supabaseUrl = `https://${E.ref}.supabase.co`;
const keys = await sb(`/projects/${E.ref}/api-keys?reveal=true`);
if (!keys.ok) die(`Supabase API keys unreadable (${keys.status})`);
// Prefer the project's secret key: legacy service_role keys may be disabled (as on production).
const svc = keys.json.find((k) => k.type === "secret")?.api_key ?? keys.json.find((k) => k.name === "service_role")?.api_key;
if (!svc) die("no service key on the project");
const limit = (await sb(`/projects/${E.ref}/config/storage`)).json?.fileSizeLimit ?? 52428800;
const maxMb = Math.min(500, Math.floor(limit / 1024 / 1024));
ok(`service key found (not shown); project per-file limit ${maxMb} MB`);
for (const b of [{ id: "videos-inbox", mime: ["video/mp4", "video/quicktime", "video/x-matroska", "video/webm", "video/x-msvideo", "video/avi", "application/octet-stream"] }, { id: "packages", mime: null }]) {
  const body = { id: b.id, name: b.id, public: false, file_size_limit: limit, allowed_mime_types: b.mime };
  if (dry) { ok(`would ensure private bucket ${b.id}`); continue; }
  const h = { apikey: svc };
  let r = await http(`${supabaseUrl}/storage/v1/bucket`, { method: "POST", token: svc, body, headers: h });
  if (!r.ok && /already exists|Duplicate/i.test(r.text)) r = await http(`${supabaseUrl}/storage/v1/bucket/${b.id}`, { method: "PUT", token: svc, body, headers: h });
  if (!r.ok) die(`bucket ${b.id}: ${r.status} ${r.text.slice(0, 200)}`);
  const check = await http(`${supabaseUrl}/storage/v1/bucket/${b.id}`, { token: svc, headers: h });
  if (check.json?.public !== false) die(`bucket ${b.id} is not private`);
  ok(`bucket ${b.id}: private, ${Math.round(limit / 1048576)} MB per file`);
}

// 2. Vercel env for the web app
const want = { SUPABASE_URL: supabaseUrl, SUPABASE_SERVICE_ROLE: svc, BLUEPRINT_STORAGE: "supabase", BLUEPRINT_MAX_UPLOAD_MB: String(maxMb) };
const all = (await vercel(`/v9/projects/${VERCEL.project}/env`)).json?.envs ?? [];
const matches = (e) => E.vercel.target.every((t) => e.target?.includes(t)) && (E.vercel.gitBranch ? e.gitBranch === E.vercel.gitBranch : !e.gitBranch);
for (const [key, value] of Object.entries(want)) {
  if (dry) { ok(`would set Vercel ${E.vercel.target.join("+")}${E.vercel.gitBranch ? ` (${E.vercel.gitBranch})` : ""} ${key}`); continue; }
  const cur = all.find((e) => e.key === key && matches(e));
  const r = cur ? await vercel(`/v9/projects/${VERCEL.project}/env/${cur.id}`, { method: "PATCH", body: { value } })
    : await vercel(`/v10/projects/${VERCEL.project}/env`, { method: "POST", body: { key, value, type: key === "SUPABASE_SERVICE_ROLE" ? "sensitive" : "encrypted", target: E.vercel.target, ...(E.vercel.gitBranch ? { gitBranch: E.vercel.gitBranch } : {}) } });
  if (!r.ok) die(`Vercel ${key}: ${r.status} ${r.text.slice(0, 200)}`);
}
ok(`Vercel ${target}: ${Object.keys(want).join(", ")}`);

// 3. Render Python worker
const nodeEnv = await render(`/services/${E.nodeWorker}/env-vars?limit=100`);
if (!nodeEnv.ok) die(`Render ${E.nodeWorker} env unreadable (${nodeEnv.status})`);
const from = Object.fromEntries(nodeEnv.json.map((x) => [x.envVar.key, x.envVar.value]));
const workerEnv = {
  DATABASE_URL: from.DATABASE_URL, DATABASE_SSL_CA: from.DATABASE_SSL_CA, OPENROUTER_API_KEY: from.OPENROUTER_API_KEY,
  SUPABASE_URL: supabaseUrl, SUPABASE_SERVICE_ROLE: svc, BLUEPRINT_STORAGE: "supabase", BLUEPRINT_MAX_UPLOAD_MB: String(maxMb),
  JOB_COST_LIMIT_USD: "0.50", AITHERLY_ENV: target, PYTHONUNBUFFERED: "1",
};
for (const k of ["DATABASE_URL", "DATABASE_SSL_CA"]) if (!workerEnv[k]) die(`${E.nodeWorker} has no ${k}`);
if (!workerEnv.OPENROUTER_API_KEY && target === "staging") {
  // Staging's Node worker runs mock AI; the staging analysis worker uses the owner's benchmark key from the local .env.
  const local = existsSync(".env") ? /^\s*AITHERLY_BENCH_OPENROUTER_API_KEY\s*=\s*"?([^"\s]+)/m.exec(readFileSync(".env", "utf8"))?.[1] : undefined;
  if (local) { workerEnv.OPENROUTER_API_KEY = local; ok("staging analysis worker uses the benchmark OpenRouter key (not shown)"); }
}
if (!workerEnv.OPENROUTER_API_KEY) { delete workerEnv.OPENROUTER_API_KEY; console.log(`  ! ${E.nodeWorker} has no OPENROUTER_API_KEY: blueprints will fail on ${target} until one is set (breakdowns need none)`); }
const list = await render(`/services?name=${encodeURIComponent(E.worker)}&ownerId=${OWNER}&limit=20`);
const existing = (list.json ?? []).map((x) => x.service).find((s) => s?.name === E.worker);
if (dry) { ok(`would ${existing ? "update" : "create"} Render ${E.worker} (${E.plan}, branch ${E.branch}) with ${Object.keys(workerEnv).join(", ")}`); process.exit(0); }
let id = existing?.id;
if (!id) {
  const r = await render(`/services`, { method: "POST", body: {
    type: "background_worker", name: E.worker, ownerId: OWNER, repo: REPO, branch: E.branch, autoDeploy: "no",
    envVars: Object.entries(workerEnv).map(([key, value]) => ({ key, value })),
    serviceDetails: { runtime: "docker", plan: E.plan, region: "frankfurt", numInstances: 1,
      envSpecificDetails: { dockerfilePath: "./worker/Dockerfile", dockerContext: "." } },
  } });
  if (!r.ok) die(`Render create ${E.worker}: ${r.status} ${r.text.slice(0, 300)}`);
  id = r.json.service?.id ?? r.json.id;
  ok(`Render ${E.worker} created (${id}); its first deploy builds the image`);
} else {
  const r = await render(`/services/${id}/env-vars`, { method: "PUT", body: Object.entries(workerEnv).map(([key, value]) => ({ key, value })) });
  if (!r.ok) die(`Render env ${E.worker}: ${r.status} ${r.text.slice(0, 200)}`);
  ok(`Render ${E.worker} (${id}) environment updated`);
}
console.log(`\n✓ ${target} infrastructure ready. Python worker: ${id}`);
