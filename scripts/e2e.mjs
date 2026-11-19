// Browser tests on an isolated stack, so the demo database you browse is never touched.
// Recreates the aitherly_e2e database, migrates and seeds it, starts a worker, a site host
// (port 4101) and the production test build (port 3100), runs Playwright, then stops
// everything it started. Requires `pnpm --filter @aitherly/web build:test` first and
// Postgres running (`pnpm db:start`, or `pnpm dev`).
// Usage: node scripts/e2e.mjs [playwright args…]   |   --screenshots   |   --crawl (route health crawl)
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { root, loadEnv } from "./env.mjs";

const pg = createRequire(join(root, "db/package.json"))("pg");
const base = loadEnv();
const DB = "aitherly_e2e";
// Browser tests never receive live payment keys or real AI keys (the config loader strips them too).
for (const k of ["PAYSTACK_SECRET_KEY", "PAYSTACK_PUBLIC_KEY", "OPENROUTER_API_KEY", "AITHERLY_BENCH_OPENROUTER_API_KEY"]) delete base[k];
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !["PAYSTACK_SECRET_KEY", "PAYSTACK_PUBLIC_KEY", "OPENROUTER_API_KEY", "AITHERLY_BENCH_OPENROUTER_API_KEY"].includes(k))), ...base, WEB_URL: "http://localhost:3100", SITE_HOST_URL: "http://localhost:4101", SITE_HOST_PORT: "4101", FORCE_COLOR: "0", BLUEPRINT_STORAGE: "local", BLUEPRINT_LOCAL_STORAGE_DIR: join(tmpdir(), "aitherly-blueprint-e2e") };
for (const k of ["DATABASE_URL", "DATABASE_OWNER_URL", "SITE_DATABASE_URL"]) env[k] = base[k].replace(/\/aitherly$/, `/${DB}`);
if (Object.keys(env).filter((k) => k.endsWith("DATABASE_URL") || k === "DATABASE_OWNER_URL").some((k) => !env[k].endsWith(`/${DB}`))) {
  console.error("[e2e] refusing to run: database URLs were not redirected to the e2e database"); process.exit(1);
}

// 1. Fresh database: repeatable results (seeded approvals, monthly quotas) on every run.
const admin = new pg.Client(base.DATABASE_OWNER_URL.replace(/\/aitherly$/, "/postgres"));
await admin.connect();
await admin.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${DB}' AND pid <> pg_backend_pid()`);
await admin.query(`DROP DATABASE IF EXISTS ${DB}`);
await admin.query(`CREATE DATABASE ${DB}`);
await admin.end();
const run = (args, cwd) => { const r = spawnSync("pnpm", args, { cwd, env, stdio: "inherit" }); if (r.status !== 0) process.exit(r.status ?? 1); };
run(["exec", "tsx", "migrate.ts"], join(root, "db"));
run(["exec", "tsx", "seed.ts"], join(root, "db"));

// 2. Services on their own ports, in their own process groups so they stop cleanly.
const procs = [
  ["worker", ["--filter", "@aitherly/worker", "start"]],
  ["site", ["--filter", "@aitherly/site-host", "start"]],
  ["web", ["--filter", "@aitherly/web", "exec", "next", "start", "-p", "3100", "-H", "127.0.0.1"]],
].map(([name, args]) => {
  const p = spawn("pnpm", args, { cwd: root, env: { ...env, AITHERLY_LOCAL_BUILD: "true", AITHERLY_DIST_DIR: ".next-test" }, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  const tag = (s) => s.on("data", (b) => { if (process.env.E2E_VERBOSE) process.stdout.write(`[${name}] ${b}`); });
  tag(p.stdout); tag(p.stderr);
  return p;
});
const stop = () => { for (const p of procs) { try { process.kill(-p.pid, "SIGTERM"); } catch { /* already gone */ } } };
process.on("SIGINT", () => { stop(); process.exit(130); });

const ready = async (url) => {
  for (let i = 0; i < 120; i++) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(5000) }); if (r.status < 500) return; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`[e2e] ${url} did not start`);
};
try {
  await ready("http://localhost:3100/login");
  await ready("http://localhost:4101/health");
  console.log("[e2e] isolated stack ready: web :3100, site host :4101, database aitherly_e2e");
  // 3. Playwright against the isolated stack, or (--screenshots) the docs/screenshots set from the fresh seed.
  const shots = process.argv.includes("--screenshots");
  const crawl = process.argv.includes("--crawl");
  const r = crawl
    ? spawnSync("node", ["scripts/crawl.mjs"], { cwd: root, env, stdio: "inherit" })
    : shots
    ? spawnSync("node", ["scripts/screenshots.mjs"], { cwd: root, env, stdio: "inherit" })
    : spawnSync("pnpm", ["exec", "playwright", "test", ...process.argv.slice(2)], { cwd: root, env, stdio: "inherit" });
  process.exitCode = r.status ?? 1;
} finally {
  stop();
}
