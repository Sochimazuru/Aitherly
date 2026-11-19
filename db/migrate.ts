// Ordered SQL migrations (db/migrations/NNNN_*.sql), each applied once in its own
// transaction and recorded in public.schema_migrations. `--reset` drops every Aitherly
// schema first (development only). Runs with DATABASE_OWNER_URL (local superuser).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { env, repoRoot } from "@aitherly/config";
import { pgConfig } from "@aitherly/db";

const SCHEMAS = ["blueprint", "growth", "founder", "design", "agents", "infra", "jobs", "runtime", "audit", "billing", "core"];

export async function migrate(opts: { reset?: boolean; quiet?: boolean } = {}) {
  const e = env();
  if (!e.DATABASE_OWNER_URL) throw new Error("DATABASE_OWNER_URL is required for migrations");
  const log = (m: string) => { if (!opts.quiet) console.log(m); };
  const client = new pg.Client(pgConfig(e.DATABASE_OWNER_URL));
  await client.connect();
  try {
    if (opts.reset) {
      if (e.NODE_ENV === "production") throw new Error("Refusing to reset in production");
      for (const s of SCHEMAS) await client.query(`DROP SCHEMA IF EXISTS ${s} CASCADE`);
      await client.query("DROP TABLE IF EXISTS public.schema_migrations");
      log("[migrate] dropped Aitherly schemas");
    }
    await client.query(`CREATE TABLE IF NOT EXISTS public.schema_migrations (
      name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
    // Managed Postgres (Supabase) grants anon/authenticated/service_role ALL on new tables in
    // public by default, which would expose this table through the Data API. Revoke it.
    await client.query(`DO $$ DECLARE r text; BEGIN
      FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
          EXECUTE format('REVOKE ALL ON public.schema_migrations FROM %I', r);
        END IF;
      END LOOP;
      REVOKE ALL ON public.schema_migrations FROM PUBLIC;
    END $$`);
    const dir = join(repoRoot(), "db", "migrations");
    const files = readdirSync(dir).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
    const done = new Set((await client.query("SELECT name FROM public.schema_migrations")).rows.map((r) => r.name));
    let applied = 0;
    for (const f of files) {
      if (done.has(f)) continue;
      const sql = readFileSync(join(dir, f), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO public.schema_migrations(name) VALUES ($1)", [f]);
        await client.query("COMMIT");
        applied++;
        log(`[migrate] applied ${f}`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw new Error(`Migration ${f} failed: ${(err as Error).message}`);
      }
    }
    // Login role passwords come from .env, never from migration files.
    const pw = (name: string) => {
      const url = name === "app_login" ? e.DATABASE_URL : e.SITE_DATABASE_URL;
      return url ? decodeURIComponent(new URL(url).password) : null;
    };
    // Remote environments set login passwords separately (owner approval, secret manager).
    if (process.env.AITHERLY_MIGRATE_SKIP_ROLE_PASSWORDS === "true") { log("[migrate] login role passwords not changed (AITHERLY_MIGRATE_SKIP_ROLE_PASSWORDS)"); }
    else for (const role of ["app_login", "site_login"]) {
      const p = pw(role);
      if (p) await client.query(`ALTER ROLE ${role} PASSWORD ${client.escapeLiteral(p)}`);
    }
    log(applied ? `[migrate] ${applied} migration(s) applied` : "[migrate] up to date");
  } finally {
    await client.end();
  }
}

if (process.argv[1] && /migrate\.ts$/.test(process.argv[1])) {
  migrate({ reset: process.argv.includes("--reset") }).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
