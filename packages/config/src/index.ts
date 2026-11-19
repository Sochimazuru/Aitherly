import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { expand } from "dotenv-expand";
import { z } from "zod";

/** Walks up from cwd to the monorepo root (the folder holding pnpm-workspace.yaml). */
export function repoRoot(start = process.cwd()): string {
  let dir = resolve(start);
  for (;;) {
    if (existsSync(join(dir, "pnpm-workspace.yaml"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return resolve(start);
    dir = parent;
  }
}

/**
 * Credentials that must never exist inside tests or local test builds (browser tests), even though the
 * developer's .env may hold them: live payment keys and real AI keys. Tests set their own fakes explicitly.
 */
export const NEVER_IN_TESTS = ["PAYSTACK_SECRET_KEY", "PAYSTACK_PUBLIC_KEY", "OPENROUTER_API_KEY", "AITHERLY_BENCH_OPENROUTER_API_KEY", "TAVILY_API_KEY"] as const;

let loaded = false;
function loadFiles() {
  if (loaded) return;
  loaded = true;
  const file = join(repoRoot(), ".env");
  const preset = new Set(Object.keys(process.env));
  if (existsSync(file)) expand(loadDotenv({ path: file, quiet: true }));
  // Drop these only when they came from the .env file; a value a test sets itself (a generated fake) is kept.
  if (process.env.NODE_ENV === "test" || process.env.AITHERLY_LOCAL_BUILD === "true") for (const k of NEVER_IN_TESTS) if (!preset.has(k)) delete process.env[k];
}

const bool = z.enum(["true", "false"]).transform((v) => v === "true");

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    /** Which process is running: decides which credentials it needs (least privilege). */
    AITHERLY_PROCESS: z.enum(["web", "worker", "site-host", "migrate"]).default("web"),
    /** Deployment stage. Production-only rules (real email provider) apply only to "production". */
    AITHERLY_ENV: z.enum(["local", "staging", "production"]).default("local"),
    /** app_login connection. Required by web, worker and migrations; never given to the site host. */
    DATABASE_URL: z.string().url().optional(),
    DATABASE_OWNER_URL: z.string().url().optional(),
    SITE_DATABASE_URL: z.string().url().optional(),
    /** Key-encryption key for BYOK secrets (local KMS adapter). Not used by the site host. */
    AITHERLY_LOCAL_KEK: z
      .string()
      .refine((v) => Buffer.from(v, "base64").length === 32, "AITHERLY_LOCAL_KEK must be 32 bytes, base64")
      .optional(),
    /** Previous KEKs (comma-separated base64) kept only to decrypt secrets wrapped before a rotation. */
    AITHERLY_LOCAL_KEK_PREVIOUS: z
      .string()
      .refine((v) => v.split(",").every((k) => Buffer.from(k.trim(), "base64").length === 32), "AITHERLY_LOCAL_KEK_PREVIOUS must be 32-byte base64 keys, comma-separated")
      .optional(),
    AITHERLY_DEMO_AUTH: bool.default("false"),
    /** Opt-in: allow demo sign-in in an optimised local build. Only honoured for a localhost WEB_URL. */
    AITHERLY_LOCAL_BUILD: bool.default("false"),
    /** mock = deterministic offline responders (local and tests). live = real provider calls (OpenRouter). */
    AITHERLY_PROVIDER_MODE: z.enum(["mock", "live"], {
      errorMap: () => ({ message: "AITHERLY_PROVIDER_MODE must be mock or live." }),
    }),
    MOCK_STREAM_DELAY_MS: z.coerce.number().int().min(0).max(500).default(14),

    // ── Real AI (server-side only; nothing here is NEXT_PUBLIC_). Used when AITHERLY_PROVIDER_MODE=live.
    /** The only live AI gateway. Requests are routed by OpenRouter to zero-data-retention endpoints. */
    AI_PROVIDER: z.enum(["openrouter"]).default("openrouter"),
    /** Platform OpenRouter key (a secret: hosting secret managers only). Give it its own monthly limit at OpenRouter. */
    OPENROUTER_API_KEY: z.string().regex(/^sk-or-/, "OPENROUTER_API_KEY must be an OpenRouter key (sk-or-…).").optional(),
    /** Tavily search key: worker-only. Queries are generalized and only sent after DPA confirmation. */
    TAVILY_API_KEY: z.string().min(1).optional(),
    /** Explicit master switch for outbound Tavily searches. Off by default. */
    TAVILY_SEARCH_ENABLED: bool.default("false"),
    // Aitherly Blueprint: private Supabase Storage (signed URLs only) and the analysis worker's model routing.
    SUPABASE_URL: z.string().url().optional(),
    /** Server-only. Never sent to the browser. Used for signed upload/download URLs and deletes. */
    SUPABASE_SERVICE_ROLE: z.string().min(20).optional(),
    /** "local": uploads go to a directory on this machine (development and tests only). */
    BLUEPRINT_STORAGE: z.enum(["supabase", "local"]).default("supabase"),
    BLUEPRINT_LOCAL_STORAGE_DIR: z.string().default(".blueprint-storage"),
    JOB_COST_LIMIT_USD: z.coerce.number().positive().max(5).default(0.5),
    /** Largest upload accepted, in MB: 500 per the spec; must not exceed the Supabase project's per-file limit (Free plan: 50). */
    /** YouTube blocks downloads from cloud servers ("confirm you're not a bot"); off until a residential proxy is configured. */
    BLUEPRINT_YOUTUBE_LINKS: bool.default("false"),
    BLUEPRINT_MAX_UPLOAD_MB: z.coerce.number().int().min(10).max(5000).default(500),
    MODEL_VISION: z.string().default("google/gemini-2.5-flash,google/gemini-2.5-flash-lite,qwen/qwen2.5-vl-72b-instruct"),
    MODEL_SYNTHESIS: z.string().default("anthropic/claude-sonnet-5.5,anthropic/claude-sonnet-4.5"),
    MODEL_FORMAT: z.string().default("google/gemini-2.5-flash-lite,openai/gpt-5-nano"),
    POSTHOG_KEY: z.string().optional(),
    POSTHOG_HOST: z.string().url().default("https://eu.i.posthog.com"),
    /** True only after the operator has obtained and signed Tavily's GDPR DPA. */
    TAVILY_DPA_CONFIRMED: bool.default("false"),
    /** True only after at least 30 days of prior subprocessor notice have elapsed. */
    TAVILY_NOTICE_PERIOD_COMPLETE: bool.default("false"),
    /** Per-workspace ceiling on outbound web searches in any 24 hours, across all agents. */
    WEB_RESEARCH_DAILY_SEARCHES: z.coerce.number().int().min(0).max(1000).default(40),
    /** Model per tier, OpenRouter "provider/model" ids. Defaults chosen from the 2026-11 benchmark (deploy/production/FINAL_LAUNCH_HANDOFF.md). */
    AI_MODEL_FAST: z.string().regex(/^[a-z0-9-]+\/[a-z0-9._:-]+$/, "AI_MODEL_* must be an OpenRouter provider/model id.").default("anthropic/claude-haiku-5.5"),
    AI_MODEL_STANDARD: z.string().regex(/^[a-z0-9-]+\/[a-z0-9._:-]+$/, "AI_MODEL_* must be an OpenRouter provider/model id.").default("google/gemini-3.1-flash-lite"),
    AI_MODEL_DEEP: z.string().regex(/^[a-z0-9-]+\/[a-z0-9._:-]+$/, "AI_MODEL_* must be an OpenRouter provider/model id.").default("anthropic/claude-haiku-5.5"),
    /** Per-request timeout. 408/429/5xx and connection errors are retried twice with backoff. */
    AI_TIMEOUT_MS: z.coerce.number().int().min(5_000).max(600_000).default(120_000),
    /** Concurrent provider calls per process. */
    AI_MAX_CONCURRENCY: z.coerce.number().int().min(1).max(64).default(4),
    /** Daily platform-key spend caps in USD (UTC day). Calls are refused once reached. */
    AI_WORKSPACE_DAILY_USD: z.coerce.number().min(0).max(10_000).default(5),
    AI_PLATFORM_DAILY_USD: z.coerce.number().min(0).max(100_000).default(50),
    /** Hard monthly ceiling (UTC calendar month) for platform-funded AI, shared by every process through the database. */
    AI_PLATFORM_MONTHLY_USD: z.coerce.number().min(0).max(100_000).default(20),
    /** Test-only: loopback stand-in for the OpenRouter API. */
    OPENROUTER_API_BASE: z.string().url().optional(),
    WEB_URL: z.string().url().default("http://localhost:3000"),
    SITE_HOST_URL: z.string().url().default("http://localhost:4100"),
    SITE_HOST_PORT: z.coerce.number().int().default(4100),
    /** Customer sites are served at <slug>.<SITE_HOST_DOMAIN> (e.g. sites.theaitherly.com). Unset locally: path form /p/<slug>. */
    SITE_HOST_DOMAIN: z.string().regex(/^(?=.{4,200}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/, "SITE_HOST_DOMAIN must be a bare hostname such as sites.theaitherly.com.").optional(),
    WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(32).default(6),

    // ── Database TLS and pooling (managed Postgres). Local development uses neither.
    /** PEM of the CA that signs the database server certificate (e.g. Supabase Root 2021 CA). "\n" escapes allowed. */
    DATABASE_SSL_CA: z.string().optional(),
    /** Alternative to DATABASE_SSL_CA: path to the PEM file. */
    DATABASE_SSL_CA_FILE: z.string().optional(),
    /** Connections per process. Serverless web instances: ~3 against a transaction pooler. */
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(24),
    SITE_DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(6),

    // ── Authentication. Provider secrets stay server-side; nothing here is NEXT_PUBLIC_.
    /** 32+ random bytes (base64/hex). Encrypts OAuth transaction cookies. Required in production. */
    AUTH_SECRET: z.string().min(32).optional(),
    /** Public base URL used for OAuth redirect URIs and email links. Defaults to WEB_URL. */
    AUTH_URL: z.string().url().optional(),
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    GITHUB_CLIENT_ID: z.string().optional(),
    GITHUB_CLIENT_SECRET: z.string().optional(),
    /** Test-only: loopback contract servers standing in for Google (OIDC issuer) and GitHub. */
    GOOGLE_ISSUER_OVERRIDE: z.string().url().optional(),
    GITHUB_BASE_OVERRIDE: z.string().url().optional(),
    /** capture = store in core.email_outbox only (local and test); resend = deliver via Resend. */
    EMAIL_PROVIDER: z.enum(["capture", "resend"]).default("capture"),
    RESEND_API_KEY: z.string().optional(),
    /** Sender, on the verified Resend domain, e.g. "Aitherly <no-reply@mail.theaitherly.com>". */
    EMAIL_FROM: z.string().optional(),
    /** Test-only: loopback stand-in for the Resend API. */
    RESEND_API_BASE: z.string().url().optional(),

    // ── Business inboxes (Zoho Mail) for support, privacy and billing requests. Never invented:
    // unset means requests go through the contact form, which stores them for the team.
    SUPPORT_EMAIL: z.string().email().optional(),
    /** Comma-separated emails allowed into /admin (verified, non-demo accounts only). Empty: nobody. */
    ADMIN_EMAILS: z.string().optional(),
    /** Net revenue per credit in USD used for contribution-margin reporting (lowest credit price less payment fees). */
    AI_CREDIT_NET_USD: z.coerce.number().min(0.001).max(10).default(0.0375),
    PRIVACY_EMAIL: z.string().email().optional(),
    BILLING_EMAIL: z.string().email().optional(),
    /** Where contact-form notifications go (reply-to is the visitor). Defaults to SUPPORT_EMAIL. */
    CONTACT_INBOX: z.string().email().optional(),

    // ── Payments. Provider code is mode-independent; only these values change between test and live.
    PAYMENTS_PROVIDER: z.enum(["mock", "paystack", "flutterwave"]).default("mock"),
    PAYSTACK_MODE: z.enum(["test", "live"]).default("test"),
    /** LIVE credentials only (sk_live_ / pk_live_). Used only when PAYSTACK_MODE=live. */
    PAYSTACK_SECRET_KEY: z.string().optional(),
    PAYSTACK_PUBLIC_KEY: z.string().optional(),
    /** TEST credentials only (sk_test_ / pk_test_). Used only when PAYSTACK_MODE=test. No fallback between modes. */
    PAYSTACK_TEST_SECRET_KEY: z.string().optional(),
    PAYSTACK_TEST_PUBLIC_KEY: z.string().optional(),
    /** Optional. Paystack signs webhooks with the account secret key; set this only if Paystack issues a separate signing secret. */
    PAYSTACK_WEBHOOK_SECRET: z.string().optional(),
    /** Collection currency sent to Paystack. Prices are always shown in USD; anything else is converted server-side. */
    PAYSTACK_CURRENCY: z.enum(["NGN", "USD"]).default("NGN"),
    /** USD→collection-currency rate source (server-side only) and how old a cached rate may be before checkout is refused. */
    FX_PROVIDER: z.enum(["open-er-api"]).default("open-er-api"),
    FX_REFRESH_MINUTES: z.coerce.number().int().min(5).max(1440).default(60),
    FX_MAX_AGE_HOURS: z.coerce.number().min(1).max(72).default(36),
    /** Test-only: loopback stand-in for the exchange-rate API. */
    FX_API_BASE: z.string().url().optional(),
    /**
     * Live payments on staging (review deployment): comma-separated account emails allowed to start a live
     * checkout. Empty or unset: nobody, so a review deployment never exposes a public live checkout.
     */
    PAYMENTS_LIVE_REVIEWERS: z.string().optional(),
    /** Owner approval gate: live payments stay off until this is explicitly "true". */
    PAYMENTS_LIVE_APPROVED: bool.default("false"),
    /** Test-only: point the adapter at a local contract server. Ignored unless mode is test and the host is loopback. */
    PAYSTACK_API_BASE: z.string().url().optional(),
    FLUTTERWAVE_MODE: z.enum(["test", "live"]).default("test"),
    FLUTTERWAVE_SECRET_KEY: z.string().optional(),
    FLUTTERWAVE_PUBLIC_KEY: z.string().optional(),
    FLUTTERWAVE_WEBHOOK_HASH: z.string().optional(),
    FLUTTERWAVE_API_BASE: z.string().url().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.NODE_ENV === "production" && v.AITHERLY_DEMO_AUTH && !(v.AITHERLY_LOCAL_BUILD && isLocalUrl(v.WEB_URL))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["AITHERLY_DEMO_AUTH"],
        message: "Demo authentication cannot be enabled when NODE_ENV=production (except a local build: AITHERLY_LOCAL_BUILD=true with a localhost WEB_URL).",
      });
    }
    // Credentials per process: the site host gets only site_login; everything else needs app_login and the KEK.
    if (v.AITHERLY_PROCESS === "site-host") {
      if (!v.SITE_DATABASE_URL) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["SITE_DATABASE_URL"], message: "The site host needs SITE_DATABASE_URL (site_login)." });
    } else {
      if (!v.DATABASE_URL) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["DATABASE_URL"], message: "DATABASE_URL is required." });
      if (!v.AITHERLY_LOCAL_KEK && v.AITHERLY_PROCESS !== "migrate") ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["AITHERLY_LOCAL_KEK"], message: "AITHERLY_LOCAL_KEK is required (32 bytes, base64)." });
    }
    // A deployed app must verify the database server certificate (sslmode=verify-full equivalent).
    const ownDb = v.AITHERLY_PROCESS === "site-host" ? v.SITE_DATABASE_URL : v.DATABASE_URL;
    const dbHost = (() => { try { return new URL(ownDb ?? "").hostname; } catch { return ""; } })();
    if (v.NODE_ENV === "production" && dbHost && !["localhost", "127.0.0.1", "::1", "[::1]"].includes(dbHost) && !v.DATABASE_SSL_CA && !v.DATABASE_SSL_CA_FILE) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["DATABASE_SSL_CA"], message: "A remote database in production requires DATABASE_SSL_CA or DATABASE_SSL_CA_FILE (certificate-verified TLS)." });
    }
    // Authentication configuration.
    const deployed = v.NODE_ENV === "production" && !(v.AITHERLY_LOCAL_BUILD && isLocalUrl(v.WEB_URL));
    if (deployed && v.AITHERLY_PROCESS === "web" && !v.AUTH_SECRET) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["AUTH_SECRET"], message: "AUTH_SECRET is required for a deployed web app." });
    if (v.AITHERLY_ENV === "production" && ["web", "worker"].includes(v.AITHERLY_PROCESS) && v.EMAIL_PROVIDER === "capture") ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["EMAIL_PROVIDER"], message: "Production needs a real email provider (EMAIL_PROVIDER=resend) for verification and password reset." });
    if (v.EMAIL_PROVIDER === "resend" && (!v.RESEND_API_KEY || !v.EMAIL_FROM)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["RESEND_API_KEY"], message: "EMAIL_PROVIDER=resend needs RESEND_API_KEY and EMAIL_FROM." });
    if (!!v.GOOGLE_CLIENT_ID !== !!v.GOOGLE_CLIENT_SECRET) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["GOOGLE_CLIENT_SECRET"], message: "Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or neither." });
    if (!!v.GITHUB_CLIENT_ID !== !!v.GITHUB_CLIENT_SECRET) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["GITHUB_CLIENT_SECRET"], message: "Set both GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET, or neither." });
    if (v.EMAIL_FROM && !/^(?:[^<>@\s][^<>@]*<)?[^<>@\s]+@[^<>@\s]+\.[a-z]{2,}>?$/i.test(v.EMAIL_FROM.trim())) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["EMAIL_FROM"], message: 'EMAIL_FROM must be an address or "Name <address>".' });
    // Real AI: the processes that run models need the platform key in live mode; production must not run on mock output.
    if (v.AITHERLY_PROVIDER_MODE === "live" && ["web", "worker"].includes(v.AITHERLY_PROCESS) && !v.OPENROUTER_API_KEY) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["OPENROUTER_API_KEY"], message: "AITHERLY_PROVIDER_MODE=live needs OPENROUTER_API_KEY." });
    if (v.AITHERLY_ENV === "production" && ["web", "worker"].includes(v.AITHERLY_PROCESS) && v.AITHERLY_PROVIDER_MODE !== "live") ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["AITHERLY_PROVIDER_MODE"], message: "Production must use real AI (AITHERLY_PROVIDER_MODE=live), never mock output." });
    for (const k of ["GOOGLE_ISSUER_OVERRIDE", "GITHUB_BASE_OVERRIDE", "RESEND_API_BASE", "OPENROUTER_API_BASE", "FX_API_BASE"] as const) {
      if (v[k] && (deployed || !isLocalUrl(v[k]!))) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [k], message: `${k} may only point at a loopback test server outside production.` });
    }
    if (v.AITHERLY_ENV === "production" && ["web", "site-host"].includes(v.AITHERLY_PROCESS) && !v.SITE_HOST_DOMAIN) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["SITE_HOST_DOMAIN"], message: "Production needs SITE_HOST_DOMAIN (customer sites are served at <slug>.<domain>)." });
    // Payment configuration must be internally consistent, or nothing payment-related starts.
    for (const issue of paymentConfigIssues(v)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [issue.key], message: issue.message });
  });

type PaymentEnv = { NODE_ENV: string; AITHERLY_ENV?: string; WEB_URL: string; PAYMENTS_PROVIDER: string; PAYSTACK_MODE: "test" | "live"; PAYSTACK_SECRET_KEY?: string; PAYSTACK_PUBLIC_KEY?: string;
  PAYSTACK_TEST_SECRET_KEY?: string; PAYSTACK_TEST_PUBLIC_KEY?: string;
  PAYMENTS_LIVE_APPROVED: boolean; PAYSTACK_API_BASE?: string; FLUTTERWAVE_MODE: "test" | "live"; FLUTTERWAVE_SECRET_KEY?: string; FLUTTERWAVE_PUBLIC_KEY?: string;
  FLUTTERWAVE_WEBHOOK_HASH?: string; FLUTTERWAVE_API_BASE?: string };

/**
 * Startup validation for payment credentials. Messages name variables, never values.
 * Test mode must use test keys and live mode live keys; live additionally needs the owner's
 * approval flag and an https public URL.
 */
export function paymentConfigIssues(v: PaymentEnv): { key: string; message: string }[] {
  const out: { key: string; message: string }[] = [];
  const prefixCheck = (key: string, val: string | undefined, want: string) => {
    if (val && !val.startsWith(want)) out.push({ key, message: `${key} does not match the configured mode (expected a ${want}… key).` });
  };
  if (v.PAYMENTS_PROVIDER === "paystack") {
    const m = v.PAYSTACK_MODE;
    // Each name holds exactly one kind of key, whatever the mode, so a misplaced key is caught at startup.
    prefixCheck("PAYSTACK_SECRET_KEY", v.PAYSTACK_SECRET_KEY, "sk_live_");
    prefixCheck("PAYSTACK_PUBLIC_KEY", v.PAYSTACK_PUBLIC_KEY, "pk_live_");
    prefixCheck("PAYSTACK_TEST_SECRET_KEY", v.PAYSTACK_TEST_SECRET_KEY, "sk_test_");
    prefixCheck("PAYSTACK_TEST_PUBLIC_KEY", v.PAYSTACK_TEST_PUBLIC_KEY, "pk_test_");
    // The selected mode uses only its own pair; there is no fallback to the other mode's keys.
    const sk = m === "test" ? "PAYSTACK_TEST_SECRET_KEY" as const : "PAYSTACK_SECRET_KEY" as const;
    if (!v[sk]) out.push({ key: sk, message: `${sk} is required when PAYMENTS_PROVIDER=paystack and PAYSTACK_MODE=${m}.` });
    // A deployed test-mode service must not hold live keys at all (they stay out of production until the live cutover).
    if (m === "test" && v.AITHERLY_ENV === "production" && (v.PAYSTACK_SECRET_KEY || v.PAYSTACK_PUBLIC_KEY)) out.push({ key: "PAYSTACK_SECRET_KEY", message: "PAYSTACK_MODE=test in production: remove the live PAYSTACK_SECRET_KEY / PAYSTACK_PUBLIC_KEY until the approved live cutover." });
    if (m === "live") {
      if (!v.PAYMENTS_LIVE_APPROVED) out.push({ key: "PAYMENTS_LIVE_APPROVED", message: "Live Paystack mode requires PAYMENTS_LIVE_APPROVED=true (owner approval of the live cutover)." });
      if (!v.WEB_URL.startsWith("https://") || isLocalUrl(v.WEB_URL)) out.push({ key: "WEB_URL", message: "Live payments require a public https WEB_URL." });
      if (v.PAYSTACK_API_BASE) out.push({ key: "PAYSTACK_API_BASE", message: "PAYSTACK_API_BASE overrides are not allowed in live mode." });
    }
    if (v.PAYSTACK_API_BASE && !isLocalUrl(v.PAYSTACK_API_BASE)) out.push({ key: "PAYSTACK_API_BASE", message: "PAYSTACK_API_BASE may only point at a loopback test server." });
  }
  if (v.PAYMENTS_PROVIDER === "flutterwave") {
    const m = v.FLUTTERWAVE_MODE;
    if (!v.FLUTTERWAVE_SECRET_KEY) out.push({ key: "FLUTTERWAVE_SECRET_KEY", message: "FLUTTERWAVE_SECRET_KEY is required when PAYMENTS_PROVIDER=flutterwave." });
    if (!v.FLUTTERWAVE_WEBHOOK_HASH) out.push({ key: "FLUTTERWAVE_WEBHOOK_HASH", message: "FLUTTERWAVE_WEBHOOK_HASH is required to verify Flutterwave webhooks." });
    if (v.FLUTTERWAVE_SECRET_KEY && (m === "test") !== v.FLUTTERWAVE_SECRET_KEY.includes("_TEST-")) out.push({ key: "FLUTTERWAVE_SECRET_KEY", message: `FLUTTERWAVE_SECRET_KEY does not match FLUTTERWAVE_MODE=${m}.` });
    if (m === "live" && !v.PAYMENTS_LIVE_APPROVED) out.push({ key: "PAYMENTS_LIVE_APPROVED", message: "Live Flutterwave mode requires PAYMENTS_LIVE_APPROVED=true." });
    if (v.FLUTTERWAVE_API_BASE && !isLocalUrl(v.FLUTTERWAVE_API_BASE)) out.push({ key: "FLUTTERWAVE_API_BASE", message: "FLUTTERWAVE_API_BASE may only point at a loopback test server." });
  }
  return out;
}

export type Env = z.infer<typeof schema>;
let cached: Env | null = null;

/** Validated environment. Throws a readable error listing every invalid variable. */
export function env(): Env {
  if (cached) return cached;
  loadFiles();
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid Aitherly environment:\n${lines.join("\n")}\nRun \`pnpm setup\` to create .env.`);
  }
  cached = parsed.data;
  return cached;
}

/** Demo sign-in is available only outside production and only when explicitly enabled. */
/** True only for loopback hosts: a deployed app never has one. */
export function isLocalUrl(u: string): boolean {
  try { return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(u).hostname); } catch { return false; }
}

/**
 * Demo sign-in is available in development, and in an optimised build only when it is
 * explicitly marked local (AITHERLY_LOCAL_BUILD=true) and served on a loopback URL.
 */
export function demoAuthEnabled(): boolean {
  const e = env();
  if (!e.AITHERLY_DEMO_AUTH) return false;
  return e.NODE_ENV !== "production" || (e.AITHERLY_LOCAL_BUILD && isLocalUrl(e.WEB_URL));
}

/**
 * The local mock checkout exists only for local development and local test builds, and never
 * alongside a real payment provider. A deployed build cannot grant credits through it.
 */
export function mockPaymentsEnabled(): boolean {
  const e = env();
  if (e.PAYMENTS_PROVIDER !== "mock") return false;
  return e.NODE_ENV !== "production" || (e.AITHERLY_LOCAL_BUILD && isLocalUrl(e.WEB_URL));
}

/** Secret for OAuth transaction cookies. Locally derived from the local KEK when unset. */
export function authSecret(): Buffer {
  const e = env();
  if (e.AUTH_SECRET) return Buffer.from(e.AUTH_SECRET, "utf8");
  return Buffer.concat([Buffer.from("aitherly-local-auth:"), localKek()]);
}
export function authUrl(): string { const e = env(); return (e.AUTH_URL ?? e.WEB_URL).replace(/\/$/, ""); }
/** Test identity provider stands in for Google/GitHub only where demo auth is allowed. */
export function testIdentityProviderEnabled(provider: "google" | "github"): boolean {
  const e = env();
  const configured = provider === "google" ? !!e.GOOGLE_CLIENT_ID : !!e.GITHUB_CLIENT_ID;
  return !configured && demoAuthEnabled();
}

/** Tests only: drop the cached environment so changed process.env values are re-validated. */
export function resetEnvForTests() { cached = null; }

/** The local key-encryption key (32 bytes). Throws in processes that are not given one. */
export function previousKeks(): Buffer[] {
  return (env().AITHERLY_LOCAL_KEK_PREVIOUS ?? "").split(",").map((k) => k.trim()).filter(Boolean).map((k) => Buffer.from(k, "base64"));
}
export function localKek(): Buffer {
  const k = env().AITHERLY_LOCAL_KEK;
  if (!k) throw new Error("AITHERLY_LOCAL_KEK is not configured for this process.");
  return Buffer.from(k, "base64");
}
