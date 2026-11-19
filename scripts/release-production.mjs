#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-unused-expressions -- preflight lines are `cond ? ok(...) : bad(...)`: each branch records one check */
// One deliberate production release: `pnpm release:production`.
//
// Phase 1, preflight (read-only, nothing is written anywhere, safe to run any time; `--check` stops here):
//    release commit and branch · staging work included · main fast-forwards · migration files and pinned checksums ·
//    production project identity and pending migrations · live Paystack credentials (names, prefixes, a read-only
//    balance call) · approved prices for every published plan and top-up · staging/production separation ·
//    Vercel deployment capacity (no deployment is created to test it) · Render production services · local checks.
// Phase 2, owner gate: the plan is printed; nothing irreversible happens until you type RELEASE.
// Phase 3, release (stops at the first failure, never retries a deployment, never force-pushes):
//    1. encrypted production backup (scripts/supabase-production-backup.mjs: you type the database password and the
//       backup passphrase at hidden prompts);
//    2. migrations + payment marker test → live (scripts/supabase-production-migrate.mjs --payment-mode live: the existing
//       protected workflow, backup gate, typed confirmations);
//    3. production configuration for live Paystack on Vercel (Production) and the Render production worker: values are
//       read from the local .env and sent straight to the providers' secret stores, never printed; test keys are
//       removed from production (they stay in staging);
//    4. `git push origin <commit>:main` (fast-forward only) → exactly one Vercel production deployment;
//    5. wait for it; deploy the Render production worker and site host at the same commit; wait;
//    6. verify app.theaitherly.com serves the commit, health, payment readiness (production · live · all checks) and
//       that the webhook endpoint rejects an unsigned request;
//    7. write deploy/production/release-<timestamp>-report.json (no secrets).
//
// Flags: --check (preflight only) · --skip-local-checks (when typecheck/tests were run on this exact commit) ·
//        --backup <file> (reuse a backup from the last 24 h instead of taking a new one).
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { capacityFrom, dailyLimitFor } from "./lib/vercel-capacity.mjs";

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const arg = (n) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined; };

const MANIFEST_FILE = join(root, "deploy/production/release-manifest.json");
const PROD = { origin: "https://app.theaitherly.com", ref: "cgavsbzsvwvbpsjdmjef", name: "aitherly-production" };
const STAGING = { ref: "jbjhkvvuhrxdzegmdeuo", name: "aitherly-staging" };
const VERCEL = { team: "team_tqQbiw3ao5EldbcFiiu3cqxM", project: "prj_1XswSHRk1O5QeiVzjjj5clgoM9nt", projectName: "aitherly-web" };
const RENDER = { worker: "srv-dbsovt8ae00c738lt8sg", siteHost: "srv-dbsovt8ae00c738lt8u0", stagingWorker: "srv-dbroo93bc2fs73corhig" };
const WEBHOOK_PATH = "/api/v1/billing/webhooks/paystack";
// Production configuration for live payments. Values for *_KEY come from the local .env (never printed).
const LIVE_ENV = { AITHERLY_PROVIDER_MODE: "live", PAYMENTS_PROVIDER: "paystack", PAYSTACK_MODE: "live", PAYMENTS_LIVE_APPROVED: "true", PAYSTACK_CURRENCY: "NGN",
  WEB_URL: PROD.origin, AUTH_URL: PROD.origin, AITHERLY_ENV: "production" };
const LIVE_SECRETS = ["PAYSTACK_SECRET_KEY", "PAYSTACK_PUBLIC_KEY"];
const REMOVE_FROM_PROD = ["PAYSTACK_TEST_SECRET_KEY", "PAYSTACK_TEST_PUBLIC_KEY"];

// ── output ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const report = { started_at: new Date().toISOString(), checks: [], steps: {} };
const step = (m) => console.log(`\n▸ ${m}`);
const ok = (id, m) => { report.checks.push({ id, ok: true, detail: m }); console.log(`  ✓ ${m}`); };
const warn = (id, m) => { report.checks.push({ id, ok: true, warning: true, detail: m }); console.log(`  ! ${m}`); };
let preflightFailed = 0;
const bad = (id, m) => { report.checks.push({ id, ok: false, detail: m }); console.log(`  ✗ ${m}`); preflightFailed++; };
const REPORT_FILE = join(root, `deploy/production/release-${report.started_at.slice(0, 19).replace(/[:T]/g, "-")}-report.json`);
const save = () => writeFileSync(REPORT_FILE, JSON.stringify(report, null, 1), { mode: 0o600 });
function abort(m) { report.outcome = `stopped: ${m}`; report.finished_at = new Date().toISOString(); save(); console.error(`\n✗ STOPPED: ${m}\n  Report: ${REPORT_FILE}`); process.exit(1); }

// ── helpers ────────────────────────────────────────────────────────────────────────────────────────────────────────
const sh = (cmd, args, opts = {}) => spawnSync(cmd, args, { cwd: root, encoding: "utf8", ...opts });
const git = (...a) => sh("git", a).stdout.trim();
const sha256 = (b) => createHash("sha256").update(b).digest("hex");
function dotenv(file) {
  const out = {};
  if (!existsSync(file)) return out;
  for (const l of readFileSync(file, "utf8").split(/\r?\n/)) { const m = /^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/.exec(l); if (m) out[m[1]] = m[2]; }
  return out;
}
const tokens = {
  supabase: () => { const f = join(homedir(), ".supabase/access-token"); return existsSync(f) ? readFileSync(f, "utf8").trim() : process.env.SUPABASE_ACCESS_TOKEN; },
  vercel: () => { for (const f of [".local/share/com.vercel.cli/auth.json", "AppData/Roaming/com.vercel.cli/Data/auth.json"].map((p) => join(homedir(), p))) if (existsSync(f)) return JSON.parse(readFileSync(f, "utf8")).token; return process.env.VERCEL_TOKEN; },
  render: () => { const f = join(homedir(), ".render/cli.yaml"); if (existsSync(f)) { const m = /(?:key|token|api_key):\s*(\S+)/.exec(readFileSync(f, "utf8")); if (m) return m[1]; } return process.env.RENDER_API_KEY; },
};
async function http(url, { method = "GET", token, body, headers = {} } = {}) {
  const r = await fetch(url, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { "content-type": "application/json" } : {}), "user-agent": "aitherly-release", ...headers },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60_000) });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: r.status, ok: r.ok, json, text };
}
const sb = (ref, sql) => http(`https://api.supabase.com/v1/projects/${ref}/database/query`, { method: "POST", token: tokens.supabase(), body: { query: sql, read_only: true } });
const vercel = (p, o = {}) => http(`https://api.vercel.com${p}${p.includes("?") ? "&" : "?"}teamId=${VERCEL.team}`, { token: tokens.vercel(), ...o });
const render = (p, o = {}) => http(`https://api.render.com/v1${p}`, { token: tokens.render(), headers: { accept: "application/json" }, ...o });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmtUtc = (ms) => new Date(ms).toISOString().slice(0, 16).replace("T", " ") + " UTC";

async function vercelCapacity() {
  // The limit comes from the team's actual plan (Hobby 100 / Pro 6,000 per rolling 24 h); an unknown plan fails closed.
  const team = await vercel(`/v2/teams/${VERCEL.team}`);
  if (!team.ok) return { error: `Vercel team unreadable (${team.status})` };
  const plan = team.json?.billing?.plan ?? null;
  const limit = dailyLimitFor(plan);
  if (limit == null) return { error: `Unknown Vercel plan "${plan}": no daily deployment limit is known for it`, plan };
  const since = Date.now() - 24 * 3600_000; let until; const all = [];
  for (let i = 0; i <= Math.ceil(limit / 100); i++) {
    const r = await vercel(`/v6/deployments?since=${since}&limit=100${until ? `&until=${until}` : ""}`);
    if (!r.ok) return { error: `Vercel API ${r.status}`, plan, limit };
    const items = r.json.deployments ?? []; all.push(...items);
    if (items.length < 100) break; until = items.at(-1).created;
  }
  return { plan, ...capacityFrom(all.map((d) => d.created), limit) };
}

// ── main ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const manifest = existsSync(MANIFEST_FILE) ? JSON.parse(readFileSync(MANIFEST_FILE, "utf8")) : null;
const localEnv = dotenv(join(root, ".env"));

step("1. Release commit and branch");
const head = git("rev-parse", "HEAD"), branch = git("branch", "--show-current");
if (!manifest) bad("manifest", "deploy/production/release-manifest.json is missing (create it with scripts/release-manifest.mjs).");
const commit = manifest?.release_commit;
if (manifest) {
  // HEAD may be the release commit itself or the commit that adds only the manifest on top of it.
  const extra = commit === head ? [] : git("diff", "--name-only", commit, head).split("\n").filter(Boolean);
  if (commit !== head && (sh("git", ["merge-base", "--is-ancestor", commit, head]).status !== 0 || extra.some((f) => f !== "deploy/production/release-manifest.json")))
    bad("commit", `HEAD ${head.slice(0, 7)} is not the manifest's release commit ${commit.slice(0, 7)} (changes since: ${extra.join(", ")}).`);
  else ok("commit", `release commit ${commit.slice(0, 7)} on ${branch}${commit === head ? "" : ` (HEAD ${head.slice(0, 7)} adds only the manifest)`}`);
  if (branch !== manifest.source_branch) bad("branch", `on branch ${branch}, manifest says ${manifest.source_branch}.`);
}
const dirty = git("status", "--porcelain", "--untracked-files=no").split("\n").filter((l) => l && !/ \.gitignore$/.test(l));
if (dirty.length) bad("worktree", `tracked files have uncommitted changes: ${dirty.join(", ")}`); else ok("worktree", "no uncommitted changes to tracked files");

step("2. Staging work included and main fast-forwards");
sh("git", ["fetch", "-q", "origin", "main", "staging"]);
const isAnc = (a, b) => sh("git", ["merge-base", "--is-ancestor", a, b]).status === 0;
if (commit) {
  isAnc("origin/staging", commit) ? ok("staging", `origin/staging ${git("rev-parse", "--short", "origin/staging")} is included`) : bad("staging", "origin/staging is not an ancestor of the release commit (staging work would be lost).");
  isAnc("origin/main", commit) ? ok("main_ff", `origin/main ${git("rev-parse", "--short", "origin/main")} fast-forwards to the release commit`) : bad("main_ff", "origin/main has commits the release does not contain; merge them first (never force-push).");
  for (const [f, test] of [
    ["modules/agents/src/catalogue/specialists.generated.json", (s) => JSON.parse(s).specialists?.length >= 292],
    ["modules/agents/src/catalogue/workflows.ts", (s) => (s.match(/^\s{2}\{ id: "/gm) ?? []).length >= 11 || s.includes("first_customer_launch")],
    ["modules/design/src/archetypes.ts", (s) => s.includes("reviewScreen") && s.includes("refineScreen")],
    ["modules/founder-intelligence/src/agents.ts", (s) => s.includes("web_research")],
    ["packages/core/src/payments/readiness.ts", (s) => s.includes("assertPaymentsReady")],
  ]) {
    const c = sh("git", ["show", `${commit}:${f}`]).stdout;
    c && test(c) ? ok("feature", `present: ${f}`) : bad("feature", `missing or incomplete at the release commit: ${f}`);
  }
}

step("3. Migrations and pinned checksums");
const migrateSrc = readFileSync(join(root, "scripts/supabase-production-migrate.mjs"), "utf8");
const pinned = Object.fromEntries([...migrateSrc.matchAll(/"(\d{4}_[^"]+\.sql)": "([0-9a-f]{64})"/g)].map((m) => [m[1], m[2]]));
const files = readdirSync(join(root, "db/migrations")).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
const mism = files.filter((f) => pinned[f] !== sha256(readFileSync(join(root, "db/migrations", f))));
files.join() === Object.keys(pinned).join() && !mism.length ? ok("migrations", `${files.length} migration files match the pinned checksums`) : bad("migrations", `migration files and pins differ: ${mism.join(", ") || "file list"}`);
let pending = [];
for (const [t, label] of [[PROD, "production"], [STAGING, "staging"]]) {
  const r = await sb(t.ref, "select name from public.schema_migrations order by name");
  if (!r.ok) { bad(`db_${label}`, `${label} migration history unreadable (Supabase API ${r.status})`); continue; }
  const applied = r.json.map((x) => x.name);
  if (applied.join() !== files.slice(0, applied.length).join()) bad(`db_${label}`, `${label} history is not a prefix of the repository migrations`);
  const p = files.slice(applied.length);
  if (label === "production") { pending = p; ok("db_production", `production ${t.name}: ${applied.length} applied; pending: ${p.join(", ") || "none"}`); }
  else ok("db_staging", `staging ${t.name}: ${applied.length} applied (${p.length ? `pending ${p.join(", ")}: apply with --target staging when convenient` : "up to date"})`);
}
report.steps.pending_migrations = pending;

step("4. Production database identity and payment state");
const proj = await http(`https://api.supabase.com/v1/projects/${PROD.ref}`, { token: tokens.supabase() });
proj.ok && proj.json.name === PROD.name && proj.json.status === "ACTIVE_HEALTHY" ? ok("db_identity", `${PROD.name} (${PROD.ref}) ${proj.json.region} ACTIVE_HEALTHY`) : bad("db_identity", `production project check failed (${proj.status} ${proj.json?.name ?? ""} ${proj.json?.status ?? ""})`);
const pay = await sb(PROD.ref, `select (select mode from billing.payment_environment) marker,
  (select count(*) from billing.payment where mode='test')::int test_payments, (select count(*) from billing.payment where mode='live')::int live_payments,
  (select coalesce(json_agg(x),'[]') from (select 'plan:'||p.key k from billing.plan p where p.price_cents>0 and not exists (select 1 from billing.plan_price pp where pp.plan_key=p.key and pp.currency='USD' and pp.interval='monthly' and pp.amount_minor=p.price_cents and pp.status='approved')
     union all select 'topup:'||t.key from billing.topup t where t.price_cents>0 and not exists (select 1 from billing.topup_price tp where tp.topup_key=t.key and tp.currency='USD' and tp.amount_minor=t.price_cents and tp.status='approved')) x) unapproved,
  (select coalesce(json_agg(json_build_object('k',key,'usd',price_cents)),'[]') from (select key, price_cents from billing.plan where price_cents>0 union all select key, price_cents from billing.topup where price_cents>0) y) catalogue,
  (select round(extract(epoch from now()-max(fetched_at))/3600,1) from billing.fx_rate where base='USD' and quote='NGN') fx_age_h`);
if (pay.ok) {
  const p = pay.json[0]; report.steps.payment_state = p;
  ok("marker", `payment marker: ${p.marker ?? "none"} · ${p.test_payments} test payment(s) (kept as history) · ${p.live_payments} live`);
  if (p.live_payments > 0 && p.marker !== "live") bad("marker", "live payments exist under a non-live marker: investigate before releasing.");
  p.unapproved.length ? bad("prices", `published items without an approved matching USD price: ${p.unapproved.map((x) => x.k).join(", ")}`) : ok("prices", `approved USD prices: ${p.catalogue.map((x) => `${x.k} $${(x.usd / 100).toFixed(2)}`).join(", ")}`);
  ok("fx", p.fx_age_h == null ? "no USD→NGN rate cached yet (the first checkout fetches one)" : `latest USD→NGN rate ${p.fx_age_h} h old (refreshed automatically when stale)`);
  if (p.marker !== "live" && !pending.includes("0024_payment_mode_transition.sql") && !files.includes("0024_payment_mode_transition.sql")) bad("marker", "no transition function available");
} else bad("payment_state", `production payment tables unreadable (Supabase API ${pay.status})`);

step("5. Live Paystack credentials (from the local .env; values never printed)");
const sk = localEnv.PAYSTACK_SECRET_KEY, pk = localEnv.PAYSTACK_PUBLIC_KEY;
sk?.startsWith("sk_live_") ? ok("sk", "PAYSTACK_SECRET_KEY present with the sk_live_ prefix") : bad("sk", "PAYSTACK_SECRET_KEY missing or not a live key in .env");
pk?.startsWith("pk_live_") ? ok("pk", "PAYSTACK_PUBLIC_KEY present with the pk_live_ prefix") : bad("pk", "PAYSTACK_PUBLIC_KEY missing or not a live key in .env");
if (sk?.startsWith("sk_live_")) {
  const b = await http("https://api.paystack.co/balance", { token: sk });
  b.ok && b.json?.status ? ok("sk_valid", `live secret key accepted by Paystack (balance currencies: ${(b.json.data ?? []).map((x) => x.currency).join(", ")})`) : bad("sk_valid", `Paystack rejected the live secret key (${b.status})`);
}

step("6. Environment separation");
const rw = await render(`/services/${RENDER.stagingWorker}/env-vars?limit=100`);
if (rw.ok) {
  const e = Object.fromEntries(rw.json.map((x) => [x.envVar.key, x.envVar.value ?? ""]));
  const stagingLive = e.PAYSTACK_MODE === "live" || Object.entries(e).some(([k, v]) => k.startsWith("PAYSTACK") && v.includes("_live_"));
  const stagingDb = /\.([a-z0-9]{20})[:@]/.exec(e.DATABASE_URL ?? "")?.[1];
  !stagingLive ? ok("staging_mode", `staging worker payments: ${e.PAYMENTS_PROVIDER}${e.PAYSTACK_MODE ? ` (${e.PAYSTACK_MODE})` : ""}, no live keys`) : bad("staging_mode", "the staging worker holds live Paystack configuration");
  stagingDb === STAGING.ref ? ok("staging_db", "staging worker uses the staging database") : bad("staging_db", "the staging worker does not point at the staging database");
} else bad("staging_mode", `Render staging worker unreadable (${rw.status})`);
const pw = await render(`/services/${RENDER.worker}/env-vars?limit=100`);
if (pw.ok) {
  const e = Object.fromEntries(pw.json.map((x) => [x.envVar.key, x.envVar.value ?? ""]));
  /\.([a-z0-9]{20})[:@]/.exec(e.DATABASE_URL ?? "")?.[1] === PROD.ref ? ok("prod_worker_db", "production worker uses the production database") : bad("prod_worker_db", "the production worker does not point at the production database");
  e.WEB_URL?.replace(/\/$/, "") === PROD.origin ? ok("prod_worker_url", `production worker WEB_URL ${PROD.origin}`) : warn("prod_worker_url", "production worker WEB_URL will be set to the production origin");
} else bad("prod_worker", `Render production worker unreadable (${pw.status})`);
const doms = await vercel(`/v9/projects/${VERCEL.project}/domains`);
const appDom = doms.json?.domains?.find((d) => d.name === "app.theaitherly.com");
appDom?.verified && !appDom.gitBranch ? ok("domain", "app.theaitherly.com is verified and serves the production branch (not a preview branch)") : bad("domain", "app.theaitherly.com is not a verified production domain of aitherly-web");
const envs = await vercel(`/v9/projects/${VERCEL.project}/env`);
envs.ok ? ok("vercel_env", `Vercel project env readable (${envs.json.envs.length} entries)`) : bad("vercel_env", `Vercel env unreadable (${envs.status})`);

step("7. Deployment capacity (read-only: no deployment is created to test it)");
const vproj = await vercel(`/v9/projects/${VERCEL.project}`);
vproj.ok && vproj.json.name === VERCEL.projectName && vproj.json.accountId === VERCEL.team ? ok("vercel_project", `Vercel project ${VERCEL.projectName} belongs to the release team`) : bad("vercel_project", `Vercel project check failed (${vproj.status} ${vproj.json?.name ?? ""})`);
const cap = await vercelCapacity();
report.steps.vercel_capacity = cap;
if (cap.error) bad("vercel_capacity", cap.error);
else if (cap.free >= 1) ok("vercel_capacity", `${cap.used} deployments in the last 24 h on the ${cap.plan} plan (limit ${cap.limit.toLocaleString("en-US")}); room for ${cap.free.toLocaleString("en-US")} (this release needs 1)`);
else bad("vercel_capacity", `${cap.used} deployments in the last 24 h on the ${cap.plan} plan (limit ${cap.limit.toLocaleString("en-US")}): no capacity. Earliest safe time for one deployment: ${fmtUtc(cap.nextSlot)} (rolling 24-hour window). Do not retry before then.`);
for (const [id, name] of [[RENDER.worker, "worker"], [RENDER.siteHost, "site host"]]) {
  const s = await render(`/services/${id}`);
  s.ok && s.json.suspended === "not_suspended" && s.json.branch === "main" ? ok(`render_${name}`, `Render production ${name}: branch main, auto-deploy ${s.json.autoDeploy}, not suspended`) : bad(`render_${name}`, `Render production ${name} not ready (${s.status})`);
}

step("8. Local release checks");
if (flag("skip-local-checks")) warn("local", "skipped (--skip-local-checks)");
else for (const [label, cmd] of [["typecheck", ["pnpm", ["-s", "typecheck"]]], ["unit tests", ["pnpm", ["-s", "test:unit"]]]]) {
  const r = sh(cmd[0], cmd[1], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NODE_OPTIONS: "--max-old-space-size=2560" } });
  r.status === 0 ? ok("local", `${label} pass`) : bad("local", `${label} failed:\n${(r.stdout + r.stderr).split("\n").slice(-15).join("\n")}`);
}
if (manifest?.verification) ok("verification", `recorded on the release commit: ${Object.entries(manifest.verification).map(([k, v]) => `${k} ${v}`).join(" · ")}`);

if (preflightFailed) abort(`${preflightFailed} preflight check(s) failed. Nothing was changed.`);
if (flag("check")) { report.outcome = "preflight passed (--check: nothing changed)"; report.finished_at = new Date().toISOString(); save(); console.log(`\n✓ Preflight passed. Nothing was changed. Report: ${REPORT_FILE}`); process.exit(0); }

// ── owner gate ─────────────────────────────────────────────────────────────────────────────────────────────────────
console.log(`
══════════════════════════════════════════════════════════════════════════════
 PRODUCTION RELEASE PLAN
   commit        ${commit}
   push          ${commit.slice(0, 7)} → origin/main (fast-forward; 1 Vercel production deployment)
   database      ${PROD.name}: backup → ${pending.length ? pending.join(", ") : "no migrations"} → payment marker ${report.steps.payment_state?.marker ?? "none"} → live
   configuration Vercel Production + Render worker: Paystack LIVE (${Object.keys(LIVE_ENV).join(", ")}, ${LIVE_SECRETS.join(", ")}); remove ${REMOVE_FROM_PROD.join(", ")}
   deploy        Vercel (from the push) · Render worker + site host at ${commit.slice(0, 7)}
   verify        ${PROD.origin}: commit, /api/health, /api/health/payments (production · live), webhook signature
 You will be asked for the production database password and a backup passphrase.
══════════════════════════════════════════════════════════════════════════════`);
const rl = createInterface({ input: process.stdin, output: process.stdout });
const answer = (await rl.question("Type RELEASE to start (anything else stops with nothing changed): ")).trim();
rl.close();
if (answer !== "RELEASE") abort("not confirmed. Nothing was changed.");
report.steps.confirmed_at = new Date().toISOString(); save();

// ── 1. backup ──────────────────────────────────────────────────────────────────────────────────────────────────────
step("Release 1/7: encrypted production backup");
let backupFile = arg("backup");
if (!backupFile) {
  const before = Date.now();
  const r = sh("node", ["scripts/supabase-production-backup.mjs", "backup"], { stdio: "inherit" });
  if (r.status !== 0) abort("backup failed. Nothing was changed in production.");
  const dir = join(homedir(), "aitherly-backups");
  const fresh = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".dump.gpg")).map((f) => join(dir, f)).filter((f) => statSync(f).mtimeMs >= before - 1000).sort() : [];
  backupFile = fresh.at(-1);
  if (!backupFile) abort(`backup finished but no new *.dump.gpg was found in ${dir}; pass --backup <file>.`);
}
report.steps.backup = backupFile.split("/").pop(); save();

// ── 2. migrations + payment marker ─────────────────────────────────────────────────────────────────────────────────
step("Release 2/7: migrations and payment marker test → live (protected migration workflow)");
const mig = sh("node", ["scripts/supabase-production-migrate.mjs", "--backup", backupFile, "--payment-mode", "live"], { stdio: "inherit" });
if (mig.status !== 0) abort("the migration workflow stopped. Production code and configuration are unchanged; see deploy/production/migrate-*-result.json and the runbook. Do not rerun a failed migration.");
report.steps.migrations = "applied; marker live"; save();

// ── 3. configuration ───────────────────────────────────────────────────────────────────────────────────────────────
step("Release 3/7: production configuration (values go only to the providers' secret stores)");
const want = { ...LIVE_ENV, PAYSTACK_SECRET_KEY: sk, PAYSTACK_PUBLIC_KEY: pk };
const all = (await vercel(`/v9/projects/${VERCEL.project}/env`)).json.envs;
for (const [key, value] of Object.entries(want)) {
  const prod = all.filter((e) => e.key === key && e.target?.includes("production"));
  for (const e of prod.slice(1)) await vercel(`/v9/projects/${VERCEL.project}/env/${e.id}`, { method: "DELETE" }); // one value per key in production
  const r = prod[0]
    ? (prod[0].target.length === 1 ? await vercel(`/v9/projects/${VERCEL.project}/env/${prod[0].id}`, { method: "PATCH", body: { value } })
      : await (async () => { await vercel(`/v9/projects/${VERCEL.project}/env/${prod[0].id}`, { method: "PATCH", body: { target: prod[0].target.filter((t) => t !== "production") } });
        return vercel(`/v10/projects/${VERCEL.project}/env`, { method: "POST", body: { key, value, type: "sensitive", target: ["production"] } }); })())
    : await vercel(`/v10/projects/${VERCEL.project}/env`, { method: "POST", body: { key, value, type: "sensitive", target: ["production"] } });
  if (!r.ok) abort(`Vercel: could not set ${key} (${r.status}). The database is already live (old code fails closed at checkout). Fix the cause, then rerun pnpm release:production.`);
}
for (const key of REMOVE_FROM_PROD) for (const e of all.filter((x) => x.key === key && x.target?.includes("production"))) {
  const r = e.target.length === 1 ? await vercel(`/v9/projects/${VERCEL.project}/env/${e.id}`, { method: "DELETE" })
    : await vercel(`/v9/projects/${VERCEL.project}/env/${e.id}`, { method: "PATCH", body: { target: e.target.filter((t) => t !== "production") } });
  if (!r.ok) abort(`Vercel: could not remove ${key} from production (${r.status}).`);
}
console.log(`  ✓ Vercel Production: ${Object.keys(want).join(", ")} set; ${REMOVE_FROM_PROD.join(", ")} removed`);
for (const [key, value] of Object.entries(want)) {
  if (key === "AUTH_URL" || LIVE_SECRETS.includes(key)) continue; // Paystack secrets belong only in Vercel
  const r = await render(`/services/${RENDER.worker}/env-vars/${key}`, { method: "PUT", body: { value } });
  if (!r.ok) abort(`Render: could not set ${key} on the production worker (${r.status}).`);
}
for (const key of REMOVE_FROM_PROD) { const r = await render(`/services/${RENDER.worker}/env-vars/${key}`, { method: "DELETE" }); if (!r.ok && r.status !== 404) abort(`Render: could not remove ${key} (${r.status}).`); }
console.log("  ✓ Render production worker: live Paystack configuration set; test keys removed");
report.steps.configuration = "live"; save();

// ── 4. promote ─────────────────────────────────────────────────────────────────────────────────────────────────────
step("Release 4/7: promote to main (fast-forward only)");
const cap2 = await vercelCapacity();
if (!(cap2.free >= 1)) abort(`Vercel capacity disappeared (${cap2.used} in 24 h). Do not push. Earliest safe time: ${cap2.nextSlot ? fmtUtc(cap2.nextSlot) : "unknown"}. Then run: git push origin ${commit}:main and the remaining steps (see the handoff).`);
const push = sh("git", ["push", "origin", `${commit}:refs/heads/main`], { stdio: "inherit" });
if (push.status !== 0) abort("git push to main was rejected (not a fast-forward?). Nothing was force-pushed.");
report.steps.pushed = { commit, at: new Date().toISOString() }; save();

// ── 5. deployments ─────────────────────────────────────────────────────────────────────────────────────────────────
step("Release 5/7: Vercel production deployment (created by the push; never retried)");
let dep = null;
for (let i = 0; i < 120; i++) {
  const r = await vercel(`/v6/deployments?projectId=${VERCEL.project}&target=production&limit=10`);
  dep = r.json?.deployments?.find((d) => d.meta?.githubCommitSha === commit) ?? dep;
  if (dep && ["READY", "ERROR", "CANCELED"].includes(dep.state ?? dep.readyState)) break;
  if (i % 6 === 0) console.log(`  … ${dep ? `${dep.state ?? dep.readyState}` : "waiting for the deployment to appear"}`);
  await sleep(15_000);
}
const state = dep?.state ?? dep?.readyState;
report.steps.vercel = { id: dep?.uid, url: dep?.url, state }; save();
if (state !== "READY") abort(`Vercel deployment ${dep?.uid ?? "(not found)"} is ${state ?? "missing"}. Do not redeploy blindly: inspect it (vercel inspect ${dep?.url ?? ""} --logs). The previous production deployment keeps serving until a new one is READY.`);
console.log(`  ✓ ${dep.url} READY`);

step("Release 6/7: Render production worker and site host at the release commit");
for (const [id, name] of [[RENDER.worker, "worker"], [RENDER.siteHost, "site host"]]) {
  const d = await render(`/services/${id}/deploys`, { method: "POST", body: { commitId: commit, clearCache: "do_not_clear" } });
  if (!d.ok) abort(`Render ${name}: deploy request failed (${d.status}).`);
  let st = d.json.status;
  for (let i = 0; i < 80 && !["live", "build_failed", "update_failed", "canceled", "deactivated"].includes(st); i++) { await sleep(15_000); st = (await render(`/services/${id}/deploys/${d.json.id}`)).json?.status; }
  report.steps[`render_${name}`] = { id: d.json.id, status: st }; save();
  if (st !== "live") abort(`Render ${name} deploy ${d.json.id} ended ${st}. The previous version keeps running; inspect with render logs -r ${id}.`);
  console.log(`  ✓ ${name} ${d.json.id} live`);
}

// ── 6. verification ────────────────────────────────────────────────────────────────────────────────────────────────
step("Release 7/7: verify production");
let verified = 0;
const v = (cond, m) => { console.log(`  ${cond ? "✓" : "✗"} ${m}`); report.checks.push({ id: "post", ok: !!cond, detail: m }); if (!cond) verified++; };
const alias = await vercel(`/v13/deployments/app.theaitherly.com`);
v(alias.json?.meta?.githubCommitSha === commit, `app.theaitherly.com serves ${alias.json?.meta?.githubCommitSha?.slice(0, 7) ?? "?"} (expected ${commit.slice(0, 7)})`);
const health = await http(`${PROD.origin}/api/health`);
v(health.ok && health.json?.ok, `/api/health ${health.status}`);
const ready = await http(`${PROD.origin}/api/health/payments`);
v(ready.ok && ready.json?.ok && ready.json.mode === "live" && ready.json.environment === "production",
  `payment readiness: ${ready.json ? `${ready.json.environment} · ${ready.json.mode} · ${ready.json.ok ? "all checks pass" : `failing: ${ready.json.checks.filter((c) => !c.ok).map((c) => c.id).join(", ")}`}` : ready.status}`);
const hook = await http(`${PROD.origin}${WEBHOOK_PATH}`, { method: "POST", body: { event: "release.check" }, headers: { "x-paystack-signature": "0".repeat(128) } });
v(hook.status === 401, `webhook ${WEBHOOK_PATH} rejects an invalid signature (${hook.status})`);
report.outcome = verified ? `released with ${verified} failed verification(s)` : "released";
report.finished_at = new Date().toISOString(); save();
console.log(`\n${verified ? "✗" : "✓"} ${report.outcome}. Report: ${REPORT_FILE}`);
console.log(`  Owner check: Paystack Dashboard → Settings → API Keys & Webhooks (Live): webhook URL ${PROD.origin}${WEBHOOK_PATH}`);
process.exit(verified ? 1 : 0);
