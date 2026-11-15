import { readFileSync, existsSync } from "node:fs";

// Integration tests use a separate database (aitherly_test) so demo data is never touched.
// AITHERLY_TEST_ENV_FILE points the suite at another cluster (e.g. the managed-Postgres
// rehearsal in scripts/supabase-rehearsal.mjs) without touching .env.
export function testEnv(): Record<string, string> {
  const file = process.env.AITHERLY_TEST_ENV_FILE || ".env";
  if (!existsSync(file)) return {};
  const raw = Object.fromEntries(readFileSync(file, "utf8").split(/\r?\n/).filter((l) => /^[A-Z0-9_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/\s+#.*$/, "").trim()]));
  const sub = (v: string) => v.replace(/\$\{([A-Z0-9_]+)\}/g, (_, k) => raw[k] ?? "");
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) out[k] = sub(v);
  for (const k of ["DATABASE_URL", "DATABASE_OWNER_URL", "SITE_DATABASE_URL", "TEST_ASSERT_URL"]) if (out[k]) out[k] = out[k].replace(/\/aitherly$/, "/aitherly_test");
  // Live payment keys and real AI keys never enter the test environment (see NEVER_IN_TESTS in @aitherly/config).
  for (const k of ["PAYSTACK_SECRET_KEY", "PAYSTACK_PUBLIC_KEY", "OPENROUTER_API_KEY", "AITHERLY_BENCH_OPENROUTER_API_KEY"]) delete out[k];
  out.MOCK_STREAM_DELAY_MS = "0";
  out.NODE_ENV = "test";
  return out;
}

