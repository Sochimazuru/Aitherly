/**
 * Legal integration: consent records at sign-up (document versions and context), checkout
 * acceptance in the contract, contact-form routing to the business inbox with Reply-To, and
 * completion of account deletion requests (erasure, anonymisation, shared workspaces kept).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { auth, legal, LEGAL_VERSIONS, COMPANY, createWorkspace } from "@aitherly/core";
import { CheckoutBody } from "@aitherly/contracts";
import { resetEnvForTests } from "@aitherly/config";
import { withTx } from "@aitherly/db";
import { boot, owner, newUser } from "./helpers";

const uniq = (p = "u") => `${p}-${randomBytes(4).toString("hex")}@test.example`;
const meta = { ip: "10.9.8.7", userAgent: "vitest-legal" };

beforeAll(async () => { await boot(); });
afterAll(() => { for (const k of ["SUPPORT_EMAIL", "PRIVACY_EMAIL", "BILLING_EMAIL", "CONTACT_INBOX"]) delete process.env[k]; resetEnvForTests(); });

describe("consent records", () => {
  it("password sign-up records Terms and Privacy at their current versions, with hashed IP", async () => {
    const email = uniq();
    await auth.register({ email, password: "correct horse battery staple", name: "Ada", acceptTerms: true }, meta);
    const rows = await owner(async (c) => (await c.query(
      `SELECT r.document, r.version, r.context, r.ip_hash, r.user_agent FROM core.consent_record r JOIN core."user" u ON u.id = r.user_id WHERE u.email = $1 ORDER BY r.document`, [email])).rows);
    expect(rows.map((r) => [r.document, r.version, r.context])).toEqual([["privacy", LEGAL_VERSIONS.privacy, "signup"], ["terms", LEGAL_VERSIONS.terms, "signup"]]);
    expect(rows[0].ip_hash).toMatch(/^[0-9a-f]{32}$/);
    expect(rows[0].ip_hash).not.toContain("10.9.8.7");
    expect(rows[0].user_agent).toBe("vitest-legal");
  });

  it("refuses a sign-up without acceptance and records nothing", async () => {
    const email = uniq();
    await expect(auth.register({ email, password: "correct horse battery staple", name: "Ada", acceptTerms: false }, meta)).rejects.toThrow(/accept the Terms/);
    const n = await owner(async (c) => (await c.query(`SELECT count(*)::int AS n FROM core."user" WHERE email = $1`, [email])).rows[0].n);
    expect(n).toBe(0);
  });

  it("consent records are not readable by application roles", async () => {
    await expect(withTx({ role: "app_core" }, (tx) => tx.many("SELECT * FROM core.consent_record"))).rejects.toThrow(/permission denied/);
  });

  it("checkout requires explicit acceptance of the Terms", () => {
    expect(CheckoutBody.safeParse({ plan: "builder" }).success).toBe(false);
    expect(CheckoutBody.safeParse({ plan: "builder", acceptTerms: false }).success).toBe(false);
    expect(CheckoutBody.safeParse({ plan: "builder", acceptTerms: true }).success).toBe(true);
    expect(CheckoutBody.safeParse({ topup: "credits_250", acceptTerms: true }).success).toBe(true);
  });

  it("records checkout acceptance of Terms and billing terms", async () => {
    const userId = await newUser();
    const ws = await createWorkspace(userId, "Billing WS", "team", "starter");
    await withTx({ role: "app_billing", workspaceId: ws.id, userId }, (tx) => legal.recordConsent(tx, { userId, workspaceId: ws.id, documents: ["terms", "billing"], context: "checkout", ip: "1.2.3.4", userAgent: "x" }));
    const rows = await owner(async (c) => (await c.query("SELECT document, context, workspace_id FROM core.consent_record WHERE user_id = $1 ORDER BY document", [userId])).rows);
    expect(rows).toEqual([{ document: "billing", context: "checkout", workspace_id: ws.id }, { document: "terms", context: "checkout", workspace_id: ws.id }]);
  });
});

describe("company identity", () => {
  it("uses the CAC record of the operating company", () => {
    expect(COMPANY).toMatchObject({ name: "CLASSY-TEK LTD", registration: "RC 1002758", country: "Nigeria", identity: "CLASSY-TEK LTD (RC 1002758), Nigeria" });
    expect(Object.keys(COMPANY).sort()).toEqual(["brand", "country", "identity", "name", "registration", "website"]); // no address field
    expect(JSON.stringify(COMPANY)).not.toMatch(/street|address/i);
  });
});

describe("contact routing", () => {
  const send = (topic: string, email = uniq("visitor")) => withTx({ role: "app_core" }, async (tx) => {
    await tx.one("SELECT core.submit_contact($1,$2,$3,$4,$5,$6) AS r", ["Vee", email, "", topic, "A message long enough", true]);
    return { routed: await legal.routeContactMessage(tx, { name: "Vee", email, topic, message: "A message long enough" }), email };
  });
  const lastTo = (to: string) => owner(async (c) => (await c.query("SELECT template, reply_to, subject FROM core.email_outbox WHERE to_email = $1 ORDER BY created_at DESC LIMIT 1", [to])).rows[0]);

  it("stores the message and routes nothing when no inbox is configured", async () => {
    for (const k of ["SUPPORT_EMAIL", "PRIVACY_EMAIL", "BILLING_EMAIL", "CONTACT_INBOX"]) delete process.env[k];
    resetEnvForTests();
    expect((await send("support")).routed).toBe(false);
  });

  it("routes privacy, billing and other topics to their inboxes with Reply-To set to the visitor", async () => {
    Object.assign(process.env, { SUPPORT_EMAIL: "support@test.example", PRIVACY_EMAIL: "privacy@test.example", BILLING_EMAIL: "billing@test.example" });
    resetEnvForTests();
    const p = await send("privacy");
    expect(p.routed).toBe(true);
    expect(await lastTo("privacy@test.example")).toMatchObject({ template: "contact_notice", reply_to: p.email });
    const b = await send("billing");
    expect((await lastTo("billing@test.example")).reply_to).toBe(b.email);
    const g = await send("general");
    expect((await lastTo("support@test.example")).reply_to).toBe(g.email);
  });

  it("accepts the new privacy and billing topics in the database", async () => {
    const r = await withTx({ role: "app_core" }, (tx) => tx.one<{ r: string }>("SELECT core.submit_contact('A', $1, '', 'privacy', 'Please export my data', true) AS r", [uniq()]));
    expect(r.r).toBe("ok");
  });
});

describe("account deletion", () => {
  it("completes requests older than the grace period: erases sign-in data and sole workspaces, keeps shared ones", async () => {
    const userId = await newUser("Gone Soon");
    const other = await newUser("Stays");
    const email = await owner(async (c) => (await c.query(`SELECT email FROM core."user" WHERE id = $1`, [userId])).rows[0].email);
    const solo = await createWorkspace(userId, "Solo", "team", "starter");
    const shared = await createWorkspace(other, "Shared", "team", "starter");
    await owner(async (c) => {
      await c.query("INSERT INTO core.membership(workspace_id, user_id, role) VALUES ($1, $2, 'member')", [shared.id, userId]);
      await c.query("INSERT INTO core.contact_message(name, email, topic, message, consent) VALUES ('G', $1, 'privacy', 'delete everything please', true)", [email]);
      await c.query(`UPDATE core."user" SET deletion_requested_at = now() - interval '31 days' WHERE id = $1`, [userId]);
    });
    const n = await withTx({ role: "app_auth" }, (tx) => legal.purgeDeletedAccounts(tx));
    expect(n).toBeGreaterThanOrEqual(1);
    const after = await owner(async (c) => ({
      user: (await c.query(`SELECT email, display_name, purged_at FROM core."user" WHERE id = $1`, [userId])).rows[0],
      solo: (await c.query("SELECT count(*)::int AS n FROM core.workspace WHERE id = $1", [solo.id])).rows[0].n,
      shared: (await c.query("SELECT count(*)::int AS n FROM core.workspace WHERE id = $1", [shared.id])).rows[0].n,
      memberships: (await c.query("SELECT count(*)::int AS n FROM core.membership WHERE user_id = $1", [userId])).rows[0].n,
      contact: (await c.query("SELECT count(*)::int AS n FROM core.contact_message WHERE email = $1", [email])).rows[0].n,
      audit: (await c.query("SELECT count(*)::int AS n FROM audit.events WHERE action = 'account.purged' AND target_id = $1", [userId])).rows[0].n,
    }));
    expect(after.user.email).toBe(`deleted+${userId}@deleted.invalid`);
    expect(after.user.display_name).toBe("Deleted user");
    expect(after.user.purged_at).not.toBeNull();
    expect(after).toMatchObject({ solo: 0, shared: 1, memberships: 0, contact: 0, audit: 1 });
  });

  it("does not touch requests still inside the grace period", async () => {
    const userId = await newUser("Changed Mind");
    await owner((c) => c.query(`UPDATE core."user" SET deletion_requested_at = now() - interval '2 days' WHERE id = $1`, [userId]));
    await withTx({ role: "app_auth" }, (tx) => legal.purgeDeletedAccounts(tx));
    const u = await owner(async (c) => (await c.query(`SELECT purged_at, display_name FROM core."user" WHERE id = $1`, [userId])).rows[0]);
    expect(u).toEqual({ purged_at: null, display_name: "Changed Mind" });
  });
});
