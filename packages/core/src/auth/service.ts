/**
 * Identity service: email/password, Google and GitHub, all resolving to one core."user".
 * Sessions are Aitherly's own (hashed opaque tokens in core.session); workspace roles and RLS
 * are unchanged. Every security-relevant change is audited and announced by email.
 *
 * Linking rules (owner requirement): accounts are never merged because email strings match.
 * Linking needs a signed-in user with fresh authentication plus a completed provider round
 * trip (fresh proof of control of the identity being linked).
 */
import { randomBytes } from "node:crypto";
import { withTx, type Tx } from "@aitherly/db";
import { AppError } from "../errors";
import { createWorkspace, listUserWorkspaces } from "../tenancy";
import { SESSION_TTL_DAYS, hashToken } from "../identity";
import {
  EMAIL_RX, burnPasswordCheck, clearThrottle, consumeToken, hashPassword, ipKey, issueToken, normaliseEmail,
  passwordProblem, seal, sha256, throttle, unseal, verifyPassword,
} from "./primitives";
import { link, sendAccountEmail } from "./mailer";
import { recordConsent } from "../legal";
import { trackEvent } from "../admin";
import { adapter, newChecks, PROVIDER_LABEL, type AuthChecks, type ExternalIdentity, type OAuthProviderId } from "./oauth";

export interface RequestMeta { ip?: string | null; userAgent?: string | null }
export interface SignedIn { token: string; userId: string; workspaceSlug: string; onboarded: boolean; created: boolean }
export type AuthMethod = "password" | "google" | "github" | "email_link" | "demo";

export const FRESH_AUTH_MIN = 15;
const GENERIC_LOGIN = "Email or password is incorrect.";
const authTx = <T>(fn: (tx: Tx) => Promise<T>, userId?: string) => withTx({ role: "app_auth", userId: userId ?? null }, fn);

async function accountAudit(tx: Tx, userId: string, action: string, data: Record<string, unknown> = {}) {
  await tx.as("app_auth", () => tx.query(
    `INSERT INTO audit.events(workspace_id, actor_kind, actor_id, action, target_kind, target_id, data) VALUES (NULL, 'user', $1, $2, 'user', $1, $3)`,
    [userId, action, JSON.stringify({ ...data, user_id: userId })]));
}

interface UserRow { id: string; email: string; display_name: string; email_verified_at: string | null; is_demo: boolean; deletion_requested_at: string | null }
const userByEmail = (tx: Tx, email: string) => tx.as("app_auth", () => tx.maybe<UserRow>(`SELECT id, email, display_name, email_verified_at, is_demo, deletion_requested_at FROM core."user" WHERE email = $1`, [email]));
const userById = (tx: Tx, id: string) => tx.as("app_auth", () => tx.one<UserRow>(`SELECT id, email, display_name, email_verified_at, is_demo, deletion_requested_at FROM core."user" WHERE id = $1`, [id]));

async function createUser(tx: Tx, u: { email: string; name: string; verified: boolean }) {
  return tx.as("app_auth", async () => (await tx.one<{ id: string }>(
    `INSERT INTO core."user"(email, display_name, idp_provider, idp_subject, is_demo, email_verified_at)
     VALUES ($1, $2, 'aitherly', gen_random_uuid()::text, false, CASE WHEN $3 THEN now() END) RETURNING id`, [u.email, u.name.slice(0, 80), u.verified])).id);
}

/** Create a session (rotation: every sign-in gets a fresh token) and make sure a workspace exists. */
async function openSession(userId: string, method: AuthMethod, meta: RequestMeta, created = false): Promise<SignedIn> {
  const token = randomBytes(32).toString("base64url");
  await authTx(async (tx) => {
    await tx.query(`INSERT INTO core.session(user_id, token_hash, expires_at, auth_method, authenticated_at, user_agent, ip_hash)
                    VALUES ($1, $2, now() + make_interval(days => $3), $4, now(), $5, $6)`,
      [userId, hashToken(token), SESSION_TTL_DAYS, method, meta.userAgent?.slice(0, 200) ?? null, ipKey(meta.ip)]);
    await accountAudit(tx, userId, "auth.signed_in", { method });
  });
  let ws = await listUserWorkspaces(userId);
  if (!ws.length) {
    const u = await authTx((tx) => userById(tx, userId));
    await createWorkspace(userId, `${(u.display_name.split(" ")[0] || "My").slice(0, 40)}'s workspace`, "personal", "starter");
    ws = await listUserWorkspaces(userId);
  }
  return { token, userId, workspaceSlug: ws[0].slug, onboarded: !!ws[0].onboarded_at, created };
}

// ── Email and password ───────────────────────────────────────────────────────────
export async function register(input: { email: string; password: string; name: string; acceptTerms: boolean }, meta: RequestMeta) {
  const email = normaliseEmail(input.email);
  if (!EMAIL_RX.test(email)) throw new AppError("validation_failed", "Enter a valid email address.");
  const name = input.name.trim();
  if (!name) throw new AppError("validation_failed", "Enter your name.");
  if (!input.acceptTerms) throw new AppError("validation_failed", "Please accept the Terms of Service and Privacy Policy.");
  const problem = passwordProblem(input.password, email);
  if (problem) throw new AppError("validation_failed", problem);
  await authTx((tx) => throttle(tx, `mail:ip:${ipKey(meta.ip)}`, 20, 60));
  await authTx((tx) => throttle(tx, `mail:email:${sha256(email)}`, 5, 60));
  const hash = await hashPassword(input.password);
  await authTx(async (tx) => {
    const existing = await userByEmail(tx, email);
    if (existing) {
      // Same response as a new registration; only the address owner learns the account exists.
      await sendAccountEmail(tx, email, { kind: "account_exists", name: existing.display_name, signInLink: link("/login", {}), resetLink: link("/login", { mode: "forgot" }) });
      return;
    }
    const userId = await createUser(tx, { email, name, verified: false });
    await tx.query("INSERT INTO core.password_credential(user_id, hash) VALUES ($1, $2)", [userId, hash]);
    await recordConsent(tx, { userId, documents: ["terms", "privacy"], context: "signup", ip: meta.ip, userAgent: meta.userAgent });
    await trackEvent(tx, { name: "signup_completed", userId, props: { method: "password" } });
    const raw = await issueToken(tx, { purpose: "verify_email", userId, email });
    await sendAccountEmail(tx, email, { kind: "verify_email", name, link: link("/verify", { token: raw }) });
    await accountAudit(tx, userId, "auth.registered", { method: "password" });
  });
  return { status: "check_email" as const };
}

export async function resendVerification(emailIn: string, meta: RequestMeta) {
  const email = normaliseEmail(emailIn);
  if (!EMAIL_RX.test(email)) throw new AppError("validation_failed", "Enter a valid email address.");
  await authTx((tx) => throttle(tx, `mail:ip:${ipKey(meta.ip)}`, 20, 60));
  await authTx((tx) => throttle(tx, `mail:email:${sha256(email)}`, 5, 60));
  await authTx(async (tx) => {
    const u = await userByEmail(tx, email);
    if (!u || u.email_verified_at) return;
    const raw = await issueToken(tx, { purpose: "verify_email", userId: u.id, email });
    await sendAccountEmail(tx, email, { kind: "verify_email", name: u.display_name, link: link("/verify", { token: raw }) });
  });
  return { status: "check_email" as const };
}

export async function verifyEmail(raw: string, meta: RequestMeta): Promise<SignedIn> {
  const userId = await authTx(async (tx) => {
    const t = await consumeToken(tx, "verify_email", raw);
    const u = await userById(tx, t.user_id!);
    if (u.email !== t.email) throw new AppError("validation_failed", "This link is invalid or has expired. Request a new one.");
    await tx.query(`UPDATE core."user" SET email_verified_at = coalesce(email_verified_at, now()), updated_at = now() WHERE id = $1`, [u.id]);
    await accountAudit(tx, u.id, "auth.email_verified");
    return u.id;
  });
  return openSession(userId, "email_link", meta);
}

export async function login(input: { email: string; password: string }, meta: RequestMeta): Promise<SignedIn> {
  const email = normaliseEmail(input.email ?? "");
  const emailKey = `login:email:${sha256(email)}`;
  await authTx((tx) => throttle(tx, `login:ip:${ipKey(meta.ip)}`, 30, 15));
  await authTx((tx) => throttle(tx, emailKey, 10, 15));
  const found = await authTx(async (tx) => {
    const u = await userByEmail(tx, email);
    const cred = u ? await tx.maybe<{ hash: string }>("SELECT hash FROM core.password_credential WHERE user_id = $1", [u.id]) : null;
    return u && cred ? { u, hash: cred.hash } : null;
  });
  if (!found) { await burnPasswordCheck(input.password ?? ""); throw new AppError("unauthenticated", GENERIC_LOGIN); }
  if (!(await verifyPassword(found.hash, input.password ?? ""))) throw new AppError("unauthenticated", GENERIC_LOGIN);
  if (found.u.deletion_requested_at) throw new AppError("forbidden", "This account is scheduled for deletion. Contact support to restore it.");
  if (!found.u.email_verified_at) {
    await resendVerification(email, meta).catch(() => null);
    throw new AppError("forbidden", "Confirm your email first. We have sent you a new link.", { reason: "email_unverified" });
  }
  await authTx((tx) => clearThrottle(tx, emailKey));
  return openSession(found.u.id, "password", meta);
}

export async function requestPasswordReset(emailIn: string, meta: RequestMeta) {
  const email = normaliseEmail(emailIn ?? "");
  if (!EMAIL_RX.test(email)) throw new AppError("validation_failed", "Enter a valid email address.");
  await authTx((tx) => throttle(tx, `mail:ip:${ipKey(meta.ip)}`, 20, 60));
  await authTx((tx) => throttle(tx, `mail:email:${sha256(email)}`, 5, 60));
  await authTx(async (tx) => {
    const u = await userByEmail(tx, email);
    if (!u || u.is_demo) return;
    const raw = await issueToken(tx, { purpose: "reset_password", userId: u.id, email });
    const hasPw = await tx.maybe("SELECT 1 FROM core.password_credential WHERE user_id = $1", [u.id]);
    const href = link("/reset-password", { token: raw });
    if (hasPw) await sendAccountEmail(tx, email, { kind: "reset_password", name: u.display_name, link: href });
    else {
      const prov = (await tx.many<{ provider: string }>("SELECT provider FROM core.identity WHERE user_id = $1", [u.id])).map((r) => r.provider);
      await sendAccountEmail(tx, email, { kind: "reset_no_password", name: u.display_name, link: href, providers: prov });
    }
  });
  return { status: "check_email" as const };
}

export async function resetPassword(raw: string, password: string, meta: RequestMeta): Promise<SignedIn> {
  const userId = await authTx(async (tx) => {
    const t = await consumeToken(tx, "reset_password", raw);
    const u = await userById(tx, t.user_id!);
    if (u.email !== t.email) throw new AppError("validation_failed", "This link is invalid or has expired. Request a new one.");
    const problem = passwordProblem(password, u.email);
    if (problem) throw new AppError("validation_failed", problem);
    await setPassword(tx, u.id, await hashPassword(password));
    // The link proves control of the address.
    await tx.query(`UPDATE core."user" SET email_verified_at = coalesce(email_verified_at, now()) WHERE id = $1`, [u.id]);
    await tx.query("UPDATE core.session SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL", [u.id]);
    await accountAudit(tx, u.id, "auth.password_reset");
    await sendAccountEmail(tx, u.email, { kind: "security_notice", name: u.display_name, event: "password reset", detail: "Your Aitherly password was reset and every other session was signed out." });
    return u.id;
  });
  return openSession(userId, "password", meta);
}

async function setPassword(tx: Tx, userId: string, hash: string) {
  await tx.as("app_auth", () => tx.query(
    `INSERT INTO core.password_credential(user_id, hash) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET hash = EXCLUDED.hash, updated_at = now()`, [userId, hash]));
}

// ── Signed-in account management ─────────────────────────────────────────────────
export interface SessionRow { id: string; user_id: string; authenticated_at: string; reauth_at: string | null; auth_method: string; created_at: string; last_seen_at: string | null; user_agent: string | null }
export async function sessionByToken(token: string): Promise<SessionRow | null> {
  if (!token || token.length < 20 || token.length > 100) return null;
  return authTx((tx) => tx.maybe<SessionRow>("SELECT id, user_id, authenticated_at, reauth_at, auth_method, created_at, last_seen_at, user_agent FROM core.session WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()", [hashToken(token)]));
}
export function isFresh(s: SessionRow) {
  const t = Math.max(new Date(s.authenticated_at).getTime(), s.reauth_at ? new Date(s.reauth_at).getTime() : 0);
  return Date.now() - t < FRESH_AUTH_MIN * 60_000;
}
function requireFresh(s: SessionRow) {
  if (!isFresh(s)) throw new AppError("forbidden", "Confirm it is you first.", { reason: "reauth_required" });
}

/** Re-authenticate the current session with the account password (for sensitive actions). */
export async function reauthenticate(token: string, password: string, meta: RequestMeta) {
  const s = await sessionByToken(token);
  if (!s) throw new AppError("unauthenticated", "Sign in to continue");
  await authTx((tx) => throttle(tx, `reauth:${s.user_id}`, 10, 15));
  const cred = await authTx((tx) => tx.maybe<{ hash: string }>("SELECT hash FROM core.password_credential WHERE user_id = $1", [s.user_id]));
  if (!cred) throw new AppError("conflict", "Your account has no password. Confirm it is you by signing in again with your provider.", { reason: "reauth_with_provider" });
  if (!(await verifyPassword(cred.hash, password))) throw new AppError("unauthenticated", "That password is incorrect.");
  await authTx((tx) => tx.query("UPDATE core.session SET reauth_at = now() WHERE id = $1", [s.id]));
  void meta;
  return { status: "ok" as const };
}

export async function changePassword(token: string, input: { current?: string; next: string }, meta: RequestMeta) {
  const s = await sessionByToken(token);
  if (!s) throw new AppError("unauthenticated", "Sign in to continue");
  const u = await authTx((tx) => userById(tx, s.user_id));
  const cred = await authTx((tx) => tx.maybe<{ hash: string }>("SELECT hash FROM core.password_credential WHERE user_id = $1", [s.user_id]));
  if (cred) {
    await authTx((tx) => throttle(tx, `reauth:${s.user_id}`, 10, 15));
    if (!(await verifyPassword(cred.hash, input.current ?? ""))) throw new AppError("unauthenticated", "Your current password is incorrect.");
  } else requireFresh(s); // adding a first password: needs a recent provider sign-in
  const problem = passwordProblem(input.next, u.email);
  if (problem) throw new AppError("validation_failed", problem);
  const hash = await hashPassword(input.next);
  await authTx(async (tx) => {
    await setPassword(tx, u.id, hash);
    await tx.query("UPDATE core.session SET revoked_at = now() WHERE user_id = $1 AND id <> $2 AND revoked_at IS NULL", [u.id, s.id]);
    await accountAudit(tx, u.id, cred ? "auth.password_changed" : "auth.password_added");
    await sendAccountEmail(tx, u.email, { kind: "security_notice", name: u.display_name, event: cred ? "password changed" : "password added",
      detail: cred ? "Your Aitherly password was changed and your other sessions were signed out." : "A password was added to your Aitherly account. You can now also sign in with your email and password." });
  });
  void meta;
  return { status: "ok" as const };
}

export async function requestEmailChange(token: string, newEmailIn: string, meta: RequestMeta) {
  const s = await sessionByToken(token);
  if (!s) throw new AppError("unauthenticated", "Sign in to continue");
  requireFresh(s);
  const newEmail = normaliseEmail(newEmailIn ?? "");
  if (!EMAIL_RX.test(newEmail)) throw new AppError("validation_failed", "Enter a valid email address.");
  await authTx((tx) => throttle(tx, `mail:email:${sha256(newEmail)}`, 5, 60));
  await authTx(async (tx) => {
    const u = await userById(tx, s.user_id);
    if (u.email === newEmail) throw new AppError("validation_failed", "That is already your email address.");
    // Do not reveal whether the new address has an account: send the confirmation either way;
    // confirming fails if the address is taken by then.
    const raw = await issueToken(tx, { purpose: "change_email", userId: u.id, email: newEmail, data: { old: u.email } });
    await sendAccountEmail(tx, newEmail, { kind: "change_email_confirm", name: u.display_name, link: link("/verify", { token: raw, kind: "email" }), newEmail });
    await sendAccountEmail(tx, u.email, { kind: "security_notice", name: u.display_name, event: "email change requested", detail: `Someone signed in to your account asked to change its email to ${newEmail}. Nothing changes unless that address confirms.` });
    await accountAudit(tx, u.id, "auth.email_change_requested");
  });
  void meta;
  return { status: "check_email" as const };
}

export async function confirmEmailChange(raw: string) {
  return authTx(async (tx) => {
    const t = await consumeToken(tx, "change_email", raw);
    const u = await userById(tx, t.user_id!);
    if (await userByEmail(tx, t.email)) throw new AppError("conflict", "That email address is already used by another account.");
    await tx.query(`UPDATE core."user" SET email = $2, email_verified_at = now(), updated_at = now() WHERE id = $1`, [u.id, t.email]);
    await accountAudit(tx, u.id, "auth.email_changed");
    await sendAccountEmail(tx, u.email, { kind: "security_notice", name: u.display_name, event: "email changed", detail: `The email for your Aitherly account was changed to ${t.email}.` });
    return { status: "ok" as const, email: t.email };
  });
}

export async function listSessions(token: string) {
  const s = await sessionByToken(token);
  if (!s) throw new AppError("unauthenticated", "Sign in to continue");
  const rows = await authTx((tx) => tx.many<SessionRow>(
    "SELECT id, user_id, authenticated_at, reauth_at, auth_method, created_at, last_seen_at, user_agent FROM core.session WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now() ORDER BY created_at DESC", [s.user_id]));
  return rows.map((r) => ({ id: r.id, method: r.auth_method, createdAt: r.created_at, userAgent: r.user_agent, current: r.id === s.id }));
}
export async function revokeSessions(token: string, which: { id?: string; others?: boolean }) {
  const s = await sessionByToken(token);
  if (!s) throw new AppError("unauthenticated", "Sign in to continue");
  await authTx(async (tx) => {
    if (which.others) await tx.query("UPDATE core.session SET revoked_at = now() WHERE user_id = $1 AND id <> $2 AND revoked_at IS NULL", [s.user_id, s.id]);
    else if (which.id) await tx.query("UPDATE core.session SET revoked_at = now() WHERE user_id = $1 AND id = $2 AND revoked_at IS NULL", [s.user_id, which.id]);
    await accountAudit(tx, s.user_id, "auth.sessions_revoked", { others: !!which.others });
  });
  return { status: "ok" as const };
}

export async function connections(userId: string) {
  return authTx(async (tx) => {
    const u = await userById(tx, userId);
    const pw = await tx.maybe<{ updated_at: string }>("SELECT updated_at FROM core.password_credential WHERE user_id = $1", [userId]);
    const ids = await tx.many<{ provider: OAuthProviderId; email: string | null; display_name: string | null; created_at: string; last_used_at: string | null }>(
      "SELECT provider, email, display_name, created_at, last_used_at FROM core.identity WHERE user_id = $1 ORDER BY provider", [userId]);
    const events = await tx.many<{ action: string; at: string; data: any }>("SELECT action, at, data FROM audit.events WHERE workspace_id IS NULL ORDER BY at DESC LIMIT 20");
    return { email: u.email, emailVerified: !!u.email_verified_at, password: pw ? { updatedAt: pw.updated_at } : null, identities: ids, events };
  }, userId);
}

export async function disconnect(token: string, provider: OAuthProviderId) {
  const s = await sessionByToken(token);
  if (!s) throw new AppError("unauthenticated", "Sign in to continue");
  requireFresh(s);
  return authTx(async (tx) => {
    const u = await userById(tx, s.user_id);
    const hasPw = !!(await tx.maybe("SELECT 1 FROM core.password_credential WHERE user_id = $1", [u.id]));
    const ids = await tx.many<{ provider: string }>("SELECT provider FROM core.identity WHERE user_id = $1 FOR UPDATE", [u.id]);
    if (!ids.some((i) => i.provider === provider)) throw new AppError("not_found", `${PROVIDER_LABEL[provider]} is not connected.`);
    if (!hasPw && ids.length <= 1) throw new AppError("conflict", `Add a password or connect another provider before disconnecting ${PROVIDER_LABEL[provider]}, so you can still sign in.`);
    await tx.query("DELETE FROM core.identity WHERE user_id = $1 AND provider = $2", [u.id, provider]);
    await accountAudit(tx, u.id, "auth.provider_disconnected", { provider });
    await sendAccountEmail(tx, u.email, { kind: "security_notice", name: u.display_name, event: `${PROVIDER_LABEL[provider]} disconnected`, detail: `${PROVIDER_LABEL[provider]} can no longer be used to sign in to your Aitherly account.` });
    return { status: "ok" as const };
  });
}

export async function requestDeletion(token: string) {
  const s = await sessionByToken(token);
  if (!s) throw new AppError("unauthenticated", "Sign in to continue");
  requireFresh(s);
  return authTx(async (tx) => {
    const u = await userById(tx, s.user_id);
    await tx.query(`UPDATE core."user" SET deletion_requested_at = now(), updated_at = now() WHERE id = $1`, [u.id]);
    await tx.query("UPDATE core.session SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL", [u.id]);
    await accountAudit(tx, u.id, "auth.deletion_requested");
    await sendAccountEmail(tx, u.email, { kind: "security_notice", name: u.display_name, event: "account deletion requested",
      detail: "We received a request to delete your Aitherly account. You have been signed out everywhere. The account and its personal data are deleted under our data-retention policy; contact support if this was not you." });
    return { status: "ok" as const };
  });
}

// ── OAuth (Google, GitHub) ───────────────────────────────────────────────────────
export const OAUTH_COOKIE = "aitherly_oauth";
export const OAUTH_PENDING_COOKIE = "aitherly_oauth_pending";
interface OAuthTxn { provider: OAuthProviderId; checks: AuthChecks; mode: "signin" | "link"; userId?: string; sessionId?: string; returnTo: string }
interface PendingSignup { provider: OAuthProviderId; subject: string; name: string | null }

const safeReturn = (r: string | undefined, fallback: string) => (r && /^\/(app|dashboard)(\/[A-Za-z0-9/_-]*)?(\?[A-Za-z0-9=&_-]*)?$/.test(r) ? r : fallback);

/** Start an OAuth round trip. Linking requires a signed-in, freshly authenticated session. */
export async function oauthStart(provider: OAuthProviderId, mode: "signin" | "link", sessionToken: string | null, returnTo?: string) {
  let userId: string | undefined, sessionId: string | undefined;
  if (mode === "link") {
    const s = sessionToken ? await sessionByToken(sessionToken) : null;
    if (!s) throw new AppError("unauthenticated", "Sign in to connect an account.");
    requireFresh(s);
    userId = s.user_id; sessionId = s.id;
  }
  const checks = newChecks();
  const url = await adapter(provider).authorizationUrl(checks);
  const txn: OAuthTxn = { provider, checks, mode, userId, sessionId, returnTo: safeReturn(returnTo, mode === "link" ? "/dashboard/settings/security" : "/dashboard") };
  return { url, cookie: seal("oauth-txn", txn, 600) };
}

export type OAuthOutcome =
  | { kind: "signed_in"; session: SignedIn; returnTo: string }
  | { kind: "linked"; provider: OAuthProviderId; returnTo: string }
  | { kind: "needs_email"; pending: string };

export async function oauthCallback(provider: OAuthProviderId, callbackUrl: URL, txnCookie: string | undefined, sessionToken: string | null, meta: RequestMeta): Promise<OAuthOutcome> {
  const txn = unseal<OAuthTxn>("oauth-txn", txnCookie);
  if (!txn || txn.provider !== provider) throw new AppError("unauthenticated", "This sign-in attempt expired or was started in another browser. Try again.");
  if (callbackUrl.searchParams.get("error")) throw new AppError("unauthenticated", `${PROVIDER_LABEL[provider]} sign-in was cancelled.`, { reason: "cancelled" });
  const ext = await adapter(provider).identity(callbackUrl, txn.checks);

  if (txn.mode === "link") {
    const s = sessionToken ? await sessionByToken(sessionToken) : null;
    if (!s || s.user_id !== txn.userId || s.id !== txn.sessionId) throw new AppError("unauthenticated", "Your session changed during linking. Sign in and try again.");
    requireFresh(s);
    await authTx(async (tx) => {
      const existing = await tx.maybe<{ user_id: string }>("SELECT user_id FROM core.identity WHERE provider = $1 AND subject = $2", [provider, ext.subject]);
      if (existing && existing.user_id !== s.user_id) throw new AppError("conflict", `This ${PROVIDER_LABEL[provider]} account is already connected to another Aitherly account.`);
      if (existing) return;
      const other = await tx.maybe("SELECT 1 FROM core.identity WHERE user_id = $1 AND provider = $2", [s.user_id, provider]);
      if (other) throw new AppError("conflict", `A different ${PROVIDER_LABEL[provider]} account is already connected. Disconnect it first.`);
      await tx.query("INSERT INTO core.identity(user_id, provider, subject, email, email_verified, display_name, last_used_at) VALUES ($1,$2,$3,$4,$5,$6, now())",
        [s.user_id, provider, ext.subject, ext.email, ext.emailVerified, ext.name]);
      const u = await userById(tx, s.user_id);
      await accountAudit(tx, u.id, "auth.provider_connected", { provider });
      await sendAccountEmail(tx, u.email, { kind: "security_notice", name: u.display_name, event: `${PROVIDER_LABEL[provider]} connected`, detail: `${PROVIDER_LABEL[provider]}${ext.email ? ` (${ext.email})` : ""} can now be used to sign in to your Aitherly account.` });
    });
    return { kind: "linked", provider, returnTo: txn.returnTo };
  }

  // Sign-in: known identity → that user. Never match by email alone.
  const known = await authTx((tx) => tx.maybe<{ user_id: string }>("SELECT user_id FROM core.identity WHERE provider = $1 AND subject = $2", [provider, ext.subject]));
  if (known) {
    const u = await authTx((tx) => userById(tx, known.user_id));
    if (u.deletion_requested_at) throw new AppError("forbidden", "This account is scheduled for deletion. Contact support to restore it.");
    await authTx((tx) => tx.query("UPDATE core.identity SET last_used_at = now() WHERE provider = $1 AND subject = $2", [provider, ext.subject]));
    return { kind: "signed_in", session: await openSession(known.user_id, provider, meta), returnTo: txn.returnTo };
  }
  if (ext.email && ext.emailVerified) {
    const taken = await authTx((tx) => userByEmail(tx, ext.email!));
    if (taken) {
      throw new AppError("conflict", `An Aitherly account already uses ${ext.email}. Sign in with your existing method, then connect ${PROVIDER_LABEL[provider]} in Settings, Security.`, { reason: "account_exists" });
    }
    const userId = await authTx(async (tx) => {
      const id = await createUser(tx, { email: ext.email!, name: ext.name ?? ext.email!.split("@")[0], verified: true });
      await tx.query("INSERT INTO core.identity(user_id, provider, subject, email, email_verified, display_name, last_used_at) VALUES ($1,$2,$3,$4,true,$5, now())",
        [id, provider, ext.subject, ext.email, ext.name]);
      // Signing up with a provider is shown next to the Terms and Privacy notice ("By continuing ... you agree").
      await recordConsent(tx, { userId: id, documents: ["terms", "privacy"], context: "oauth_signup", ip: meta.ip, userAgent: meta.userAgent });
      await trackEvent(tx, { name: "signup_completed", userId: id, props: { method: provider } });
      await accountAudit(tx, id, "auth.registered", { method: provider });
      return id;
    });
    return { kind: "signed_in", session: await openSession(userId, provider, meta, true), returnTo: "/dashboard" };
  }
  // No usable verified email (e.g. GitHub private or unverified): ask for one and verify it.
  const pending: PendingSignup = { provider, subject: ext.subject, name: ext.name };
  return { kind: "needs_email", pending: seal("oauth-pending", pending, 1800) };
}

export async function oauthSubmitEmail(pendingCookie: string | undefined, emailIn: string, meta: RequestMeta) {
  const p = unseal<PendingSignup>("oauth-pending", pendingCookie);
  if (!p) throw new AppError("unauthenticated", "This sign-up expired. Start again.");
  const email = normaliseEmail(emailIn ?? "");
  if (!EMAIL_RX.test(email)) throw new AppError("validation_failed", "Enter a valid email address.");
  await authTx((tx) => throttle(tx, `mail:ip:${ipKey(meta.ip)}`, 20, 60));
  await authTx((tx) => throttle(tx, `mail:email:${sha256(email)}`, 5, 60));
  await authTx(async (tx) => {
    const existing = await userByEmail(tx, email);
    if (existing) {
      await sendAccountEmail(tx, email, { kind: "account_exists", name: existing.display_name, signInLink: link("/login", {}), resetLink: link("/login", { mode: "forgot" }) });
      return;
    }
    const raw = await issueToken(tx, { purpose: "oauth_signup", userId: null, email, data: { provider: p.provider, subject: p.subject, name: p.name } });
    await sendAccountEmail(tx, email, { kind: "oauth_signup_confirm", link: link("/verify", { token: raw, kind: "oauth" }), provider: p.provider });
  });
  return { status: "check_email" as const };
}

export async function confirmOAuthSignup(raw: string, meta: RequestMeta): Promise<SignedIn> {
  const userId = await authTx(async (tx) => {
    const t = await consumeToken(tx, "oauth_signup", raw);
    const d = t.data as { provider: OAuthProviderId; subject: string; name: string | null };
    if (await tx.maybe("SELECT 1 FROM core.identity WHERE provider = $1 AND subject = $2", [d.provider, d.subject])) throw new AppError("conflict", "This account was already created. Sign in instead.");
    if (await userByEmail(tx, t.email)) throw new AppError("conflict", "That email address already has an Aitherly account. Sign in with it instead.");
    const id = await createUser(tx, { email: t.email, name: d.name ?? t.email.split("@")[0], verified: true });
    await tx.query("INSERT INTO core.identity(user_id, provider, subject, email, email_verified, display_name, last_used_at) VALUES ($1,$2,$3,NULL,false,$4, now())", [id, d.provider, d.subject, d.name]);
    await recordConsent(tx, { userId: id, documents: ["terms", "privacy"], context: "oauth_signup", ip: meta.ip, userAgent: meta.userAgent });
    await trackEvent(tx, { name: "signup_completed", userId: id, props: { method: d.provider } });
    await accountAudit(tx, id, "auth.registered", { method: d.provider, email_confirmed_separately: true });
    return id;
  });
  return openSession(userId, "email_link", meta, true);
}

/** Invitation landing page: what the invitation is for (never the token or other secrets). */
export async function previewInvitation(raw: string) {
  if (!raw || raw.length > 100) return null;
  return authTx((tx) => tx.maybe<{ workspace_name: string; role: string; email: string; inviter: string; status: string; expired: boolean }>(
    "SELECT * FROM core.invitation_preview($1)", [hashToken(raw)]));
}

const INVITE_ERRORS: Record<string, string> = {
  invalid: "This invitation is no longer valid. Ask for a new one.",
  expired: "This invitation has expired. Ask for a new one.",
  email_mismatch: "This invitation was sent to a different email address. Sign in with that address to accept it.",
  unverified: "Confirm your email address first, then accept the invitation.",
};

/** Accepts an invitation for the signed-in user whose verified email matches it. Returns the workspace slug. */
export async function acceptInvitation(token: string, raw: string): Promise<string> {
  const s = await sessionByToken(token);
  if (!s) throw new AppError("unauthenticated", "Sign in to continue");
  const r = await authTx((tx) => tx.one<{ r: string }>("SELECT core.accept_invitation($1, $2) AS r", [hashToken(raw ?? ""), s.user_id]), s.user_id);
  if (r.r.startsWith("error:")) throw new AppError(r.r === "error:email_mismatch" ? "forbidden" : "validation_failed", INVITE_ERRORS[r.r.slice(6)] ?? INVITE_ERRORS.invalid);
  await authTx((tx) => trackEvent(tx, { name: "invitation_accepted", userId: s.user_id }), s.user_id);
  return r.r;
}

// ── Product tour (per user). Writes are keyed by the session's own user id, never by input.
export type TourStatus = "pending" | "in_progress" | "completed" | "skipped";
export async function tourState(userId: string): Promise<{ status: TourStatus; step: number; isDemo: boolean }> {
  const r = await authTx((tx) => tx.one<{ tour_status: TourStatus; tour_step: number; is_demo: boolean }>(`SELECT tour_status, tour_step, is_demo FROM core."user" WHERE id = $1`, [userId]));
  return { status: r.tour_status, step: r.tour_step, isDemo: r.is_demo };
}
export async function setTourState(token: string, input: { status: TourStatus; step: number }) {
  const s = await sessionByToken(token);
  if (!s) throw new AppError("unauthenticated", "Sign in to continue");
  const step = Math.max(0, Math.min(50, Math.floor(input.step)));
  await authTx(async (tx) => {
    const prev = await tx.one<{ tour_status: TourStatus; tour_step: number }>(`SELECT tour_status, tour_step FROM core."user" WHERE id = $1`, [s.user_id]);
    await tx.query(`UPDATE core."user" SET tour_status = $2, tour_step = $3, tour_updated_at = now() WHERE id = $1`, [s.user_id, input.status, step]);
    const name = input.status === "completed" ? "tour_completed" : input.status === "skipped" ? "tour_skipped" : input.status === "in_progress" && step === 0 && prev.tour_status !== "in_progress" ? "tour_started" : null;
    if (name && prev.tour_status !== input.status) await trackEvent(tx, { name, userId: s.user_id, props: { step } });
  }, s.user_id);
  return { status: input.status, step };
}

export type { ExternalIdentity };
