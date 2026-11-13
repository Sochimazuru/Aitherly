/**
 * Local contract servers for Google (OpenID Connect) and GitHub (OAuth 2.0), so the real
 * openid-client adapters are exercised end to end: discovery, PKCE S256 verification, state,
 * RS256-signed ID tokens with nonce, GitHub /user and /user/emails. Test use only.
 */
import { createServer, type Server } from "node:http";
import { createHash, createSign, generateKeyPairSync, randomBytes } from "node:crypto";

export interface FakeUser { sub: string; email?: string | null; email_verified?: boolean; name?: string; githubEmails?: { email: string; primary: boolean; verified: boolean }[] }
const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const s256 = (v: string) => createHash("sha256").update(v).digest("base64url");

abstract class Fake {
  url = ""; next: FakeUser | null = null; requestedScopes: string[] = []; tamperNonce = false;
  protected codes = new Map<string, { user: FakeUser; nonce?: string; challenge: string; redirect: string; client: string }>();
  #srv!: Server;
  constructor(readonly clientId: string, readonly clientSecret: string) {}
  abstract handle(method: string, u: URL, body: URLSearchParams, auth: string | undefined): { status: number; json?: unknown; location?: string };
  async start() {
    this.#srv = createServer((req, res) => {
      let raw = ""; req.on("data", (c) => (raw += c));
      req.on("end", () => {
        const u = new URL(req.url!, this.url || "http://x");
        const r = this.handle(req.method!, u, new URLSearchParams(raw), req.headers.authorization);
        if (r.location) { res.writeHead(302, { Location: r.location }); res.end(); return; }
        res.writeHead(r.status, { "Content-Type": "application/json" }); res.end(JSON.stringify(r.json ?? {}));
      });
    });
    await new Promise<void>((r) => this.#srv.listen(0, "127.0.0.1", r));
    this.url = `http://127.0.0.1:${(this.#srv.address() as { port: number }).port}`;
    return this;
  }
  stop() { return new Promise((r) => this.#srv.close(r)); }
  protected authorize(u: URL, extra: Record<string, string> = {}) {
    if (!this.next) return { status: 400, json: { error: "no test user queued" } };
    if (u.searchParams.get("client_id") !== this.clientId) return { status: 400, json: { error: "bad client" } };
    if (u.searchParams.get("code_challenge_method") !== "S256" || !u.searchParams.get("code_challenge")) return { status: 400, json: { error: "pkce required" } };
    this.requestedScopes = (u.searchParams.get("scope") ?? "").split(/\s+/);
    const code = b64u(randomBytes(16));
    this.codes.set(code, { user: this.next, nonce: u.searchParams.get("nonce") ?? undefined, challenge: u.searchParams.get("code_challenge")!, redirect: u.searchParams.get("redirect_uri")!, client: this.clientId });
    this.next = null;
    const back = new URL(u.searchParams.get("redirect_uri")!);
    back.searchParams.set("code", code); back.searchParams.set("state", u.searchParams.get("state") ?? "");
    for (const [k, v] of Object.entries(extra)) back.searchParams.set(k, v);
    return { status: 302, location: back.href };
  }
  protected redeem(body: URLSearchParams, auth: string | undefined) {
    const id = auth?.startsWith("Basic ") ? Buffer.from(auth.slice(6), "base64").toString().split(":").map(decodeURIComponent) : [body.get("client_id"), body.get("client_secret")];
    if (id[0] !== this.clientId || id[1] !== this.clientSecret) return { error: { status: 401, json: { error: "invalid_client" } } };
    const c = this.codes.get(body.get("code") ?? "");
    if (!c) return { error: { status: 400, json: { error: "invalid_grant" } } };
    this.codes.delete(body.get("code")!);
    if (s256(body.get("code_verifier") ?? "") !== c.challenge) return { error: { status: 400, json: { error: "invalid_grant", error_description: "PKCE verification failed" } } };
    if (body.get("redirect_uri") !== c.redirect) return { error: { status: 400, json: { error: "invalid_grant", error_description: "redirect_uri mismatch" } } };
    return { c };
  }
}

export class GoogleFake extends Fake {
  #keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  #kid = b64u(randomBytes(6));
  handle(method: string, u: URL, body: URLSearchParams, auth?: string) {
    if (u.pathname === "/.well-known/openid-configuration") return { status: 200, json: {
      issuer: this.url, authorization_endpoint: `${this.url}/authorize`, token_endpoint: `${this.url}/token`, jwks_uri: `${this.url}/jwks`,
      response_types_supported: ["code"], subject_types_supported: ["public"], id_token_signing_alg_values_supported: ["RS256"],
      code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["client_secret_basic", "client_secret_post"] } };
    if (u.pathname === "/jwks") return { status: 200, json: { keys: [{ ...this.#keys.publicKey.export({ format: "jwk" }), kid: this.#kid, use: "sig", alg: "RS256" }] } };
    if (u.pathname === "/authorize") return this.authorize(u);
    if (u.pathname === "/token" && method === "POST") {
      const r = this.redeem(body, auth); if (r.error) return r.error;
      const c = r.c!, now = Math.floor(Date.now() / 1000);
      const payload = { iss: this.url, aud: this.clientId, sub: c.user.sub, iat: now, exp: now + 600, nonce: this.tamperNonce ? "tampered" : c.nonce,
        ...(c.user.email !== undefined ? { email: c.user.email } : {}), email_verified: c.user.email_verified ?? false, name: c.user.name };
      const head = b64u(JSON.stringify({ alg: "RS256", kid: this.#kid, typ: "JWT" })), body64 = b64u(JSON.stringify(payload));
      const sig = createSign("RSA-SHA256").update(`${head}.${body64}`).sign(this.#keys.privateKey);
      return { status: 200, json: { access_token: b64u(randomBytes(16)), token_type: "Bearer", expires_in: 3600, id_token: `${head}.${body64}.${b64u(sig)}`, scope: "openid email profile" } };
    }
    return { status: 404 };
  }
}

export class GitHubFake extends Fake {
  #tokens = new Map<string, FakeUser>();
  handle(method: string, u: URL, body: URLSearchParams, auth?: string) {
    if (u.pathname === "/login/oauth/authorize") return this.authorize(u);
    if (u.pathname === "/login/oauth/access_token" && method === "POST") {
      const r = this.redeem(body, auth); if (r.error) return r.error;
      const t = b64u(randomBytes(16)); this.#tokens.set(t, r.c!.user);
      return { status: 200, json: { access_token: t, token_type: "bearer", scope: this.requestedScopes.join(",") } };
    }
    const user = this.#tokens.get((auth ?? "").replace(/^Bearer /, ""));
    if (u.pathname === "/api/user") return user ? { status: 200, json: { id: Number(user.sub), login: `gh${user.sub}`, name: user.name ?? null } } : { status: 401 };
    if (u.pathname === "/api/user/emails") return user ? { status: 200, json: user.githubEmails ?? [] } : { status: 401 };
    return { status: 404 };
  }
}

/** Follow the authorization URL like a browser that consents, returning the callback URL. */
export async function consent(authorizationUrl: string): Promise<URL> {
  const r = await fetch(authorizationUrl, { redirect: "manual" });
  const loc = r.headers.get("location");
  if (!loc) throw new Error(`authorize did not redirect (${r.status}): ${await r.text()}`);
  return new URL(loc);
}
