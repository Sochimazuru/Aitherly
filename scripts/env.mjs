// Minimal .env loader for plain-Node scripts (no TypeScript runtime needed).
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export function loadEnv() {
  const file = join(root, ".env");
  if (!existsSync(file)) return { ...process.env };
  const out = {};
  for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.replace(/\s+#.*$/, "").trim();
    if (!line || line.startsWith("#")) continue;
    const i = line.indexOf("=");
    if (i < 0) continue;
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  const merged = { ...out, ...process.env };
  for (const k of Object.keys(out)) {
    if (process.env[k] !== undefined) continue;
    merged[k] = out[k].replace(/\$\{([A-Z0-9_]+)\}/g, (_, n) => merged[n] ?? "");
  }
  return merged;
}
