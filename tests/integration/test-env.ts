import { readFileSync, existsSync } from "node:fs";

// Integration tests use a separate database (aitherly_test) so demo data is never touched.
export function testEnv(): Record<string, string> {
  if (!existsSync(".env")) return {};
  const raw = Object.fromEntries(readFileSync(".env", "utf8").split(/\r?\n/).filter((l) => /^[A-Z0-9_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/\s+#.*$/, "").trim()]));
  const sub = (v: string) => v.replace(/\$\{([A-Z0-9_]+)\}/g, (_, k) => raw[k] ?? "");
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) out[k] = sub(v);
  for (const k of ["DATABASE_URL", "DATABASE_OWNER_URL", "SITE_DATABASE_URL"]) if (out[k]) out[k] = out[k].replace(/\/aitherly$/, "/aitherly_test");
  out.MOCK_STREAM_DELAY_MS = "0";
  out.NODE_ENV = "test";
  return out;
}

