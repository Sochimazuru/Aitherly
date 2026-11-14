/**
 * Admin and analytics: server-side admin authorisation (allow-list, verified, non-demo, never
 * automatic), app_admin can only call the admin functions (no table access, no workspace
 * content), every admin read and action is audited, contribution margin per feature, and
 * first-party product events are stored without identifiers and are not readable by app roles.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { auth, requireAdmin, adminTx, admin, contributionMargin, trackEvent } from "@aitherly/core";
import { resetEnvForTests } from "@aitherly/config";
import { withTx } from "@aitherly/db";
import { boot, owner, newUser } from "./helpers";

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
