/**
 * apps/site-host: serves published artifacts on a separate origin (ADR-013).
 * - Connects as site_login; can only EXECUTE infra.resolve_published / infra.submit_form.
 * - Never sets cookies, never runs scripts (CSP without script-src), never lists pages.
 * - Accepts consented opt-ins only; the workspace is derived in the database.
 * - Production: each page is served on its own host, <slug>.<SITE_HOST_DOMAIN>. The Host header
 *   selects the page (validated by resolveSiteHost); on a tenant's host only that tenant's page is
 *   ever served, whatever the path says. Unknown hosts get nothing. Without SITE_HOST_DOMAIN (local
 *   development and tests) pages are served at /p/<slug> on one host.
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { env } from "@aitherly/config";
import { withTx } from "@aitherly/db";
import { resolveSiteHost } from "@aitherly/infra";
import { PUBLIC_CSP, esc } from "@aitherly/infra/render";

const SLUG = /^[a-z0-9][a-z0-9-]{2,62}$/;
const hits = new Map<string, { n: number; at: number }>();

function headers(res: ServerResponse, type = "text/html; charset=utf-8") {
  res.setHeader("Content-Type", type);
  res.setHeader("Content-Security-Policy", PUBLIC_CSP);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
}

function page(title: string, body: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#FBFAF7;color:#1C1B18;font:16px/1.55 system-ui,-apple-system,'Segoe UI',sans-serif}main{max-width:480px;padding:32px}h1{font-size:24px;letter-spacing:-.01em;margin:0 0 8px}p{color:#6B6960;margin:0 0 16px}a{color:#2F6B57}</style></head><body><main>${body}</main></body></html>`;
}

function send(res: ServerResponse, status: number, html: string) {
  headers(res);
  res.statusCode = status;
  res.end(html);
}

async function readBody(req: IncomingMessage, limit = 4096): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => { size += c.length; if (size > limit) { reject(new Error("too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function limited(ip: string) {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.at > 60_000) { hits.set(ip, { n: 1, at: now }); return false; }
  h.n++;
  return h.n > 10;
}

let health: { ok: boolean; at: number } | null = null;
/** Database reachability, cached for 5 s so frequent probes do not load the database. */
async function dbHealthy(): Promise<boolean> {
  if (health && Date.now() - health.at < 5_000) return health.ok;
  let ok = false;
  try {
    ok = await Promise.race([
      withTx({ role: "site_reader", pool: "site" }, async (tx) => !!(await tx.maybe("SELECT 1 AS ok"))),
      new Promise<boolean>((r) => setTimeout(() => r(false), 3_000)),
    ]);
  } catch { ok = false; }
  health = { ok, at: Date.now() };
  return ok;
}

export function createSiteHost() {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://site-host.local");
      const parts = url.pathname.split("/").filter(Boolean);
      if (req.method === "GET" && url.pathname === "/health") {
        // Readiness: the host is only healthy if it can reach its database as site_reader.
        const db = await dbHealthy();
        headers(res, "application/json"); res.setHeader("Cache-Control", "no-store");
        res.statusCode = db ? 200 : 503;
        res.end(JSON.stringify({ ok: db, service: "site-host", database: db ? "ok" : "unreachable" }));
        return;
      }
      const domain = env().SITE_HOST_DOMAIN;
      const notFound = () => send(res, 404, page("Not found", "<h1>Page not found</h1><p>Check the link, or ask the owner to republish it.</p>"));
      let slug: string, rest: string[], self: (p: string) => string;
      if (domain) {
        const h = resolveSiteHost(req.headers.host, domain);
        if (h.kind === "unknown") return send(res, 404, page("Not found", "<h1>Site not found</h1><p>There is no Aitherly page at this address.</p>"));
        if (h.kind === "base") {
          // Old /p/<slug> links move to the page's own address; the base host lists nothing.
          if (req.method === "GET" && parts[0] === "p" && parts[1] && SLUG.test(parts[1]) && parts.length <= 3) {
            res.statusCode = 308; res.setHeader("Location", `https://${parts[1]}.${domain}/${parts[2] === "thanks" ? "thanks" : ""}`); res.end(); return;
          }
          if (req.method === "GET" && url.pathname === "/") return send(res, 200, page("Aitherly pages", `<h1>Aitherly pages</h1><p>Landing pages published from Aitherly workspaces are served at their own address. This host lists no pages.</p>`));
          return notFound();
        }
        slug = h.slug;
        // Published HTML posts to /p/<slug>/join; accept that alias only for this host's own page.
        if (parts[0] === "p") { if (parts[1] !== slug) return notFound(); rest = parts.slice(2); } else rest = parts;
        self = (p) => `/${p}`;
      } else {
        if (req.method === "GET" && url.pathname === "/") {
          return send(res, 200, page("Aitherly pages", `<h1>Aitherly pages</h1><p>Landing pages published from Aitherly workspaces are served here at /p/&lt;page&gt;. This host lists no pages.</p>`));
        }
        if (parts[0] !== "p" || !parts[1] || !SLUG.test(parts[1])) return notFound();
        slug = parts[1]; rest = parts.slice(2);
        self = (p) => `/p/${slug}${p ? `/${p}` : ""}`;
      }
      if (req.method === "GET" && rest.length === 0) {
        const row = await withTx({ role: "site_reader", pool: "site" }, (tx) => tx.maybe<{ body: string; content_type: string }>("SELECT * FROM infra.resolve_published($1)", [slug]));
        if (!row) return send(res, 404, page("Not found", "<h1>Page not found</h1><p>This page is not published.</p>"));
        headers(res, `${row.content_type}; charset=utf-8`);
        res.statusCode = 200;
        res.end(row.body);
        return;
      }
      if (req.method === "GET" && rest[0] === "thanks" && rest.length === 1) {
        return send(res, 200, page("You are on the list", `<h1>You are on the list</h1><p>Thanks for signing up. You can unsubscribe from any email we send.</p><p><a href="${esc(self(""))}">Back to the page</a></p>`));
      }
      if (req.method === "POST" && rest[0] === "join" && rest.length === 1) {
        const ip = req.socket.remoteAddress ?? "?";
        if (limited(ip)) return send(res, 429, page("Slow down", "<h1>Too many attempts</h1><p>Please wait a minute and try again.</p>"));
        if (!String(req.headers["content-type"] ?? "").startsWith("application/x-www-form-urlencoded")) return send(res, 415, page("Unsupported", "<h1>Unsupported request</h1>"));
        const form = new URLSearchParams(await readBody(req));
        if (form.get("company_website")) { res.statusCode = 303; res.setHeader("Location", self("thanks")); res.end(); return; } // honeypot
        const email = (form.get("email") ?? "").trim().slice(0, 200);
        const consent = form.get("consent") === "yes";
        if (!consent) return send(res, 400, page("Consent needed", `<h1>Please tick the consent box</h1><p>We can only add you with your permission.</p><p><a href="${esc(self(""))}#join">Go back</a></p>`));
        const published = await withTx({ role: "site_reader", pool: "site" }, (tx) => tx.maybe<{ version: number }>("SELECT version FROM infra.resolve_published($1)", [slug]));
        if (!published) return send(res, 404, page("Not found", "<h1>Page not found</h1><p>This page is not published.</p>"));
        // The consent record points at the exact immutable page version whose consent statement was shown.
        const ok = await withTx({ role: "site_writer", pool: "site" }, async (tx) =>
          (await tx.one<{ ok: boolean }>("SELECT infra.submit_form($1, $2, $3, true, $4) AS ok",
            [slug, email, (form.get("name") ?? "").slice(0, 120), `Ticked the consent box on ${domain ? `${slug}.${domain}` : `/p/${slug}`} version ${published.version}`])).ok);
        if (!ok) return send(res, 400, page("Check your details", `<h1>That did not work</h1><p>Check the email address and try again.</p><p><a href="${esc(self(""))}#join">Go back</a></p>`));
        res.statusCode = 303;
        res.setHeader("Location", self("thanks"));
        res.end();
        return;
      }
      if (req.method === "GET") return notFound();
      send(res, 405, page("Not allowed", "<h1>Not allowed</h1>"));
    } catch (err) {
      console.error("[site-host]", (err as Error).message);
      if (!res.headersSent) send(res, 500, page("Error", "<h1>Something went wrong</h1><p>Please try again shortly.</p>"));
    }
  });
}
