import pg from "pg";
import { randomUUID } from "node:crypto";
import { withTx, type ModuleRole } from "@aitherly/db";
import { createWorkspace, createProject, type Principal } from "@aitherly/core";
import { claimJobs, executeRunJob, sweep } from "@aitherly/infra";
import { ensurePlatform } from "@aitherly/platform";

export async function boot() { await ensurePlatform(); }

/** Superuser client for assertions and test-only manipulation (never used by the app). */
export async function owner<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  // TEST_ASSERT_URL: a superuser for test-only manipulation when migrations run as a
  // non-superuser (managed-Postgres rehearsal). Defaults to the migration owner.
  const c = new pg.Client(process.env.TEST_ASSERT_URL || process.env.DATABASE_OWNER_URL);
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
}

export async function newUser(name = "Test User") {
  const email = `${randomUUID().slice(0, 8)}@test.example`;
  return withTx({ role: "app_core" }, async (tx) => (await tx.one("SELECT core.upsert_identity('demo', $1, $2, $3, true) AS id", [`demo:${email}`, email, name])).id as string);
}

export interface Tenant { userId: string; workspaceId: string; slug: string; p: Principal; projectId: string }
export async function newTenant(plan = "studio"): Promise<Tenant> {
  const userId = await newUser();
  const ws = await createWorkspace(userId, `WS ${randomUUID().slice(0, 4)}`, "team", plan);
  const p: Principal = { userId, workspaceId: ws.id, role: "owner" };
  const project = await withTx({ role: "app_core", workspaceId: ws.id, userId }, (tx) => createProject(tx, p, { name: "Test venture", tagline: "Testing" }));
  return { userId, workspaceId: ws.id, slug: ws.slug, p, projectId: project.id };
}

export function as<T>(t: Tenant | { workspaceId: string; userId: string }, role: ModuleRole, fn: Parameters<typeof withTx<T>>[1]) {
  return withTx({ role, workspaceId: t.workspaceId, userId: t.userId }, fn);
}

/** Runs queued jobs in-process until the queue is empty (the worker loop, synchronously). */
export async function drain(max = 300) {
  let idle = 0;
  for (let i = 0; i < max && idle < 3; i++) {
    const jobs = await claimJobs("test", 8);
    if (!jobs.length) { idle++; await sweep(); await new Promise((r) => setTimeout(r, 40)); continue; }
    idle = 0;
    await Promise.all(jobs.map((j) => executeRunJob(j)));
  }
}

export async function runRow(runId: string) {
  return owner(async (c) => (await c.query("SELECT * FROM runtime.run WHERE id = $1", [runId])).rows[0]);
}
