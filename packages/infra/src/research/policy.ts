/**
 * Agent internet permissions. The policy lives on the agent definition (reviewed code) and is looked
 * up by the agent key of the run record, so a prompt or a request can never change it. Unknown agents
 * and agents without a policy are denied.
 */
import { getAgent } from "../runs/registry";
import type { AgentWebPolicy, ResearchCategory, WebAccessLevel } from "../runs/sdk";

export const NO_WEB_ACCESS: AgentWebPolicy = Object.freeze({
  accessLevel: "none", allowedResearchCategories: [], allowedDomains: [], maxQueriesPerTask: 0, maxResultsPerQuery: 0, maxSourcesPerTask: 0,
}) as AgentWebPolicy;

/** Hard ceilings no policy may exceed, whatever an agent definition says. */
export const WEB_LIMITS = { maxQueriesPerTask: 6, maxResultsPerQuery: 8, maxSourcesPerTask: 5 } as const;

export function webPolicyFor(agentKey: string | null | undefined): AgentWebPolicy {
  const p = agentKey ? getAgent(agentKey)?.webAccess : undefined;
  if (!p || p.accessLevel === "none") return NO_WEB_ACCESS;
  return {
    ...p,
    maxQueriesPerTask: Math.min(Math.max(0, p.maxQueriesPerTask), WEB_LIMITS.maxQueriesPerTask),
    maxResultsPerQuery: Math.min(Math.max(1, p.maxResultsPerQuery), WEB_LIMITS.maxResultsPerQuery),
    maxSourcesPerTask: p.accessLevel === "search_only" ? 0 : Math.min(Math.max(0, p.maxSourcesPerTask), WEB_LIMITS.maxSourcesPerTask),
  };
}

export const canSearch = (l: WebAccessLevel) => l === "search_only" || l === "search_and_fetch" || l === "official_sources_only";
export const canFetch = (l: WebAccessLevel) => l === "search_and_fetch" || l === "official_sources_only";

/** Official, statistical, regulatory and institutional sources. Government TLD patterns plus named institutions. */
const OFFICIAL_SUFFIXES = [".gov", ".gov.uk", ".gov.ng", ".gov.za", ".gov.au", ".gov.in", ".gc.ca", ".gouv.fr", ".gov.gh", ".go.ke", ".europa.eu", ".int", ".mil"];
export const OFFICIAL_DOMAINS = [
  "worldbank.org", "data.worldbank.org", "imf.org", "oecd.org", "un.org", "unctad.org", "wto.org", "ilo.org", "itu.int", "who.int",
  "afdb.org", "census.gov", "bls.gov", "sba.gov", "ons.gov.uk", "nigerianstat.gov.ng", "cbn.gov.ng", "sec.gov.ng", "cac.gov.ng",
  "statssa.gov.za", "knbs.or.ke", "statistics.gov.uk", "eurostat.ec.europa.eu", "ec.europa.eu",
];

export function isOfficialDomain(host: string): boolean {
  const h = host.toLowerCase().replace(/^www\./, "");
  return OFFICIAL_DOMAINS.some((d) => h === d || h.endsWith(`.${d}`)) || OFFICIAL_SUFFIXES.some((s) => h.endsWith(s));
}

/** True when a host is inside the agent's permitted domain set. */
export function domainAllowed(policy: AgentWebPolicy, host: string): boolean {
  const h = host.toLowerCase().replace(/^www\./, "");
  const listed = policy.allowedDomains.some((d) => h === d.toLowerCase() || h.endsWith(`.${d.toLowerCase()}`));
  if (policy.accessLevel === "official_sources_only") return isOfficialDomain(h) || listed;
  return policy.allowedDomains.length === 0 || listed;
}

/** One row per registered agent for the documentation and the admin console. */
export function webAccessMatrix(agents: { key: string; displayName: string; webAccess?: AgentWebPolicy }[]) {
  return agents.map((a) => {
    const p = a.webAccess && a.webAccess.accessLevel !== "none" ? a.webAccess : NO_WEB_ACCESS;
    return { key: a.key, name: a.displayName, accessLevel: p.accessLevel, categories: p.allowedResearchCategories as ResearchCategory[], domains: p.allowedDomains, limits: { queries: p.maxQueriesPerTask, results: p.maxResultsPerQuery, sources: p.maxSourcesPerTask } };
  });
}
