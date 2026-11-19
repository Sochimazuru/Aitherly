/**
 * Database access for every Aitherly process (Infrastructure `db`).
 *
 * - Processes log in as `app_login`, which owns no privileges (NOINHERIT).
 * - Every query runs inside `withTx`, which opens a transaction, sets the
 *   transaction-local tenant context (`app.workspace_id`, `app.user_id`) and switches
 *   to one module role with `SET LOCAL ROLE`. Forgetting the switch fails closed.
 * - One transaction may switch roles (`tx.as`) so that, for example, a run start
 *   reserves credits (app_billing), inserts the run (app_runtime) and records audit
 *   (app_audit) atomically (transaction T1).
 */
import { readFileSync } from "node:fs";
import pg from "pg";
import { env } from "@aitherly/config";

export type ModuleRole =
  | "app_core" | "app_billing" | "app_audit" | "app_runtime" | "app_infra" | "app_vault"
  | "app_agents" | "app_design" | "app_founder" | "app_growth" | "app_blueprint" | "app_auth" | "app_admin" | "site_reader" | "site_writer";

const ROLES = new Set<ModuleRole>([
  "app_core", "app_billing", "app_audit", "app_runtime", "app_infra", "app_vault",
  "app_agents", "app_design", "app_founder", "app_growth", "app_blueprint", "app_auth", "app_admin", "site_reader", "site_writer",
]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID.test(v);
}

// Return numeric/bigint columns as JS numbers (values are bounded in this schema).
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));

/**
 * Connection settings for a URL. With a CA configured, TLS is mandatory and verified like
 * libpq's sslmode=verify-full: the chain must lead to that CA and the certificate must match
 * the host name. SSL parameters in the URL are removed so they cannot override this (node-pg
 * lets URL parameters win over the ssl option).
 */
export function pgConfig(url: string): pg.ClientConfig {
  const e = env();
  const pem = e.DATABASE_SSL_CA?.replace(/\\n/g, "\n") ?? (e.DATABASE_SSL_CA_FILE ? readFileSync(e.DATABASE_SSL_CA_FILE, "utf8") : null);
  if (!pem) return { connectionString: url };
  const u = new URL(url);
  for (const k of ["ssl", "sslmode", "sslrootcert", "sslcert", "sslkey", "uselibpqcompat"]) u.searchParams.delete(k);
  return { connectionString: u.toString(), ssl: { ca: pem, rejectUnauthorized: true, servername: u.hostname } };
}

const g = globalThis as unknown as { __aitherlyPools?: Map<string, pg.Pool> };
g.__aitherlyPools ??= new Map();

export function pool(kind: "app" | "site" = "app"): pg.Pool {
  const e = env();
  const url = kind === "app" ? e.DATABASE_URL : e.SITE_DATABASE_URL;
  if (!url) throw new Error(`No connection string for the ${kind} pool`);
  let p = g.__aitherlyPools!.get(kind);
  if (!p) {
    p = new pg.Pool({ ...pgConfig(url), max: kind === "app" ? e.DATABASE_POOL_MAX : e.SITE_DATABASE_POOL_MAX, idleTimeoutMillis: 20_000 });
    p.on("error", (err) => console.error(`[db] idle client error (${kind}):`, err.message));
    g.__aitherlyPools!.set(kind, p);
  }
  return p;
}

export async function closePools() {
  for (const p of g.__aitherlyPools!.values()) await p.end().catch(() => {});
  g.__aitherlyPools!.clear();
}

export interface TxContext {
  workspaceId?: string | null;
  userId?: string | null;
}

export class Tx {
  private current: ModuleRole | null = null;
  constructor(readonly client: pg.PoolClient, readonly ctx: TxContext) {}

  get role() { return this.current; }

  async setRole(role: ModuleRole | null) {
    if (role === this.current) return;
    if (role === null) await this.client.query("RESET ROLE");
    else {
      if (!ROLES.has(role)) throw new Error(`Unknown module role ${role}`);
      await this.client.query(`SET LOCAL ROLE ${role}`);
    }
    this.current = role;
  }

  /** Run `fn` under another module role inside the same transaction. */
  async as<T>(role: ModuleRole, fn: () => Promise<T>): Promise<T> {
    const prev = this.current;
    await this.setRole(role);
    let out: T;
    try {
      out = await fn();
    } catch (err) {
      // If the transaction is already aborted, restoring the role fails too: keep the original error.
      await this.setRole(prev).catch(() => {});
      throw err;
    }
    await this.setRole(prev);
    return out;
  }

  /** Switch the tenant context for the rest of this transaction (worker use only). */
  async setWorkspace(workspaceId: string | null) {
    if (workspaceId !== null && !isUuid(workspaceId)) throw new Error("invalid workspace id");
    await this.client.query("SELECT set_config('app.workspace_id', $1, true)", [workspaceId ?? ""]);
    this.ctx.workspaceId = workspaceId;
  }

  async query<R extends pg.QueryResultRow = any>(text: string, params: unknown[] = []): Promise<pg.QueryResult<R>> {
    return this.client.query<R>(text, params as any[]);
  }
  async many<R extends pg.QueryResultRow = any>(text: string, params: unknown[] = []): Promise<R[]> {
    return (await this.client.query<R>(text, params as any[])).rows;
  }
  async maybe<R extends pg.QueryResultRow = any>(text: string, params: unknown[] = []): Promise<R | null> {
    return (await this.client.query<R>(text, params as any[])).rows[0] ?? null;
  }
  async one<R extends pg.QueryResultRow = any>(text: string, params: unknown[] = []): Promise<R> {
    const r = (await this.client.query<R>(text, params as any[])).rows[0];
    if (!r) throw new NotFoundInTx();
    return r;
  }
}

export class NotFoundInTx extends Error {
  constructor() { super("not_found"); }
}

export interface WithTxOptions extends TxContext {
  role: ModuleRole;
  pool?: "app" | "site";
}

/** Run `fn` in a transaction with tenant context and a module role. Commits on success. */
export async function withTx<T>(opts: WithTxOptions, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (opts.workspaceId != null && !isUuid(opts.workspaceId)) throw new Error("invalid workspace id");
  if (opts.userId != null && !isUuid(opts.userId)) throw new Error("invalid user id");
  const client = await pool(opts.pool ?? "app").connect();
  const tx = new Tx(client, { workspaceId: opts.workspaceId ?? null, userId: opts.userId ?? null });
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT set_config('app.workspace_id', $1, true), set_config('app.user_id', $2, true)",
      [opts.workspaceId ?? "", opts.userId ?? ""],
    );
    await tx.setRole(opts.role);
    const out = await fn(tx);
    await client.query("COMMIT");
    return out;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Postgres error helpers. */
export function pgCode(err: unknown): string | undefined {
  return (err as { code?: string })?.code;
}
export const PG = {
  uniqueViolation: "23505",
  foreignKeyViolation: "23503",
  checkViolation: "23514",
  insufficientPrivilege: "42501",
  rlsViolation: "42501",
} as const;
