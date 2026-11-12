// Local PostgreSQL 17 without Docker or root: runs the official server binaries that
// ship in the @embedded-postgres/linux-x64 npm package. Data lives on the Linux file
// system (Postgres needs POSIX permissions), by default ~/.local/share/aitherly/pg.
// Usage: node scripts/local-postgres.mjs start|stop|status
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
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

function isRunning() {
  if (!existsSync(join(dataDir, "PG_VERSION"))) return false;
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
