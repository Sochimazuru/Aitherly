/**
 * Identity: sessions and the identity-provider adapter.
 * Locally only the DemoIdentityProvider exists. It is refused outright when demo auth
 * is disabled, or in production unless the build is explicitly local (AITHERLY_LOCAL_BUILD)
 * and served on a loopback URL, so it cannot become a deployed sign-in path.
 * A real provider (ADR-005, owner-dependent) implements the same interface.
 */
import { createHash, randomBytes } from "node:crypto";
import { demoAuthEnabled } from "@aitherly/config";
import { withTx, isUuid } from "@aitherly/db";
import { AppError } from "./errors";

export interface IdentityAssertion { provider: string; subject: string; email: string; name: string; isDemo: boolean }

export interface IdentityProvider {
  readonly id: string;
  /** Verifies a sign-in attempt and returns the asserted identity. */
  verify(input: unknown): Promise<IdentityAssertion>;
}

export class DemoIdentityProvider implements IdentityProvider {
  readonly id = "demo";
  constructor() {
    if (!demoAuthEnabled()) throw new AppError("forbidden", "Demo sign-in is disabled in this environment");
  }
  async verify(input: unknown): Promise<IdentityAssertion> {
    const v = input as { userId?: string; newAccount?: { name: string; email: string } };
    if (v.newAccount) {
      const email = v.newAccount.email.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) throw new AppError("validation_failed", "Enter a valid email address");
      const name = v.newAccount.name.trim().slice(0, 80);
      if (!name) throw new AppError("validation_failed", "Enter your name");
      return { provider: "demo", subject: `demo:${email}`, email, name, isDemo: true };
    }
    if (!isUuid(v.userId)) throw new AppError("validation_failed", "Choose a demo account");
    const users = await listDemoUsers();
    const u = users.find((x) => x.user_id === v.userId);
    if (!u) throw new AppError("not_found", "Demo account not found");
    return { provider: "demo", subject: `demo:${u.email}`, email: u.email, name: u.display_name, isDemo: true };
  }
}

export const SESSION_COOKIE = "aitherly_session";
export const SESSION_TTL_DAYS = 14;

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

export interface SessionUser { user_id: string; email: string; display_name: string; title: string | null; is_demo: boolean }

export async function listDemoUsers(): Promise<{ user_id: string; email: string; display_name: string; title: string | null }[]> {
  return withTx({ role: "app_core" }, (tx) => tx.many("SELECT * FROM core.list_demo_users()"));
}

/** Find or create the user for an assertion and open a session. Returns the raw token (cookie value). */
export async function signIn(a: IdentityAssertion): Promise<{ token: string; userId: string; created: boolean }> {
  return withTx({ role: "app_core" }, async (tx) => {
    const existing = await tx.maybe("SELECT user_id FROM core.list_demo_users() WHERE email = $1", [a.email]);
    const { upsert_identity: userId } = await tx.one("SELECT core.upsert_identity($1,$2,$3,$4,$5)", [a.provider, a.subject, a.email, a.name, a.isDemo]);
    const token = randomBytes(32).toString("base64url");
    await tx.query("SELECT core.create_session($1, $2, $3::interval)", [userId, hashToken(token), `${SESSION_TTL_DAYS} days`]);
    return { token, userId, created: !existing };
  });
}

export async function resolveSession(token: string | undefined | null): Promise<SessionUser | null> {
  if (!token || token.length < 20 || token.length > 100) return null;
  return withTx({ role: "app_core" }, (tx) => tx.maybe<SessionUser>("SELECT * FROM core.resolve_session($1)", [hashToken(token)]));
}

export async function signOut(token: string) {
  await withTx({ role: "app_core" }, (tx) => tx.query("SELECT core.revoke_session($1)", [hashToken(token)]));
}
