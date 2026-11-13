// One command for local development: Postgres, migrations, seed (first run only),
// then the web app, the worker and the site host with prefixed logs.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { root, loadEnv } from "./env.mjs";

if (!existsSync(join(root, ".env"))) { console.error("No .env yet. Run: pnpm setup"); process.exit(1); }
const env = loadEnv();

// On a Windows-mounted drive (WSL), keep Next's build cache on the Linux file system:
// it is written constantly and drvfs makes that slow and racy.
import { lstatSync, mkdirSync, symlinkSync } from "node:fs";
import { homedir } from "node:os";
const nextDir = join(root, "apps/web/.next");
if (root.startsWith("/mnt/") && !existsSync(nextDir)) {
  const target = join(homedir(), ".cache/aitherly/web-next");
  mkdirSync(target, { recursive: true });
  try { lstatSync(nextDir); } catch { symlinkSync(target, nextDir); console.log(`[dev] .next -> ${target}`); }
  // Server-external packages (pg, linkedom, sanitize-html) resolve from the build output.
  const nm = join(target, "..", "node_modules");
  try { lstatSync(nm); } catch { symlinkSync(join(root, "apps/web/node_modules"), nm); }
}
// Polling over the Windows drive (9P) is expensive; a 3 s interval keeps it light (WSL stability).
const polling = root.startsWith("/mnt/") ? { WATCHPACK_POLLING: "3000" } : {};
const run = (cmd, args, cwd = root) => { const r = spawnSync(cmd, args, { stdio: "inherit", cwd }); if (r.status !== 0) process.exit(r.status ?? 1); };
// WSL: keep a small memory/process log on the Linux disk so a VM crash leaves evidence.
if (root.startsWith("/mnt/")) spawn("bash", [join(root, "scripts/wsl-health.sh")], { detached: true, stdio: "ignore" }).unref();
run("node", ["scripts/local-postgres.mjs", "start"]);
run("pnpm", ["exec", "tsx", "migrate.ts"], join(root, "db"));
run("pnpm", ["exec", "tsx", "seed.ts"], join(root, "db"));

const colors = { web: "\x1b[36m", worker: "\x1b[35m", site: "\x1b[33m" };
const procs = [
  ["web", "pnpm", ["--filter", "@aitherly/web", "dev"]],
  ["worker", "pnpm", ["--filter", "@aitherly/worker", "dev"]],
  ["site", "pnpm", ["--filter", "@aitherly/site-host", "dev"]],
].map(([name, cmd, args]) => {
  const p = spawn(cmd, args, { cwd: root, env: { ...process.env, ...env, ...polling, FORCE_COLOR: "1" } });
  const tag = `${colors[name]}[${name}]\x1b[0m `;
  const pipe = (s) => s.on("data", (b) => process.stdout.write(b.toString().split("\n").filter(Boolean).map((l) => tag + l).join("\n") + "\n"));
  pipe(p.stdout); pipe(p.stderr);
  p.on("exit", (code) => console.log(`${tag}exited (${code})`));
  return p;
});
console.log(`\nAitherly is starting:\n  app        ${env.WEB_URL}\n  site host  ${env.SITE_HOST_URL}\n  providers  mock only (no external calls)\n`);
const stop = () => { for (const p of procs) p.kill("SIGTERM"); setTimeout(() => process.exit(0), 1500); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
