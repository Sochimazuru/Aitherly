/**
 * Production authentication: email/password (Argon2id), Google (OIDC) and GitHub (OAuth 2.0)
 * through the real openid-client adapters against local contract servers, account linking,
 * sessions, tokens, rate limits and enumeration resistance.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { auth, resolveSession, resolvePrincipal, AppError } from "@aitherly/core";
import { resetEnvForTests, paymentConfigIssues } from "@aitherly/config";
import { boot, owner, newTenant } from "./helpers";
import { GoogleFake, GitHubFake, consent, type FakeUser } from "./oauth-fakes";

let google: GoogleFake, github: GitHubFake;
const meta = () => ({ ip: `10.${[1, 2, 3].map(() => Math.floor(Math.random() * 250)).join(".")}`, userAgent: "vitest" });
const uniq = (p = "u") => `${p}-${randomBytes(4).toString("hex")}@test.example`;
const PW = "correct horse battery staple";

async function lastMail(to: string, template?: string) {
  return owner(async (c) => (await c.query(
    `SELECT template, subject, text_body, status FROM core.email_outbox WHERE to_email = $1 ${template ? "AND template = $2" : ""} ORDER BY created_at DESC LIMIT 1`,
    template ? [to, template] : [to])).rows[0]);
}
const tokenFrom = (text: string) => /token=([A-Za-z0-9_-]{20,})/.exec(text)![1];
const errOf = async (p: Promise<unknown>) => { try { await p; return null; } catch (e) { return e as AppError; } };

async function registered(email = uniq()) {
  await auth.register({ email, password: PW, name: "Ada Lovelace", acceptTerms: true }, meta());
  return auth.verifyEmail(tokenFrom((await lastMail(email, "verify_email")).text_body), meta());
}
async function oauthSignIn(provider: "google" | "github", user: FakeUser, sessionToken: string | null = null, mode: "signin" | "link" = "signin") {
  const fake = provider === "google" ? google : github;
  fake.next = user;
  const start = await auth.oauthStart(provider, mode, sessionToken);
  return auth.oauthCallback(provider, await consent(start.url), start.cookie, sessionToken, meta());
}

beforeAll(async () => {
  await boot();
  google = await new GoogleFake("google-client-test", "google-secret-test").start();
  github = await new GitHubFake("github-client-test", "github-secret-test").start();
  Object.assign(process.env, {
    GOOGLE_CLIENT_ID: google.clientId, GOOGLE_CLIENT_SECRET: google.clientSecret, GOOGLE_ISSUER_OVERRIDE: google.url,
    GITHUB_CLIENT_ID: github.clientId, GITHUB_CLIENT_SECRET: github.clientSecret, GITHUB_BASE_OVERRIDE: github.url,
  });
  resetEnvForTests();
});
afterAll(async () => {
  for (const k of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_ISSUER_OVERRIDE", "GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "GITHUB_BASE_OVERRIDE"]) delete process.env[k];
  resetEnvForTests();
  await google.stop(); await github.stop();
});

describe("email and password", () => {
  it("registers, stores only an Argon2id hash, requires email verification, then signs in", async () => {
    const email = uniq();
    expect(await auth.register({ email, password: PW, name: "Ada", acceptTerms: true }, meta())).toEqual({ status: "check_email" });
    const row = await owner(async (c) => (await c.query(`SELECT u.email_verified_at, p.hash FROM core."user" u JOIN core.password_credential p ON p.user_id = u.id WHERE u.email = $1`, [email])).rows[0]);
    expect(row.hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(row.hash).not.toContain(PW);
    expect(row.email_verified_at).toBeNull();
    const e = await errOf(auth.login({ email, password: PW }, meta()));
    expect(e?.code).toBe("forbidden");
    expect((e?.details as any)?.reason).toBe("email_unverified");
    const mail = await lastMail(email, "verify_email");
    expect(mail.status).toBe("captured");
    const s = await auth.verifyEmail(tokenFrom(mail.text_body), meta());
    expect(await resolveSession(s.token)).toMatchObject({ email });
    expect(s.onboarded).toBe(false);
    const again = await auth.login({ email, password: PW }, meta());
    expect(again.userId).toBe(s.userId);
    expect(again.token).not.toBe(s.token); // a fresh session per sign-in
  });

  it("verification links are single-use and expire", async () => {
    const email = uniq();
    await auth.register({ email, password: PW, name: "Bo", acceptTerms: true }, meta());
    const raw = tokenFrom((await lastMail(email, "verify_email")).text_body);
    await auth.verifyEmail(raw, meta());
    expect((await errOf(auth.verifyEmail(raw, meta())))?.message).toMatch(/invalid or has expired/);
    const email2 = uniq();
    await auth.register({ email: email2, password: PW, name: "Cy", acceptTerms: true }, meta());
    const raw2 = tokenFrom((await lastMail(email2, "verify_email")).text_body);
    await owner((c) => c.query("UPDATE core.auth_token SET expires_at = now() - interval '1 minute' WHERE email = $1", [email2]));
    expect((await errOf(auth.verifyEmail(raw2, meta())))?.message).toMatch(/invalid or has expired/);
    expect((await errOf(auth.verifyEmail("not-a-real-token-at-all-xxxxxxxx", meta())))?.code).toBe("validation_failed");
  });

  it("does not reveal whether an email is registered", async () => {
    const s = await registered();
    const email = (await resolveSession(s.token))!.email;
    const before = await owner(async (c) => (await c.query(`SELECT count(*)::int n FROM core."user" WHERE email = $1`, [email])).rows[0].n);
    expect(await auth.register({ email, password: PW, name: "Imposter", acceptTerms: true }, meta())).toEqual({ status: "check_email" });
    expect((await lastMail(email)).template).toBe("account_exists");
    expect(await owner(async (c) => (await c.query(`SELECT count(*)::int n FROM core."user" WHERE email = $1`, [email])).rows[0].n)).toBe(before);
    const wrong = await errOf(auth.login({ email, password: "definitely wrong pw" }, meta()));
    const unknown = await errOf(auth.login({ email: uniq("nobody"), password: "definitely wrong pw" }, meta()));
    expect(wrong?.message).toBe(unknown?.message);
    expect(await auth.requestPasswordReset(uniq("ghost"), meta())).toEqual({ status: "check_email" });
  });

  it("enforces the password policy and the terms checkbox", async () => {
    const email = uniq("policy");
    expect((await errOf(auth.register({ email, password: "short", name: "P", acceptTerms: true }, meta())))?.message).toMatch(/at least 10/);
    expect((await errOf(auth.register({ email, password: "password123", name: "P", acceptTerms: true }, meta())))?.message).toMatch(/too common/);
    expect((await errOf(auth.register({ email, password: `${email.split("@")[0]}xyz`, name: "P", acceptTerms: true }, meta())))?.message).toMatch(/email address/);
    expect((await errOf(auth.register({ email, password: PW, name: "P", acceptTerms: false }, meta())))?.message).toMatch(/Terms of Service/);
  });

  it("rate-limits repeated failed sign-ins per email", async () => {
    const email = uniq("brute");
    const ip = { ip: "10.9.9.9", userAgent: "x" };
    let limited = false;
    for (let i = 0; i < 12; i++) {
      const e = await errOf(auth.login({ email, password: `wrong-${i}-password` }, { ...ip, ip: `10.9.9.${i}` }));
      if (e?.code === "rate_limited") { limited = true; break; }
    }
    expect(limited).toBe(true);
  });

  it("resets a password with a single-use link and signs out other sessions", async () => {
    const s1 = await registered();
    const email = (await resolveSession(s1.token))!.email;
    const s2 = await auth.login({ email, password: PW }, meta());
    await auth.requestPasswordReset(email, meta());
    const raw = tokenFrom((await lastMail(email, "reset_password")).text_body);
    const newPw = "a brand new long passphrase";
    const s3 = await auth.resetPassword(raw, newPw, meta());
    expect(await resolveSession(s1.token)).toBeNull();
    expect(await resolveSession(s2.token)).toBeNull();
    expect(await resolveSession(s3.token)).not.toBeNull();
    expect((await errOf(auth.resetPassword(raw, "another long passphrase", meta())))?.message).toMatch(/invalid or has expired/);
    expect((await errOf(auth.login({ email, password: PW }, meta())))?.code).toBe("unauthenticated");
    expect((await auth.login({ email, password: newPw }, meta())).userId).toBe(s1.userId);
    expect((await lastMail(email, "security_notice")).subject).toMatch(/password reset/);
  });

  it("changes the password (current password required) and revokes other sessions", async () => {
    const a = await registered();
    const email = (await resolveSession(a.token))!.email;
    const b = await auth.login({ email, password: PW }, meta());
    expect((await errOf(auth.changePassword(a.token, { current: "not the password!", next: "another strong passphrase" }, meta())))?.code).toBe("unauthenticated");
    await auth.changePassword(a.token, { current: PW, next: "another strong passphrase" }, meta());
    expect(await resolveSession(a.token)).not.toBeNull();
    expect(await resolveSession(b.token)).toBeNull();
  });

  it("lists and revokes sessions, and logout ends a session", async () => {
    const a = await registered();
    const email = (await resolveSession(a.token))!.email;
    const b = await auth.login({ email, password: PW }, meta());
    const list = await auth.listSessions(a.token);
    expect(list.filter((x) => x.current)).toHaveLength(1);
    expect(list.length).toBeGreaterThanOrEqual(2);
    const other = list.find((x) => !x.current)!;
    await auth.revokeSessions(a.token, { id: other.id });
    expect(await resolveSession(b.token)).toBeNull();
    await owner((c) => c.query("UPDATE core.session SET expires_at = now() - interval '1 second' WHERE token_hash = encode(sha256($1::bytea), 'hex')", [a.token]));
    expect(await resolveSession(a.token)).toBeNull(); // expired sessions are refused
  });

  it("changes the email only after the new address confirms, and tells the old one", async () => {
    const a = await registered();
    const old = (await resolveSession(a.token))!.email;
    const next = uniq("new");
    await auth.requestEmailChange(a.token, next, meta());
    expect((await lastMail(old, "security_notice")).text_body).toContain(next);
    await auth.confirmEmailChange(tokenFrom((await lastMail(next, "change_email_confirm")).text_body));
    expect((await resolveSession(a.token))!.email).toBe(next);
  });

  it("sensitive changes need fresh authentication", async () => {
    const a = await registered();
    await owner((c) => c.query("UPDATE core.session SET authenticated_at = now() - interval '1 hour' WHERE token_hash = encode(sha256($1::bytea), 'hex')", [a.token]));
    expect(((await errOf(auth.requestEmailChange(a.token, uniq(), meta())))?.details as any)?.reason).toBe("reauth_required");
    expect((await errOf(auth.reauthenticate(a.token, "wrong password here", meta())))?.code).toBe("unauthenticated");
    await auth.reauthenticate(a.token, PW, meta());
    expect(await auth.requestEmailChange(a.token, uniq(), meta())).toEqual({ status: "check_email" });
  });
});

describe("Google (OpenID Connect)", () => {
  it("first sign-in creates a verified account with a workspace; the next sign-in finds the same user", async () => {
    const sub = randomBytes(6).toString("hex"), email = uniq("g");
    const first = await oauthSignIn("google", { sub, email, email_verified: true, name: "Grace Hopper" });
    expect(first.kind).toBe("signed_in");
    const s = (first as any).session;
    expect(s.created).toBe(true);
    expect(google.requestedScopes.sort()).toEqual(["email", "openid", "profile"]);
    const u = await owner(async (c) => (await c.query(`SELECT email_verified_at FROM core."user" WHERE id = $1`, [s.userId])).rows[0]);
    expect(u.email_verified_at).not.toBeNull();
    const again = await oauthSignIn("google", { sub, email, email_verified: true, name: "Grace Hopper" });
    expect((again as any).session.userId).toBe(s.userId);
    expect((again as any).session.workspaceSlug).toBe(s.workspaceSlug);
  });

  it("rejects a tampered nonce, a forged state, a missing transaction cookie and a cancelled sign-in", async () => {
    google.next = { sub: "n1", email: uniq(), email_verified: true };
    google.tamperNonce = true;
    const st = await auth.oauthStart("google", "signin", null);
    expect(await errOf(auth.oauthCallback("google", await consent(st.url), st.cookie, null, meta()))).not.toBeNull();
    google.tamperNonce = false;
    google.next = { sub: "n2", email: uniq(), email_verified: true };
    const st2 = await auth.oauthStart("google", "signin", null);
    const cb = await consent(st2.url);
    cb.searchParams.set("state", "forged-state-value");
    expect(await errOf(auth.oauthCallback("google", cb, st2.cookie, null, meta()))).not.toBeNull();
    expect((await errOf(auth.oauthCallback("google", cb, undefined, null, meta())))?.message).toMatch(/expired|another browser/);
    const st3 = await auth.oauthStart("google", "signin", null);
    const cancel = new URL(st3.url); const back = new URL(cancel.searchParams.get("redirect_uri")!);
    back.searchParams.set("error", "access_denied"); back.searchParams.set("state", cancel.searchParams.get("state")!);
    expect(((await errOf(auth.oauthCallback("google", back, st3.cookie, null, meta())))?.details as any)?.reason).toBe("cancelled");
  });

  it("never merges into an existing account by matching email", async () => {
    const s = await registered();
    const email = (await resolveSession(s.token))!.email;
    const e = await errOf(oauthSignIn("google", { sub: randomBytes(6).toString("hex"), email, email_verified: true }));
    expect((e?.details as any)?.reason).toBe("account_exists");
    expect(await owner(async (c) => (await c.query("SELECT count(*)::int n FROM core.identity WHERE user_id = $1", [s.userId])).rows[0].n)).toBe(0);
  });

  it("an unverified Google email does not create an account directly", async () => {
    const r = await oauthSignIn("google", { sub: randomBytes(6).toString("hex"), email: uniq(), email_verified: false });
    expect(r.kind).toBe("needs_email");
  });
});

describe("GitHub (OAuth 2.0)", () => {
  it("requests only read:user and user:email", async () => {
    await oauthSignIn("github", { sub: String(Date.now()), name: "Octo", githubEmails: [{ email: uniq("gh"), primary: true, verified: true }] });
    expect(github.requestedScopes.sort()).toEqual(["read:user", "user:email"]);
    expect(github.requestedScopes.join(" ")).not.toMatch(/repo/);
  });

  it("with a private or unverified email, asks for an address and creates the account only after it is confirmed", async () => {
    const sub = String(Date.now() + 1);
    const r = await oauthSignIn("github", { sub, name: "Private Pat", githubEmails: [{ email: "pat@users.noreply.github.com", primary: true, verified: false }] });
    expect(r.kind).toBe("needs_email");
    const email = uniq("pat");
    await auth.oauthSubmitEmail((r as any).pending, email, meta());
    expect(await owner(async (c) => (await c.query("SELECT count(*)::int n FROM core.identity WHERE provider = 'github' AND subject = $1", [sub])).rows[0].n)).toBe(0);
    const s = await auth.confirmOAuthSignup(tokenFrom((await lastMail(email, "oauth_signup_confirm")).text_body), meta());
    const again = await oauthSignIn("github", { sub, name: "Private Pat", githubEmails: [] });
    expect((again as any).session.userId).toBe(s.userId);
  });

  it("an email entered for a GitHub sign-up that already has an account gets a notice, not a link", async () => {
    const owned = await registered();
    const email = (await resolveSession(owned.token))!.email;
    const r = await oauthSignIn("github", { sub: String(Date.now() + 2), githubEmails: [] });
    await auth.oauthSubmitEmail((r as any).pending, email, meta());
    expect((await lastMail(email)).template).toBe("account_exists");
  });
});

describe("account linking and disconnection", () => {
  it("links Google to an email account (fresh session + provider round trip); both reach the same user and workspace", async () => {
    const s = await registered();
    const sub = randomBytes(6).toString("hex");
    const r = await oauthSignIn("google", { sub, email: uniq("other"), email_verified: true }, s.token, "link");
    expect(r.kind).toBe("linked");
    const viaGoogle = await oauthSignIn("google", { sub, email: "ignored@example.com", email_verified: true });
    expect((viaGoogle as any).session.userId).toBe(s.userId);
    expect((viaGoogle as any).session.workspaceSlug).toBe(s.workspaceSlug);
  });

  it("links GitHub to a Google-created account, then refuses to remove the last sign-in method", async () => {
    const g = await oauthSignIn("google", { sub: randomBytes(6).toString("hex"), email: uniq("gg"), email_verified: true });
    const token = (g as any).session.token;
    await oauthSignIn("github", { sub: String(Date.now() + 3), githubEmails: [] }, token, "link");
    await auth.disconnect(token, "google");
    expect((await errOf(auth.disconnect(token, "github")))?.message).toMatch(/Add a password or connect another provider/);
    // Adding a password needs a fresh provider sign-in, then disconnecting GitHub is allowed.
    await auth.changePassword(token, { next: "freshly added passphrase" }, meta());
    await auth.disconnect(token, "github");
  });

  it("refuses to link without a session, with a stale session, or when the identity belongs to someone else", async () => {
    expect((await errOf(auth.oauthStart("google", "link", null)))?.code).toBe("unauthenticated");
    const s = await registered();
    await owner((c) => c.query("UPDATE core.session SET authenticated_at = now() - interval '1 hour' WHERE token_hash = encode(sha256($1::bytea), 'hex')", [s.token]));
    expect(((await errOf(auth.oauthStart("google", "link", s.token)))?.details as any)?.reason).toBe("reauth_required");
    const takenSub = "taken-sub-" + Date.now();
    await oauthSignIn("google", { sub: takenSub, email: uniq(), email_verified: true });
    const fresh = await registered();
    const e = await errOf(oauthSignIn("google", { sub: takenSub, email: uniq(), email_verified: true }, fresh.token, "link"));
    expect(e?.message).toMatch(/already connected to another Aitherly account/);
  });
});

describe("security boundaries", () => {
  it("a new account cannot reach another user's workspace", async () => {
    const victim = await newTenant("starter");
    const s = await registered();
    await expect(resolvePrincipal(s.userId, victim.slug)).rejects.toThrow();
  });

  it("an account deletion request signs out everywhere and blocks sign-in", async () => {
    const s = await registered();
    const email = (await resolveSession(s.token))!.email;
    await auth.requestDeletion(s.token);
    expect(await resolveSession(s.token)).toBeNull();
    expect((await errOf(auth.login({ email, password: PW }, meta())))?.code).toBe("forbidden");
  });

  it("auth tables are invisible to every module role except app_auth", async () => {
    const rows = await owner(async (c) => (await c.query(`SELECT grantee, table_name FROM information_schema.role_table_grants
      WHERE table_schema = 'core' AND table_name IN ('identity','password_credential','auth_token','auth_attempt','email_outbox') AND grantee <> 'app_auth' AND grantee <> 'aitherly_owner'`)).rows);
    expect(rows).toEqual([]);
  });

  it("payments config still validates independently (no auth regressions)", () => {
    expect(paymentConfigIssues({ NODE_ENV: "development", WEB_URL: "http://localhost:3000", PAYMENTS_PROVIDER: "mock", PAYMENTS_LIVE_APPROVED: false, PAYSTACK_MODE: "test", FLUTTERWAVE_MODE: "test" })).toEqual([]);
  });
});
