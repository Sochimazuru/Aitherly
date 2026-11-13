/**
 * OAuth providers behind one port. Real adapters use openid-client (OpenID-certified):
 *  - Google: OpenID Connect discovery, authorization code + PKCE S256, state and nonce; the ID
 *    token signature, issuer, audience, expiry and nonce are validated by the library.
 *    Scopes: openid email profile.
 *  - GitHub: OAuth 2.0 authorization code + PKCE S256 and state; profile and verified emails
 *    from the REST API. Scopes: read:user user:email (no repository access).
 * When a provider has no credentials and demo auth is allowed (development/test only), a local
 * test identity provider stands in with the same state/PKCE/nonce checks.
 */
import { createHash, randomBytes } from "node:crypto";
import * as oidc from "openid-client";
import { env, authUrl, testIdentityProviderEnabled } from "@aitherly/config";
import { AppError } from "../errors";
import { seal, unseal } from "./primitives";

export type OAuthProviderId = "google" | "github";
export const PROVIDERS: OAuthProviderId[] = ["google", "github"];
export const PROVIDER_LABEL: Record<OAuthProviderId, string> = { google: "Google", github: "GitHub" };

export interface ExternalIdentity { provider: OAuthProviderId; subject: string; email: string | null; emailVerified: boolean; name: string | null }
export interface AuthChecks { state: string; verifier: string; nonce: string }

export const redirectUri = (p: OAuthProviderId) => `${authUrl()}/api/v1/auth/oauth/${p}/callback`;

interface Adapter {
  readonly kind: "real" | "test";
  authorizationUrl(checks: AuthChecks): Promise<string>;
  /** Exchange the callback for a validated identity. `callbackUrl` is the full request URL. */
  identity(callbackUrl: URL, checks: AuthChecks): Promise<ExternalIdentity>;
}

export function providerStatus(p: OAuthProviderId): "configured" | "test" | "unavailable" {
  const e = env();
  const configured = p === "google" ? !!e.GOOGLE_CLIENT_ID : !!e.GITHUB_CLIENT_ID;
  if (configured) return "configured";
  return testIdentityProviderEnabled(p) ? "test" : "unavailable";
}

export function newChecks(): AuthChecks {
  return { state: oidc.randomState(), verifier: oidc.randomPKCECodeVerifier(), nonce: oidc.randomNonce() };
}

const insecure = (u?: string) => (u && u.startsWith("http://") ? { execute: [oidc.allowInsecureRequests] } : undefined);

// ── Google (OIDC) ────────────────────────────────────────────────────────────────
let googleConfig: Promise<oidc.Configuration> | null = null;
function google(): Adapter {
  const e = env();
  googleConfig ??= oidc.discovery(new URL(e.GOOGLE_ISSUER_OVERRIDE ?? "https://accounts.google.com"), e.GOOGLE_CLIENT_ID!, e.GOOGLE_CLIENT_SECRET!, undefined, insecure(e.GOOGLE_ISSUER_OVERRIDE))
    .catch((err) => { googleConfig = null; throw err; });
  return {
    kind: "real",
    async authorizationUrl(c) {
      return oidc.buildAuthorizationUrl(await googleConfig!, {
        redirect_uri: redirectUri("google"), scope: "openid email profile", state: c.state, nonce: c.nonce,
        code_challenge: await oidc.calculatePKCECodeChallenge(c.verifier), code_challenge_method: "S256", prompt: "select_account",
      }).href;
    },
    async identity(url, c) {
      const tokens = await oidc.authorizationCodeGrant(await googleConfig!, url, { pkceCodeVerifier: c.verifier, expectedState: c.state, expectedNonce: c.nonce, idTokenExpected: true });
      const claims = tokens.claims();
      if (!claims?.sub) throw new AppError("unauthenticated", "Google did not return an identity.");
      return { provider: "google", subject: String(claims.sub), email: typeof claims.email === "string" ? claims.email.toLowerCase() : null,
        emailVerified: claims.email_verified === true, name: typeof claims.name === "string" ? claims.name : null };
    },
  };
}

// ── GitHub (OAuth 2.0) ───────────────────────────────────────────────────────────
function github(): Adapter {
  const e = env();
  const web = e.GITHUB_BASE_OVERRIDE ?? "https://github.com";
  const api = e.GITHUB_BASE_OVERRIDE ? `${e.GITHUB_BASE_OVERRIDE}/api` : "https://api.github.com";
  const config = new oidc.Configuration({ issuer: web, authorization_endpoint: `${web}/login/oauth/authorize`, token_endpoint: `${web}/login/oauth/access_token` },
    e.GITHUB_CLIENT_ID!, { client_secret: e.GITHUB_CLIENT_SECRET!, token_endpoint_auth_method: "client_secret_post" });
  if (e.GITHUB_BASE_OVERRIDE?.startsWith("http://")) oidc.allowInsecureRequests(config);
  const gh = async <T>(token: string, path: string): Promise<T> => {
    const r = await fetch(`${api}${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "Aitherly", "X-GitHub-Api-Version": "2022-11-28" }, signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new AppError("provider_error", `GitHub returned ${r.status}.`);
    return r.json() as Promise<T>;
  };
  return {
    kind: "real",
    async authorizationUrl(c) {
      return oidc.buildAuthorizationUrl(config, {
        redirect_uri: redirectUri("github"), scope: "read:user user:email", state: c.state,
        code_challenge: await oidc.calculatePKCECodeChallenge(c.verifier), code_challenge_method: "S256", allow_signup: "true",
      }).href;
    },
    async identity(url, c) {
      const tokens = await oidc.authorizationCodeGrant(config, url, { pkceCodeVerifier: c.verifier, expectedState: c.state });
      const user = await gh<{ id: number; login: string; name: string | null }>(tokens.access_token, "/user");
      const emails = await gh<{ email: string; primary: boolean; verified: boolean }[]>(tokens.access_token, "/user/emails").catch(() => []);
      const best = emails.find((m) => m.primary && m.verified) ?? emails.find((m) => m.verified);
      return { provider: "github", subject: String(user.id), email: best ? best.email.toLowerCase() : null, emailVerified: !!best, name: user.name || user.login };
    },
  };
}

// ── Local test identity provider (development/test only) ─────────────────────────
export interface TestIdpCode { provider: OAuthProviderId; state: string; challenge: string; nonce: string; identity: Omit<ExternalIdentity, "provider"> }
const s256 = (v: string) => createHash("sha256").update(v).digest("base64url");
function testIdp(p: OAuthProviderId): Adapter {
  return {
    kind: "test",
    async authorizationUrl(c) {
      const q = new URLSearchParams({ state: c.state, nonce: c.nonce, code_challenge: s256(c.verifier), code_challenge_method: "S256", redirect_uri: redirectUri(p) });
      return `${authUrl()}/dev/oauth/${p}?${q}`;
    },
    async identity(url, c) {
      if (url.searchParams.get("state") !== c.state) throw new AppError("unauthenticated", "The sign-in response did not match this browser session.");
      const code = unseal<TestIdpCode>("test-idp-code", url.searchParams.get("code"));
      if (!code || code.provider !== p || code.state !== c.state || code.nonce !== c.nonce || code.challenge !== s256(c.verifier)) {
        throw new AppError("unauthenticated", "The sign-in code is invalid or has expired.");
      }
      return { provider: p, ...code.identity };
    },
  };
}
/** Used by the development-only consent page to mint a code bound to state, nonce and PKCE. */
export function issueTestIdpCode(c: TestIdpCode) {
  if (!testIdentityProviderEnabled(c.provider)) throw new AppError("forbidden", "The test identity provider is not available here.");
  return seal("test-idp-code", c, 120);
}

export function adapter(p: OAuthProviderId): Adapter {
  const s = providerStatus(p);
  if (s === "configured") return p === "google" ? google() : github();
  if (s === "test") return testIdp(p);
  throw new AppError("conflict", `${PROVIDER_LABEL[p]} sign-in is not configured yet.`);
}

export const randomToken = () => randomBytes(24).toString("base64url");
