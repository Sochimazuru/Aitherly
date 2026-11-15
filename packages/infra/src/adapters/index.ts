/**
 * External-service ports with local mock adapters. None of these performs network I/O.
 * Real adapters are added later behind the same interfaces (owner-dependent decisions).
 */

/** Email. The mock never sends: it records what would have been sent (subject only) in the log. */
export interface EmailProvider { readonly id: string; send(m: { to: string; subject: string; text: string }): Promise<{ delivered: false; reason: string }> }
export const mockEmail: EmailProvider = {
  id: "mock-email",
  async send(m) {
    const masked = m.to.replace(/^(.).*(@.*)$/, "$1***$2");
    console.log(`[mock-email] not sent (local mode): to=${masked} subject="${m.subject}"`);
    return { delivered: false, reason: "Local development: email delivery is disabled" };
  },
};

/** External business data (lead sources). Not part of this release: the adapter refuses. */
export interface BusinessDataProvider { readonly id: string; search(q: unknown): Promise<never> }
export const disabledBusinessData: BusinessDataProvider = {
  id: "disabled",
  async search() { throw new Error("Third-party business data collection is not part of this release (Growth decision, Option B)."); },
};

/** Hosting and domains. Local only: pages are served by apps/site-host. */
export interface HostingProvider { readonly id: string; publicUrl(slug: string): string; customDomainsSupported: boolean }
export { resolveSiteHost, normaliseHost, publicPageUrl, PAGE_SLUG, RESERVED_LABELS, type SiteHost } from "./site-domain";
import { publicPageUrl } from "./site-domain";
/** Published pages: `<slug>.<siteDomain>` when a site domain is configured, else `<siteHostUrl>/p/<slug>` (local). */
export function localHosting(siteHostUrl: string, siteDomain?: string | null): HostingProvider {
  return { id: "local-site-host", customDomainsSupported: false, publicUrl: (slug) => publicPageUrl(slug, { domain: siteDomain, siteHostUrl }) };
}
