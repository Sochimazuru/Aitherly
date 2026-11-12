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

let loaded = false;
function loadFiles() {
  if (loaded) return;
  loaded = true;
  const file = join(repoRoot(), ".env");
  if (existsSync(file)) expand(loadDotenv({ path: file, quiet: true }));
}

const bool = z.enum(["true", "false"]).transform((v) => v === "true");

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().url(),
    DATABASE_OWNER_URL: z.string().url().optional(),
    SITE_DATABASE_URL: z.string().url().optional(),
    AITHERLY_LOCAL_KEK: z
      .string()
      .refine((v) => Buffer.from(v, "base64").length === 32, "AITHERLY_LOCAL_KEK must be 32 bytes, base64"),
    AITHERLY_DEMO_AUTH: bool.default("false"),
    /** Opt-in: allow demo sign-in in an optimised local build. Only honoured for a localhost WEB_URL. */
    AITHERLY_LOCAL_BUILD: bool.default("false"),
    AITHERLY_PROVIDER_MODE: z.literal("mock", {
      errorMap: () => ({ message: "Only AITHERLY_PROVIDER_MODE=mock exists in this build. No real provider is connected." }),
    }),
    MOCK_STREAM_DELAY_MS: z.coerce.number().int().min(0).max(500).default(14),
    WEB_URL: z.string().url().default("http://localhost:3000"),
    SITE_HOST_URL: z.string().url().default("http://localhost:4100"),
    SITE_HOST_PORT: z.coerce.number().int().default(4100),
    WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(32).default(6),
  })
  .superRefine((v, ctx) => {
    if (v.NODE_ENV === "production" && v.AITHERLY_DEMO_AUTH && !(v.AITHERLY_LOCAL_BUILD && isLocalUrl(v.WEB_URL))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["AITHERLY_DEMO_AUTH"],
        message: "Demo authentication cannot be enabled when NODE_ENV=production (except a local build: AITHERLY_LOCAL_BUILD=true with a localhost WEB_URL).",
      });
    }
  });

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
