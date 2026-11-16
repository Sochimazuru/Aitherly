/**
 * Admin and analytics: server-side admin authorisation (allow-list, verified, non-demo, never
 * automatic), app_admin can only call the admin functions (no table access, no workspace
 * content), every admin read and action is audited, contribution margin per feature, and
 * first-party product events are stored without identifiers and are not readable by app roles.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { auth, requireAdmin, adminTx, admin, contributionMargin, trackEvent, resolveSession, assertAdminCan, ADMIN_ROLES } from "@aitherly/core";
import { resetEnvForTests } from "@aitherly/config";
import { withTx } from "@aitherly/db";
import { boot, owner, newUser, newTenant } from "./helpers";

const meta = { ip: "10.3.3.3", userAgent: "vitest" };
async function realUser() {
  const email = `adm-${randomBytes(4).toString("hex")}@test.example`;
  await auth.register({ email, password: "correct horse battery staple", name: "Ada Admin", acceptTerms: true }, meta);
  const mail = await owner(async (c) => (await c.query("SELECT text_body FROM core.email_outbox WHERE to_email = $1 AND template = 'verify_email' ORDER BY created_at DESC LIMIT 1", [email])).rows[0]);
  const s = await auth.verifyEmail(/token=([A-Za-z0-9_-]{20,})/.exec(mail.text_body)![1], meta);
  return { ...s, email };
}

let boss: Awaited<ReturnType<typeof realUser>>;
beforeAll(async () => {
  await boot();
  boss = await realUser();
  process.env.ADMIN_EMAILS = `someone-else@test.example, ${boss.email.toUpperCase()}`;
  resetEnvForTests();
});
afterAll(() => { delete process.env.ADMIN_EMAILS; resetEnvForTests(); });

describe("admin authorisation", () => {
  it("admits only an allow-listed, verified, non-demo account", async () => {
    await expect(requireAdmin(boss.userId)).resolves.toMatchObject({ email: boss.email });
    const other = await realUser();
    await expect(requireAdmin(other.userId)).rejects.toThrow(/Not available/);
    const demo = await newUser("Demo Person");
    const demoEmail = await owner(async (c) => (await c.query(`SELECT email FROM core."user" WHERE id = $1`, [demo])).rows[0].email);
    process.env.ADMIN_EMAILS = demoEmail; resetEnvForTests();
    await expect(requireAdmin(demo)).rejects.toThrow(/Not available/);
    process.env.ADMIN_EMAILS = ""; resetEnvForTests();
    await expect(requireAdmin(boss.userId)).rejects.toThrow(/Not available/); // empty list: nobody
    process.env.ADMIN_EMAILS = boss.email; resetEnvForTests();
  });

  it("app_admin cannot read tables directly, only the admin functions", async () => {
    for (const t of ["core.user", "core.workspace", "core.project_brief", "core.contact_message", "infra.usage_event", "infra.product_event", "core.password_credential"]) {
      await expect(withTx({ role: "app_admin" }, (tx) => tx.many(`SELECT * FROM ${t.replace("core.user", 'core."user"')} LIMIT 1`)), t).rejects.toThrow(/permission denied/);
    }
  });

  it("application roles cannot call the admin functions", async () => {
    await expect(withTx({ role: "app_core" }, (tx) => tx.one("SELECT core.admin_overview()"))).rejects.toThrow(/permission denied/);
    await expect(withTx({ role: "app_auth" }, (tx) => tx.many("SELECT * FROM core.admin_users('', 5, 0)"))).rejects.toThrow(/permission denied/);
  });

  it("every admin read is written to the audit log", async () => {
    const a = await requireAdmin(boss.userId);
    const o = await adminTx(a, "view", "overview", (tx) => admin.overview(tx));
    expect(o).toHaveProperty("users");
    const users = await adminTx(a, "view", "users", (tx) => admin.users(tx, boss.email, 10, 0));
    expect(users.map((u: any) => u.email)).toContain(boss.email);
    expect(Object.keys(users[0])).not.toContain("hash");
    const logged = await owner(async (c) => (await c.query("SELECT count(*)::int AS n FROM audit.events WHERE action = 'admin.view' AND actor_id = $1", [boss.userId])).rows[0].n);
    expect(logged).toBeGreaterThanOrEqual(2);
  });

  it("CRM: an admin sets a contact message's status, audited", async () => {
    const id = await owner(async (c) => (await c.query("INSERT INTO core.contact_message(name, email, topic, message, consent) VALUES ('Vi', 'vi@test.example', 'support', 'The page does not load', true) RETURNING id")).rows[0].id);
    const a = await requireAdmin(boss.userId);
    expect(await adminTx(a, "contact_view", id, (tx) => admin.setMessageStatus(tx, a.userId, id, "read"))).toBe(true);
    const st = await owner(async (c) => (await c.query("SELECT status FROM core.contact_message WHERE id = $1", [id])).rows[0].status);
    expect(st).toBe("read");
    const ev = await owner(async (c) => (await c.query("SELECT data FROM audit.events WHERE action = 'admin.contact_status' AND target_id = $1", [id])).rows[0]);
    expect(ev.data).toEqual({ status: "read" });
  });
});

describe("contribution margin", () => {
  it("computes margin per feature and flags anything under 70%", () => {
    const rows = contributionMargin([
      { feature: "founder", model: "claude-haiku-5-5", calls: "10", credits: "10", cost_usd_micros: "10000" },
      { feature: "design", model: "claude-opus-5-5", calls: "2", credits: "8", cost_usd_micros: "428000" },
    ]);
    expect(rows[0].margin).toBeCloseTo(1 - 0.01 / 0.375, 5);
    expect(rows[0].belowTarget).toBe(false);
    expect(rows[1].margin!).toBeLessThan(0);
    expect(rows[1].belowTarget).toBe(true);
  });
});

describe("product analytics", () => {
  it("stores events without identifiers and keeps them away from application roles", async () => {
    await withTx({ role: "app_core" }, (tx) => trackEvent(tx, { name: "page_view", path: "/pricing", referrer: "news.example.com" }));
    await withTx({ role: "app_core" }, (tx) => trackEvent(tx, { name: "not_allowed_event", path: "/x" }));
    const rows = await owner(async (c) => (await c.query("SELECT name, path, referrer, user_id FROM infra.product_event WHERE path IN ('/pricing', '/x') ORDER BY id DESC LIMIT 5")).rows);
    expect(rows.some((r) => r.name === "page_view" && r.referrer === "news.example.com" && r.user_id === null)).toBe(true);
    expect(rows.some((r) => r.name === "not_allowed_event")).toBe(false);
    await expect(withTx({ role: "app_core" }, (tx) => tx.many("SELECT * FROM infra.product_event"))).rejects.toThrow(/permission denied/);
  });

  it("sign-up, tour and analytics feed the admin funnel", async () => {
    const u = await realUser();
    await auth.setTourState(u.token, { status: "in_progress", step: 0 });
    await auth.setTourState(u.token, { status: "completed", step: 7 });
    const names = await owner(async (c) => (await c.query("SELECT name FROM infra.product_event WHERE user_id = $1 ORDER BY id", [u.userId])).rows.map((r) => r.name));
    expect(names).toEqual(["signup_completed", "tour_started", "tour_completed"]);
    const a = await requireAdmin(boss.userId);
    const an = await adminTx(a, "view", "analytics", (tx) => admin.analytics(tx, 30));
    expect(an.funnel.signed_up).toBeGreaterThanOrEqual(1);
    expect(an.events.signup_completed).toBeGreaterThanOrEqual(1);
  });
});

describe("admin console (0022)", () => {
  const range = () => ({ from: new Date(Date.now() - 30 * 864e5), to: new Date(Date.now() + 60_000) });

  it("records a signed-in non-admin who tries the admin area, and denies by default", async () => {
    const other = await realUser();
    await expect(requireAdmin(other.userId, "/admin/payments")).rejects.toThrow(/Not available/);
    const ev = await owner(async (c) => (await c.query("SELECT target_id FROM audit.events WHERE action = 'admin.access_denied' AND actor_id = $1", [other.userId])).rows);
    expect(ev.map((e) => e.target_id)).toContain("/admin/payments");
  });

  it("roles are deny-by-default: narrower roles cannot adjust credits or see finance", () => {
    const support = { userId: "x", email: "s@test.example", role: "support" as const, permissions: new Set(ADMIN_ROLES.support) };
    expect(() => assertAdminCan(support, "adjust_credits")).toThrow(/does not allow/);
    expect(() => assertAdminCan(support, "view_finance")).toThrow(/does not allow/);
    expect(() => assertAdminCan(support, "manage_users")).not.toThrow();
  });

  it("every analytics function answers as app_admin and none is callable by application roles", async () => {
    const a = await requireAdmin(boss.userId);
    const r = range();
    const d = await adminTx(a, "view", "all", async (tx) => ({
      exec: await admin.exec(tx, r), pay: await admin.paymentMetrics(tx, r), cr: await admin.credits(tx, r), ai: await admin.ai(tx, r), ag: await admin.agents(tx, r),
      mod: await admin.modules(tx, r), gr: await admin.growth(tx, r), h: await admin.health(tx), integ: await admin.integrations(tx), pc: await admin.planChanges(tx, r),
      users: await admin.userList(tx, { q: boss.email, limit: 5, offset: 0 }), subs: await admin.subscriptions(tx, null, 5), runs: await admin.runList(tx, r, { limit: 5, offset: 0 }),
      audit: await admin.auditSearch(tx, { action: "admin.", limit: 5, offset: 0 }),
    }));
    expect(d.exec.period).toHaveProperty("new_users");
    expect(d.exec.previous).toHaveProperty("new_users");
    expect(d.users[0].email).toBe(boss.email);
    expect(Object.keys(d.users[0]).join(",")).not.toMatch(/hash|token|password/);
    expect(d.h.alert_rules.length).toBeGreaterThanOrEqual(9);
    for (const call of ["core.admin_exec(now(), now())", "core.admin_health()", "core.admin_user_detail(gen_random_uuid())"]) {
      await expect(withTx({ role: "app_core" }, (tx) => tx.one(`SELECT ${call}`)), call).rejects.toThrow(/permission denied/);
    }
  });

  it("credit adjustments go through the ledger, are idempotent and never touch held credits", async () => {
    const t = await newTenant("builder");
    const a = await requireAdmin(boss.userId);
    const bal = () => owner(async (c) => (await c.query("SELECT available, held FROM billing.v_balance WHERE workspace_id = $1", [t.workspaceId])).rows[0]);
    const before = await bal();
    expect(await adminTx(a, "credit_adjustment", t.workspaceId, (tx) => admin.adjustCredits(tx, a.userId, t.workspaceId, 40, "Goodwill for outage", "admin:k-plus"))).toBe(40);
    expect(await adminTx(a, "credit_adjustment", t.workspaceId, (tx) => admin.adjustCredits(tx, a.userId, t.workspaceId, 40, "Goodwill for outage", "admin:k-plus"))).toBe(0);
    expect((await bal()).available).toBe(before.available + 40);
    await owner((c) => c.query("UPDATE billing.credit_balance SET held = held + 25 WHERE workspace_id = $1", [t.workspaceId]));
    const held = await bal();
    const removed = await adminTx(a, "credit_adjustment", t.workspaceId, (tx) => admin.adjustCredits(tx, a.userId, t.workspaceId, -1_000_00, "Correction", "admin:k-minus"));
    expect(removed).toBe(-held.available);
    const after = await bal();
    expect(after.available).toBe(0);
    expect(after.held).toBe(held.held);
    expect(await adminTx(a, "credit_adjustment", t.workspaceId, (tx) => admin.adjustCredits(tx, a.userId, t.workspaceId, -5, "Correction", "admin:k-minus"))).toBe(0);
    const ledger = await owner(async (c) => (await c.query("SELECT kind, amount, memo FROM billing.ledger_entry WHERE workspace_id = $1 AND memo LIKE 'Admin adjustment:%' ORDER BY id", [t.workspaceId])).rows);
    expect(ledger[0]).toMatchObject({ kind: "grant", amount: 40 });
    expect(ledger.slice(1).every((l) => l.kind === "adjust" && l.amount < 0)).toBe(true);
    const audits = await owner(async (c) => (await c.query("SELECT data FROM audit.events WHERE action = 'admin.credits_adjusted' AND workspace_id = $1 ORDER BY id", [t.workspaceId])).rows);
    expect(audits.map((x) => x.data.applied)).toEqual([40, removed]);
    await owner((c) => c.query("UPDATE billing.credit_balance SET held = held - 25 WHERE workspace_id = $1", [t.workspaceId]));
  });

  it("suspension signs the user out everywhere, blocks sessions, refuses self-suspension and is reversible", async () => {
    const victim = await realUser();
    const a = await requireAdmin(boss.userId);
    expect(await resolveSession(victim.token)).not.toBeNull();
    expect(await adminTx(a, "user_suspension", boss.userId, (tx) => admin.setSuspended(tx, a.userId, a.userId, true, "self"))).toBe(false);
    expect(await adminTx(a, "user_suspension", victim.userId, (tx) => admin.setSuspended(tx, a.userId, victim.userId, true, "Chargeback abuse"))).toBe(true);
    expect(await resolveSession(victim.token)).toBeNull();
    const fresh = await owner(async (c) => (await c.query("SELECT count(*)::int n FROM core.session WHERE user_id = $1 AND revoked_at IS NULL", [victim.userId])).rows[0].n);
    expect(fresh).toBe(0);
    expect(await adminTx(a, "user_suspension", victim.userId, (tx) => admin.setSuspended(tx, a.userId, victim.userId, false, "Resolved"))).toBe(true);
    const ev = await owner(async (c) => (await c.query("SELECT action, data FROM audit.events WHERE target_id = $1 AND action IN ('admin.user_suspended', 'admin.user_restored') ORDER BY id", [victim.userId])).rows);
    expect(ev.map((e) => e.action)).toEqual(["admin.user_suspended", "admin.user_restored"]);
    expect(ev[0].data.reason).toBe("Chargeback abuse");
  });

  it("alert thresholds are validated and audited", async () => {
    const a = await requireAdmin(boss.userId);
    expect(await adminTx(a, "alert_rule", "x", (tx) => admin.setAlertRule(tx, a.userId, "queue_backlog", 12, true))).toBe(true);
    expect(await adminTx(a, "alert_rule", "x", (tx) => admin.setAlertRule(tx, a.userId, "no_such_rule", 1, true))).toBe(false);
    expect(await adminTx(a, "alert_rule", "x", (tx) => admin.setAlertRule(tx, a.userId, "queue_backlog", -1, true))).toBe(false);
    const ev = await owner(async (c) => (await c.query("SELECT data FROM audit.events WHERE action = 'admin.alert_rule_changed' AND target_id = 'queue_backlog' ORDER BY id DESC LIMIT 1")).rows[0]);
    expect(ev.data).toEqual({ threshold: 12, enabled: true });
    await adminTx(a, "alert_rule", "x", (tx) => admin.setAlertRule(tx, a.userId, "queue_backlog", 5, true));
  });
});
