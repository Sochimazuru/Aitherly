/**
 * Tenant isolation under real Postgres RLS (tenancy and RLS review §5):
 * 1 catalogue check, 2 cross-workspace reads, 3 updates, 4 deletes,
 * 5 parent forgery, 6 missing context, plus immutable ownership.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { withTx, pgCode, type ModuleRole } from "@aitherly/db";
import { saveBrief, notify, markNotificationsRead, setNotificationPreference } from "@aitherly/core";
import { startRun } from "@aitherly/infra";
import { founder } from "@aitherly/module-founder";
import { design } from "@aitherly/module-design";
import { growth } from "@aitherly/module-growth";
import { boot, drain, newTenant, owner, as, type Tenant } from "./helpers";

const SYSTEM_TABLES = new Set([
  "core.user", "core.session", "core.workspace", "core.tenant_table", "core.contact_message", "billing.plan", "billing.topup", "billing.price_catalog",
  "billing.provider_event", "core.identity", "core.password_credential", "core.auth_token", "core.auth_attempt", "core.email_outbox", "billing.plan_price", "billing.topup_price", "billing.provider_plan", "billing.payment_environment", "billing.payment_mode_transition", "runtime.agent_version", "jobs.job", "infra.outbox", "audit.events",
  // Global by design: consent evidence per user (RLS on, no policies; definer writes only) and provider price reference data.
  "core.consent_record", "infra.model_price",
  // Platform AI spend ceiling (no tenant data; RLS on, definer functions only) and the shared exchange-rate cache.
  "infra.ai_budget_month", "infra.ai_budget_reservation", "infra.ai_budget_alert", "billing.fx_rate",
  // First-party analytics: no tenant data, no identifiers beyond an optional user id; definer writes, admin-only reads.
  "infra.product_event",
  // Admin console alert thresholds (global, no tenant data; RLS on, definer functions only).
  "core.admin_alert_rule",
]);
const WRITER: Record<string, ModuleRole> = {
  core: "app_core", billing: "app_billing", runtime: "app_runtime", infra: "app_infra", agents: "app_agents",
  design: "app_design", founder: "app_founder", growth: "app_growth", blueprint: "app_blueprint",
};

let A: Tenant, B: Tenant;
let tables: { table_name: string }[] = [];

async function populate(t: Tenant) {
  await as(t, "app_core", (tx) => saveBrief(tx, t.p, t.projectId, { problem: "Slow invoicing", customer: "Freelance designers", solution: "One-click invoices", market: "UK", business_model: "Subscription", differentiation: "Fast" }));
  await as(t, "app_core", (tx) => notify(tx, { kind: "test", title: "Hello" }));
  await as(t, "app_core", (tx) => markNotificationsRead(tx, t.p.userId));
  await as(t, "app_core", (tx) => setNotificationPreference(tx, t.p.userId, { category: "growth", in_app: true, email: true }));
  await as(t, "app_founder", (tx) => founder.createAssumption(tx, t.p, t.projectId, { category: "demand", statement: "People want this", provenance: "assumption", evidence: "", confidence: 50 }));
  await as(t, "app_founder", (tx) => founder.saveNumbers(tx, t.p, t.projectId, { unit: "invoice", price: 12, variable: [{ label: "Fees", cost: 1 }], fixed_monthly: [{ label: "Tools", cost: 200 }], startup: [{ label: "Setup", cost: 500 }], days_per_month: 30, plan_per_day: 20 } as any));
  const space = await as(t, "app_design", (tx) => design.createSpace(tx, t.p, { projectId: t.projectId, name: "Site", platform: "web", brief: "" }));
  const scr = await as(t, "app_design", (tx) => design.createScreenWithVersion(tx, { spaceId: space.id, name: "Home", html: '<section><h1>Hi</h1><p>Text</p></section>', source: "seed", userId: t.userId }));
  const v = await as(t, "app_design", (tx) => design.getScreen(tx, scr.screenId));
  const aid = /data-aid="([a-z0-9]+)"/.exec(v.screen.html)![1];
  await as(t, "app_design", (tx) => design.applyScreenOps(tx, t.p, scr.screenId, v.screen.current_version_id, [{ op: "text", aid, value: "Changed" }]));
  await as(t, "app_design", (tx) => design.createExport(tx, t.p, space.id, { format: "html", screenIds: [scr.screenId] }));
  const page = await as(t, "app_growth", (tx) => growth.createPage(tx, t.p, t.projectId, "Waitlist"));
  // Runs with children, events, steps, tool calls, approvals, artifacts and usage events.
  await as(t, "app_runtime", (tx) => startRun(tx, { agentKey: "founder.buyer_panel", input: { size: 10, price: 12 }, projectId: t.projectId, startedBy: t.userId, via: "module", idempotencyKey: `panel-${t.workspaceId}` }));
  await as(t, "app_runtime", (tx) => startRun(tx, { agentKey: "growth.page_publisher", input: { pageId: page.id }, projectId: t.projectId, startedBy: t.userId, via: "module", idempotencyKey: `pub-${t.workspaceId}` }));
  await as(t, "app_runtime", (tx) => startRun(tx, { agentKey: "agents.team_router", input: { text: "Plan next week" }, projectId: t.projectId, startedBy: t.userId, via: "api", idempotencyKey: `router-${t.workspaceId}` }));
  // Payments and refunds (written as app_billing, as the payments service does).
  await as(t, "app_billing", async (tx) => {
    const p = await tx.one<{ id: string }>(`INSERT INTO billing.payment(workspace_id, provider, mode, reference, kind, topup_key, amount_minor, currency, status)
      VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, 'paystack', 'test', $1, 'topup', 'credits_250', 1500000, 'NGN', 'success') RETURNING id`, [`ait-t-fixture-${t.workspaceId}`]);
    await tx.query(`INSERT INTO billing.refund(workspace_id, payment_id, amount_minor, status) VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, 100, 'pending')`, [p.id]);
  });
  // Aitherly Blueprint: one row in every tenant table (written as app_blueprint, as the module and the worker do).
  await as(t, "app_blueprint", async (tx) => {
    const ws = "nullif(current_setting('app.workspace_id', true), '')::uuid";
    const v = await tx.one<{ id: string }>(`INSERT INTO blueprint.video(workspace_id, user_id, title) VALUES (${ws}, $1, 'Fixture') RETURNING id`, [t.userId]);
    const j = await tx.one<{ id: string }>(`INSERT INTO blueprint.job(workspace_id, video_id, user_id, mode, status) VALUES (${ws}, $1, $2, 'blueprint', 'delivered') RETURNING id`, [v.id, t.userId]);
    await tx.query(`INSERT INTO blueprint.analysis(workspace_id, video_id, job_id, kind, video_md) VALUES (${ws}, $1, $2, 'tools_only', '# x')`, [v.id, j.id]);
    const b = await tx.one<{ id: string }>(`INSERT INTO blueprint.blueprint(workspace_id, video_id, job_id, kind, payload, version) VALUES (${ws}, $1, $2, 'blueprint', '{}', 'v1') RETURNING id`, [v.id, j.id]);
    await tx.query(`INSERT INTO blueprint.llm_call(workspace_id, job_id, stage, model, provider, status, cost_usd) VALUES (${ws}, $1, 'synthesis', 'anthropic/claude-sonnet-5.5', 'Anthropic', 'ok', 0.1)`, [j.id]);
    await tx.query(`INSERT INTO blueprint.credit_ledger(workspace_id, user_id, delta, reason, ref) VALUES (${ws}, $1, 1, 'purchase', 'fixture')`, [t.userId]);
    const c = await tx.one<{ id: string }>(`INSERT INTO blueprint.collection(workspace_id, name, created_by) VALUES (${ws}, 'Module 1', $1) RETURNING id`, [t.userId]);
    await tx.query(`INSERT INTO blueprint.collection_item(workspace_id, collection_id, blueprint_id) VALUES (${ws}, $1, $2)`, [c.id, b.id]);
  });
  await owner((c) => c.query("INSERT INTO blueprint.academy(workspace_id, seat_limit) VALUES ($1, 20) ON CONFLICT DO NOTHING", [t.workspaceId]));
  await drain();
}

beforeAll(async () => {
  await boot();
  A = await newTenant();
  B = await newTenant();
  await populate(A);
  await populate(B);
  tables = await owner(async (c) => (await c.query("SELECT table_name FROM core.tenant_table ORDER BY 1")).rows);
}, 180_000);

describe("catalogue check (CI gate)", () => {
  it("every table in a tenant schema is either registered as tenant-owned or an explicit system table", async () => {
    const all = await owner(async (c) => (await c.query(
      `SELECT n.nspname || '.' || c.relname AS t FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind IN ('r','p') AND n.nspname IN ('core','billing','audit','runtime','jobs','infra','agents','design','founder','growth')`)).rows.map((r) => r.t));
    const registered = new Set(tables.map((t) => t.table_name));
    const unclassified = all.filter((t: string) => !registered.has(t) && !SYSTEM_TABLES.has(t));
    expect(unclassified).toEqual([]);
    expect(registered.size).toBeGreaterThanOrEqual(40);
  });

  it("every tenant table has workspace_id NOT NULL, forced RLS, the fail-closed policy and the immutability trigger", async () => {
    const rows = await owner(async (c) => (await c.query(
      `SELECT t.table_name,
              (SELECT a.attnotnull FROM pg_attribute a WHERE a.attrelid = t.table_name::regclass AND a.attname = 'workspace_id') AS not_null,
              c.relrowsecurity AS rls, c.relforcerowsecurity AS forced,
              EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname || '.' || p.tablename = t.table_name AND p.policyname = 'tenant_rw'
                      AND p.qual LIKE '%current_setting(''app.workspace_id''::text, true)%') AS policy,
              EXISTS (SELECT 1 FROM pg_trigger g WHERE g.tgrelid = t.table_name::regclass AND g.tgname = 'workspace_immutable') AS trig
       FROM core.tenant_table t JOIN pg_class c ON c.oid = t.table_name::regclass`)).rows);
    const bad = rows.filter((r) => !(r.not_null && r.rls && r.forced && r.policy && r.trig)).map((r) => r.table_name);
    expect(bad).toEqual([]);
  });

  it("every foreign key between tenant tables includes workspace_id (composite, same-tenant)", async () => {
    const bad = await owner(async (c) => (await c.query(
      `SELECT con.conname, con.conrelid::regclass::text AS child, con.confrelid::regclass::text AS parent
       FROM pg_constraint con
       WHERE con.contype = 'f'
         AND con.conrelid::regclass::text IN (SELECT table_name FROM core.tenant_table)
         AND (con.confrelid::regclass::text IN (SELECT table_name FROM core.tenant_table))
         AND NOT EXISTS (SELECT 1 FROM unnest(con.conkey) k JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k WHERE a.attname = 'workspace_id')`)).rows);
    expect(bad).toEqual([]);
  });

  it("the application login role holds no table privileges of its own", async () => {
    const n = await owner(async (c) => (await c.query(
      `SELECT count(*)::int AS n FROM information_schema.role_table_grants WHERE grantee IN ('app_login','site_login')`)).rows[0].n);
    expect(n).toBe(0);
  });
});

describe("cross-workspace access is impossible for every tenant table", () => {
  it("both workspaces actually have rows in most tenant tables (fixtures are meaningful)", async () => {
    const empty: string[] = [];
    for (const { table_name } of tables) {
      const n = await owner(async (c) => (await c.query(`SELECT count(DISTINCT workspace_id)::int AS n FROM ${table_name} WHERE workspace_id IN ($1, $2)`, [A.workspaceId, B.workspaceId])).rows[0].n);
      if (n < 2) empty.push(table_name);
    }
    // Tables legitimately empty in this fixture (no submissions, secrets, tasks, handoffs or suppressions yet).
    expect(empty.filter((t) => !["infra.form_submission", "infra.secret", "core.ai_provider_setting", "core.invitation", "growth.waitlist_entry", "growth.suppression", "growth.outreach_draft", "agents.handoff_suggestion", "billing.quota_usage", "billing.quota_reservation", "founder.board_review", "founder.competitor", "founder.plan", "infra.artifact", "infra.artifact_version", "runtime.message", "runtime.thread"].includes(t))).toEqual([]);
  });

  for (const op of ["read", "update", "delete"] as const) {
    it(`${op}: workspace A sees and changes 0 rows of workspace B, under every module role`, async () => {
      const leaks: string[] = [];
      for (const { table_name } of tables) {
        const role = WRITER[table_name.split(".")[0]];
        await withTx({ role, workspaceId: A.workspaceId, userId: A.userId }, async (tx) => {
          await tx.query("SAVEPOINT s");
          try {
            if (op === "read") {
              const r = await tx.query(`SELECT count(*)::int AS n FROM ${table_name} WHERE workspace_id = $1`, [B.workspaceId]);
              if (r.rows[0].n !== 0) leaks.push(table_name);
            } else if (op === "update") {
              const r = await tx.query(`UPDATE ${table_name} SET workspace_id = workspace_id WHERE workspace_id = $1`, [B.workspaceId]);
              if (r.rowCount) leaks.push(table_name);
            } else {
              const r = await tx.query(`DELETE FROM ${table_name} WHERE workspace_id = $1`, [B.workspaceId]);
              if (r.rowCount) leaks.push(table_name);
            }
          } catch (e) {
            // No privilege for this operation is also a denial (e.g. insert-only or read-only tables).
            if (pgCode(e) !== "42501") leaks.push(`${table_name}: ${(e as Error).message}`);
          }
          await tx.query("ROLLBACK TO SAVEPOINT s");
        });
      }
      expect(leaks).toEqual([]);
      // B's data is untouched.
      const n = await owner(async (c) => (await c.query("SELECT count(*)::int AS n FROM founder.assumption WHERE workspace_id = $1", [B.workspaceId])).rows[0].n);
      expect(n).toBe(1);
    });
  }
});

describe("parent forgery", () => {
  it("a child row in workspace A cannot point at a parent in workspace B (composite FK)", async () => {
    const err = await as(A, "app_founder", (tx) => tx.query(
      `INSERT INTO founder.assumption(workspace_id, project_id, category, statement) VALUES ($1, $2, 'demand', 'forged')`, [A.workspaceId, B.projectId])).catch((e) => e);
    expect(pgCode(err)).toBe("23503");
  });
  it("a row cannot be written into workspace B while acting in A (RLS WITH CHECK)", async () => {
    const err = await as(A, "app_founder", (tx) => tx.query(
      `INSERT INTO founder.assumption(workspace_id, project_id, category, statement) VALUES ($1, $2, 'demand', 'forged')`, [B.workspaceId, B.projectId])).catch((e) => e);
    expect(pgCode(err)).toBe("42501");
  });
  it("forging a design screen into another tenant's space fails", async () => {
    const spaceB = await owner(async (c) => (await c.query("SELECT id FROM design.design_space WHERE workspace_id = $1", [B.workspaceId])).rows[0].id);
    const err = await as(A, "app_design", (tx) => tx.query(`INSERT INTO design.screen(workspace_id, space_id, name) VALUES ($1, $2, 'x')`, [A.workspaceId, spaceB])).catch((e) => e);
    expect(pgCode(err)).toBe("23503");
  });
});

describe("missing workspace context", () => {
  it("returns no tenant rows and refuses inserts", async () => {
    const n = await withTx({ role: "app_core" }, async (tx) => (await tx.one("SELECT count(*)::int AS n FROM core.project")).n);
    expect(n).toBe(0);
    const err = await withTx({ role: "app_core" }, (tx) => tx.query(`INSERT INTO core.project(workspace_id, name) VALUES ($1, 'x')`, [A.workspaceId])).catch((e) => e);
    expect(pgCode(err)).toBe("42501");
  });
  it("a query without a module role fails closed (app_login holds nothing)", async () => {
    const { pool } = await import("@aitherly/db");
    const err = await pool().query("SELECT count(*) FROM core.project").catch((e) => e);
    expect(pgCode(err)).toBe("42501");
  });
});

describe("immutable ownership", () => {
  it("workspace_id cannot be changed, even by the owner role", async () => {
    const err = await owner((c) => c.query("UPDATE core.project SET workspace_id = $1 WHERE id = $2", [B.workspaceId, A.projectId])).catch((e) => e);
    expect(String(err.message)).toMatch(/immutable/);
  });
});
