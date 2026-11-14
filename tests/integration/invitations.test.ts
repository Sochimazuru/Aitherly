/**
 * Workspace invitations: creation queues an invitation email with a single-use link; only a
 * signed-in user with the invited, verified email can accept; acceptance is idempotent-safe,
 * expiry and revocation are honoured, and the token is never stored in clear.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { auth, createInvitation, sendAccountEmail, authLink } from "@aitherly/core";
import { withTx } from "@aitherly/db";
import { boot, owner, newTenant, type Tenant } from "./helpers";

const PW = "correct horse battery staple";
const meta = { ip: "10.1.1.1", userAgent: "vitest" };
const uniq = () => `inv-${randomBytes(4).toString("hex")}@test.example`;
let T: Tenant;

async function signedUp(email: string) {
  await auth.register({ email, password: PW, name: "Invitee", acceptTerms: true }, meta);
  const mail = await owner(async (c) => (await c.query("SELECT text_body FROM core.email_outbox WHERE to_email = $1 AND template = 'verify_email' ORDER BY created_at DESC LIMIT 1", [email])).rows[0]);
  return auth.verifyEmail(/token=([A-Za-z0-9_-]{20,})/.exec(mail.text_body)![1], meta);
}
async function invite(email: string, role: "member" | "viewer" | "admin" = "member") {
  return withTx({ role: "app_core", workspaceId: T.workspaceId, userId: T.userId }, async (tx) => {
    const inv = await createInvitation(tx, T.p, email, role);
    await sendAccountEmail(tx, email, { kind: "workspace_invitation", inviter: "Owner", workspace: "Test WS", role: "a member", link: authLink("/invite", { token: inv.token }) });
    return inv;
  });
}

beforeAll(async () => { await boot(); T = await newTenant("studio"); });

describe("workspace invitations", () => {
  it("emails a link whose token is stored only as a hash", async () => {
    const email = uniq();
    const inv = await invite(email);
    const mail = await owner(async (c) => (await c.query("SELECT text_body, subject FROM core.email_outbox WHERE to_email = $1 AND template = 'workspace_invitation'", [email])).rows[0]);
    expect(mail.text_body).toContain(`/invite?token=${inv.token}`);
    const stored = await owner(async (c) => (await c.query("SELECT token_hash FROM core.invitation WHERE id = $1", [inv.id])).rows[0].token_hash);
    expect(stored).not.toBe(inv.token);
    expect(stored).toMatch(/^[0-9a-f]{64}$/);
    expect(await auth.previewInvitation(inv.token)).toMatchObject({ email, role: "member", status: "pending", expired: false });
  });

  it("lets the invited, verified user join with the invited role, once", async () => {
    const email = uniq();
    const inv = await invite(email, "viewer");
    const s = await signedUp(email);
    expect(await auth.acceptInvitation(s.token, inv.token)).toBe(T.slug);
    const m = await owner(async (c) => (await c.query("SELECT role FROM core.membership WHERE workspace_id = $1 AND user_id = $2", [T.workspaceId, s.userId])).rows[0]);
    expect(m.role).toBe("viewer");
    await expect(auth.acceptInvitation(s.token, inv.token)).rejects.toThrow(/no longer valid/);
  });

  it("refuses a different account, an expired or a revoked invitation, and an unknown token", async () => {
    const inv = await invite(uniq());
    const other = await signedUp(uniq());
    await expect(auth.acceptInvitation(other.token, inv.token)).rejects.toThrow(/different email address/);
    const n = await owner(async (c) => (await c.query("SELECT count(*)::int AS n FROM core.membership WHERE workspace_id = $1 AND user_id = $2", [T.workspaceId, other.userId])).rows[0].n);
    expect(n).toBe(0);

    const email = uniq();
    const expired = await invite(email);
    await owner((c) => c.query("UPDATE core.invitation SET expires_at = now() - interval '1 minute' WHERE id = $1", [expired.id]));
    const s = await signedUp(email);
    await expect(auth.acceptInvitation(s.token, expired.token)).rejects.toThrow(/expired/);

    const email2 = uniq();
    const revoked = await invite(email2);
    await owner((c) => c.query("UPDATE core.invitation SET status = 'revoked' WHERE id = $1", [revoked.id]));
    const s2 = await signedUp(email2);
    await expect(auth.acceptInvitation(s2.token, revoked.token)).rejects.toThrow(/no longer valid/);
    await expect(auth.acceptInvitation(s2.token, "x".repeat(32))).rejects.toThrow(/no longer valid/);
    expect(await auth.previewInvitation("x".repeat(32))).toBeNull();
  });

  it("requires a signed-in session", async () => {
    const inv = await invite(uniq());
    await expect(auth.acceptInvitation("not-a-session", inv.token)).rejects.toThrow(/Sign in/);
  });
});
