// One-time local setup: create .env with generated local secrets, start Postgres,
// run migrations and seed demo data. Safe to re-run (never overwrites an existing .env).
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { root } from "./env.mjs";

const envFile = join(root, ".env");
if (!existsSync(envFile)) {
  let text = readFileSync(join(root, ".env.example"), "utf8");
  const gen = (k) => (k === "AITHERLY_LOCAL_KEK" ? randomBytes(32).toString("base64") : randomBytes(18).toString("base64url"));
  text = text.replace(/^([A-Z0-9_]+)=CHANGE_ME/gm, (_, k) => `${k}=${gen(k)}`);
  writeFileSync(envFile, text, { mode: 0o600 });
  console.log("[setup] wrote .env with generated local secrets (not committed)");
} else {
  console.log("[setup] .env exists, keeping it");
}
const step = (args) => {
  const r = spawnSync(args[0], args.slice(1), { stdio: "inherit", cwd: root, shell: false });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
step(["node", "scripts/local-postgres.mjs", "start"]);
step(["pnpm", "exec", "tsx", "db/migrate.ts"]);
step(["pnpm", "exec", "tsx", "db/seed.ts"]);
console.log("\n[setup] done. Start everything with: pnpm dev");
