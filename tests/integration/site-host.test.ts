/**
 * Customer-published sites at <slug>.<SITE_HOST_DOMAIN>: hostname normalisation and validation,
 * reserved names, unknown hosts, tenant resolution and isolation (a tenant's host never serves
 * another tenant's page, whatever the path or forwarded headers say), the base domain, old /p/<slug>
 * links, and the consented sign-up flow on a subdomain.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { request as httpRequest, type Server } from "node:http";
import { randomBytes } from "node:crypto";
import { resetEnvForTests } from "@aitherly/config";
import { artifacts, resolveSiteHost, normaliseHost, publicPageUrl } from "@aitherly/infra";
import { createSiteHost } from "../../apps/site-host/src/server";
import { boot, newTenant, owner, as, type Tenant } from "./helpers";

const DOMAIN = "sites.theaitherly.com";

describe("hostname resolution (pure)", () => {
  it("normalises case, port and a trailing dot, and rejects malformed hosts", () => {
    expect(normaliseHost("Kiln-AB12.Sites.TheAitherly.com:443")).toBe("kiln-ab12.sites.theaitherly.com");
    expect(normaliseHost("kiln-ab12.sites.theaitherly.com.")).toBe("kiln-ab12.sites.theaitherly.com");
    for (const bad of [undefined, "", "[::1]:4100", "a..b.sites.theaitherly.com", "kiln ab.sites.theaitherly.com", "kiln_ab.sites.theaitherly.com", "x".repeat(300)]) expect(normaliseHost(bad as any), String(bad)).toBeNull();
  });
  it("resolves exactly one valid, non-reserved label in front of the domain to a tenant", () => {
    expect(resolveSiteHost("kiln-ab12.sites.theaitherly.com", DOMAIN)).toEqual({ kind: "tenant", slug: "kiln-ab12" });
    expect(resolveSiteHost("sites.theaitherly.com", DOMAIN)).toEqual({ kind: "base" });
    for (const h of [
      "a.b.sites.theaitherly.com",          // nested label
      "evilsites.theaitherly.com",          // suffix trick without a label boundary
      "kiln.sites.theaitherly.com.evil.com",
      "theaitherly.com", "app.theaitherly.com", "example.com",
      "www.sites.theaitherly.com", "api.sites.theaitherly.com", "admin.sites.theaitherly.com", // reserved
      "xn--80ak6aa92e.sites.theaitherly.com", // punycode / double hyphen
      "-kiln.sites.theaitherly.com", "kiln-.sites.theaitherly.com", "ab.sites.theaitherly.com",
    ]) expect(resolveSiteHost(h, DOMAIN), h).toEqual({ kind: "unknown" });
  });
  it("builds the public URL on the page's own subdomain, or the path form without a domain", () => {
    expect(publicPageUrl("kiln-ab12", { domain: DOMAIN, siteHostUrl: "http://localhost:4100" })).toBe("https://kiln-ab12.sites.theaitherly.com/");
    expect(publicPageUrl("kiln-ab12", { domain: null, siteHostUrl: "http://localhost:4100/" })).toBe("http://localhost:4100/p/kiln-ab12");
  });
});

describe("site host with SITE_HOST_DOMAIN", () => {
  let srv: Server, port = 0;
  let A: Tenant, B: Tenant;
  const slugA = `kiln-${randomBytes(3).toString("hex")}`, slugB = `tidewell-${randomBytes(3).toString("hex")}`, draft = `draft-${randomBytes(3).toString("hex")}`;
  const get = (host: string, path: string, extra: Record<string, string> = {}, method = "GET", body?: string) => new Promise<{ status: number; body: string; location?: string }>((resolve, reject) => {
    const req = httpRequest({ host: "127.0.0.1", port, path, method, headers: { host, ...extra, ...(body ? { "content-type": "application/x-www-form-urlencoded", "content-length": Buffer.byteLength(body) } : {}) } }, (res) => {
      let b = ""; res.on("data", (c) => (b += c)); res.on("end", () => resolve({ status: res.statusCode!, body: b, location: res.headers.location }));
    });
    req.on("error", reject); if (body) req.write(body); req.end();
  });
  const publish = async (t: Tenant, slug: string, marker: string, publishIt = true) => as(t, "app_infra", async (tx) => {
    const id = await artifacts.upsertArtifact(tx, { module: "growth", kind: "landing_page", title: marker, slug, projectId: t.projectId, sourceRef: `test:${slug}`, formEnabled: true, userId: t.userId });
    if (publishIt) await artifacts.publishVersion(tx, id, `<!doctype html><title>${marker}</title><p>${marker}</p>`, { kind: "user", id: t.userId });
  });

  beforeAll(async () => {
    await boot();
    process.env.SITE_HOST_DOMAIN = DOMAIN; resetEnvForTests();
    A = await newTenant(); B = await newTenant();
    await publish(A, slugA, "PAGE-OF-TENANT-A");
    await publish(B, slugB, "PAGE-OF-TENANT-B");
    await publish(A, draft, "UNPUBLISHED-DRAFT", false);
    srv = createSiteHost();
    await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
    port = (srv.address() as { port: number }).port;
  });
  afterAll(async () => { delete process.env.SITE_HOST_DOMAIN; resetEnvForTests(); await new Promise((r) => srv.close(r)); });

  it("serves each tenant's page on its own host", async () => {
    const a = await get(`${slugA}.${DOMAIN}`, "/");
    expect(a.status).toBe(200);
    expect(a.body).toContain("PAGE-OF-TENANT-A");
    expect(a.body).not.toContain("PAGE-OF-TENANT-B");
    expect((await get(`${slugB.toUpperCase()}.${DOMAIN}:443`, "/")).body).toContain("PAGE-OF-TENANT-B");
  });

  it("a tenant's host never serves another tenant's page, whatever the path or forwarded headers", async () => {
    expect((await get(`${slugA}.${DOMAIN}`, `/p/${slugB}`)).status).toBe(404);
    expect((await get(`${slugA}.${DOMAIN}`, `/p/${slugB}/thanks`)).status).toBe(404);
    const spoof = await get(`${slugA}.${DOMAIN}`, "/", { "x-forwarded-host": `${slugB}.${DOMAIN}`, forwarded: `host=${slugB}.${DOMAIN}` });
    expect(spoof.body).toContain("PAGE-OF-TENANT-A");
    expect(spoof.body).not.toContain("PAGE-OF-TENANT-B");
    // Its own /p/<slug> alias (the form action in published HTML) works.
    expect((await get(`${slugA}.${DOMAIN}`, `/p/${slugA}`)).body).toContain("PAGE-OF-TENANT-A");
  });

  it("unknown, reserved and unpublished hosts get nothing", async () => {
    for (const h of [`evil.example.com`, `www.${DOMAIN}`, `a.${slugA}.${DOMAIN}`, `nosuchpage-zz.${DOMAIN}`, `${draft}.${DOMAIN}`, "127.0.0.1"]) {
      const r = await get(h, "/");
      expect(r.status, h).toBe(404);
      expect(r.body).not.toMatch(/PAGE-OF-TENANT|UNPUBLISHED-DRAFT/);
    }
  });

  it("the base domain lists nothing and moves old /p/<slug> links to the page's own address", async () => {
    const base = await get(DOMAIN, "/");
    expect(base.status).toBe(200);
    expect(base.body).not.toMatch(new RegExp(`${slugA}|${slugB}`));
    const old = await get(DOMAIN, `/p/${slugA}`);
    expect(old.status).toBe(308);
    expect(old.location).toBe(`https://${slugA}.${DOMAIN}/`);
    expect((await get(DOMAIN, `/p/${slugA}/thanks`)).location).toBe(`https://${slugA}.${DOMAIN}/thanks`);
  });

  it("health answers on any host", async () => {
    const h = await get("render-internal-host", "/health");
    expect(h.status).toBe(200);
    expect(JSON.parse(h.body)).toMatchObject({ ok: true, service: "site-host" });
  });

  it("a consented sign-up on a tenant's host lands on that tenant's waitlist only", async () => {
    const email = `visitor-${randomBytes(3).toString("hex")}@test.example`;
    const r = await get(`${slugA}.${DOMAIN}`, `/p/${slugA}/join`, {}, "POST", new URLSearchParams({ email, consent: "yes", name: "Visitor" }).toString());
    expect(r.status).toBe(303);
    expect(r.location).toBe("/thanks");
    expect((await get(`${slugA}.${DOMAIN}`, "/thanks")).status).toBe(200);
    const rows = await owner(async (c) => (await c.query(
      `SELECT s.workspace_id FROM infra.form_submission s WHERE lower(s.email) = lower($1)`, [email])).rows);
    expect(rows.map((x) => x.workspace_id)).toEqual([A.workspaceId]);
    // Posting another tenant's form through this host is refused.
    expect((await get(`${slugA}.${DOMAIN}`, `/p/${slugB}/join`, {}, "POST", new URLSearchParams({ email, consent: "yes" }).toString())).status).toBe(404);
  });
});
