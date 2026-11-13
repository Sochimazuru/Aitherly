// Local PostgreSQL 17 without Docker or root: runs the official server binaries that
// ship in the @embedded-postgres/linux-x64 npm package. Data lives on the Linux file
// system (Postgres needs POSIX permissions), by default ~/.local/share/aitherly/pg.
// Usage: node scripts/local-postgres.mjs start|stop|status
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir, platform } from "node:os";
import { join, dirname } from "node:path";
import pg from "pg";
import { loadEnv, root } from "./env.mjs";

const env = loadEnv();
const port = Number(env.AITHERLY_PG_PORT || 54329);
const dataDir = env.AITHERLY_PG_DATA || join(homedir(), ".local", "share", "aitherly", "pg");
const socketDir = join(dirname(dataDir), "socket");

function binDir() {
  if (platform() !== "linux") {
    throw new Error("Embedded Postgres binaries are installed for Linux only. Use Docker Compose (AITHERLY_PG_MODE=external).");
  }
  const req = createRequire(join(root, "package.json"));
  // The package only exports dist/index.js; its binaries sit next to it in native/bin.
  return join(dirname(req.resolve("@embedded-postgres/linux-x64")), "..", "native", "bin");
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(join(binDir(), cmd), args, { encoding: "utf8", ...opts });
  return r;
}

export async function waitReady(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    const c = new pg.Client({ connectionString: url, connectionTimeoutMillis: 1000 });
    try { await c.connect(); await c.end(); return true; } catch { await new Promise((r) => setTimeout(r, 250)); }
  }
  return false;
}

/**
 * After an unclean stop (e.g. a WSL restart) postmaster.pid and the socket lock survive, and
 * their PID may now belong to an unrelated process, so pg_ctl reports "running" and start fails.
 * Only when that PID is not a postgres process are the two lock files moved aside.
 */
function clearStaleLocks() {
  const pidFile = join(dataDir, "postmaster.pid");
  if (!existsSync(pidFile)) return;
  const pid = readFileSync(pidFile, "utf8").split("\n")[0].trim();
  let comm = "";
  try { comm = readFileSync(`/proc/${pid}/comm`, "utf8").trim(); } catch { /* no such process */ }
  if (comm === "postgres") return;
  const stamp = Date.now();
  renameSync(pidFile, join(dirname(dataDir), `postmaster.pid.stale-${stamp}`));
  const sockLock = join(socketDir, `.s.PGSQL.${port}.lock`);
  if (existsSync(sockLock)) { renameSync(sockLock, join(dirname(dataDir), `socket-lock.stale-${stamp}`)); rmSync(join(socketDir, `.s.PGSQL.${port}`), { force: true }); }
  console.log(`[db] cleared stale lock files from an unclean shutdown (PID ${pid} is ${comm || "not running"})`);
}

function isRunning() {
  if (!existsSync(join(dataDir, "PG_VERSION"))) return false;
  if (process.platform === "linux") clearStaleLocks();
  return run("pg_ctl", ["-D", dataDir, "status"]).status === 0;
}

export async function start() {
  if ((env.AITHERLY_PG_MODE || "embedded") !== "embedded") {
    console.log("[db] AITHERLY_PG_MODE=external: expecting your own server (e.g. docker compose up -d).");
    return;
  }
  if (!env.PG_SUPERUSER_PASSWORD || env.PG_SUPERUSER_PASSWORD === "CHANGE_ME") throw new Error("Run `pnpm setup` first (.env is missing).");
  mkdirSync(socketDir, { recursive: true });
  if (!existsSync(join(dataDir, "PG_VERSION"))) {
    mkdirSync(dirname(dataDir), { recursive: true });
    const pw = join(dirname(dataDir), ".pwfile");
    writeFileSync(pw, env.PG_SUPERUSER_PASSWORD, { mode: 0o600 });
    const r = run("initdb", ["-D", dataDir, "-U", "postgres", `--pwfile=${pw}`, "-A", "scram-sha-256", "-E", "UTF8", "--locale=C"]);
    rmSync(pw, { force: true });
    if (r.status !== 0) throw new Error(`initdb failed:\n${r.stderr || r.stdout}`);
    console.log(`[db] initialised ${dataDir}`);
  }
  if (!isRunning()) {
    const r = run("pg_ctl", ["-D", dataDir, "-l", join(dataDir, "server.log"), "-w", "-o",
      `-p ${port} -k ${socketDir} -c listen_addresses=127.0.0.1 -c max_connections=120`, "start"]);
    if (r.status !== 0) throw new Error(`pg_ctl start failed:\n${r.stderr || r.stdout}\nSee ${join(dataDir, "server.log")}`);
    console.log(`[db] PostgreSQL started on 127.0.0.1:${port}`);
  } else {
    console.log(`[db] PostgreSQL already running on 127.0.0.1:${port}`);
  }
  const adminUrl = `postgres://postgres:${encodeURIComponent(env.PG_SUPERUSER_PASSWORD)}@127.0.0.1:${port}/postgres`;
  if (!(await waitReady(adminUrl))) throw new Error("PostgreSQL did not become ready");
  const c = new pg.Client(adminUrl);
  await c.connect();
  const { rowCount } = await c.query("select 1 from pg_database where datname = 'aitherly'");
  if (!rowCount) { await c.query("create database aitherly"); console.log("[db] created database aitherly"); }
  await c.end();
}

export function stop() {
  if (!isRunning()) { console.log("[db] not running"); return; }
  const r = run("pg_ctl", ["-D", dataDir, "-w", "-m", "fast", "stop"]);
  console.log(r.status === 0 ? "[db] stopped" : r.stderr);
}

const cmd = process.argv[2];
if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    if (cmd === "start") await start();
    else if (cmd === "stop") stop();
    else if (cmd === "status") console.log(isRunning() ? `running on 127.0.0.1:${port} (${dataDir})` : "stopped");
    else { console.log("usage: local-postgres.mjs start|stop|status"); process.exitCode = 1; }
  } catch (e) { console.error(String(e.message || e)); process.exitCode = 1; }
}
