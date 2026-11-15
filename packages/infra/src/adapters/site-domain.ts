/**
 * Customer-published sites: `<slug>.<SITE_HOST_DOMAIN>` (e.g. kiln-ab12.sites.theaitherly.com).
 *
 * The Host header is the only input that selects a tenant's page, so it is normalised and validated
 * strictly: lowercase, no port, no trailing dot, exactly one label in front of the configured domain,
 * a valid page slug, not a reserved name. Anything else resolves to "unknown" and is served nothing.
 * Forwarded-host headers are never consulted (the platform sets Host; a client cannot pick another
 * tenant through them). Customer-owned custom domains are not supported.
 */
export const PAGE_SLUG = /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/;
/** Labels that never resolve to a customer page, even if such a slug existed. */
export const RESERVED_LABELS = new Set(["www", "app", "api", "admin", "mail", "email", "smtp", "imap", "pop", "mx", "ns", "ns1", "ns2", "ftp", "sites", "site",
  "status", "help", "support", "docs", "blog", "static", "assets", "cdn", "auth", "login", "dashboard", "billing", "dev", "staging", "test", "preview", "localhost", "aitherly"]);

export type SiteHost = { kind: "tenant"; slug: string } | { kind: "base" } | { kind: "unknown" };

export function normaliseHost(raw: string | undefined | null): string | null {
  if (!raw || raw.length > 255) return null;
  let h = raw.trim().toLowerCase();
  if (h.startsWith("[")) return null;                 // IPv6 literals never name a customer site
  h = h.replace(/:\d{1,5}$/, "").replace(/\.$/, "");
  if (!/^[a-z0-9.-]+$/.test(h) || h.includes("..")) return null;
  return h;
}

export function resolveSiteHost(rawHost: string | undefined | null, domain: string): SiteHost {
  const host = normaliseHost(rawHost);
  const d = domain.toLowerCase().replace(/\.$/, "");
  if (!host) return { kind: "unknown" };
  if (host === d) return { kind: "base" };
  if (!host.endsWith(`.${d}`)) return { kind: "unknown" };
  const label = host.slice(0, -(d.length + 1));
  if (label.includes(".") || !PAGE_SLUG.test(label) || RESERVED_LABELS.has(label) || label.includes("--")) return { kind: "unknown" };
  return { kind: "tenant", slug: label };
}

/** The public URL of a published page: its own subdomain when a site domain is configured, else the path form (local). */
export function publicPageUrl(slug: string, opts: { domain?: string | null; siteHostUrl: string }): string {
  if (opts.domain) return `https://${slug}.${opts.domain.replace(/\.$/, "")}/`;
  return `${opts.siteHostUrl.replace(/\/$/, "")}/p/${slug}`;
}
