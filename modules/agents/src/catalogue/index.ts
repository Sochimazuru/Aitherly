/**
 * Specialist catalogue: every upstream agency-agents capability (283) plus Aitherly-native roles, as
 * typed, code-defined entries. Each entry is executable: it runs as the generic Specialist agent
 * ("agents.specialist") with its own instructions, model tier and credit estimate, or, where an
 * existing Aitherly agent already does the job, workflows run that agent instead (existingAgent).
 * Attribution: ./THIRD_PARTY_NOTICE.md (MIT).
 */
import data from "./specialists.generated.json";

export type SpecialistTier = "fast" | "standard" | "deep";
export type Relevance = "core" | "supporting" | "optional" | "technical" | "niche";
export type CategoryKey = keyof typeof data.categories;

export interface Specialist {
  id: string;
  name: string;
  category: CategoryKey;
  relevance: Relevance;
  tier: SpecialistTier;
  description: string;
  capabilities: string[];
  workflow: string[];
  instructions: string;
  /** An existing Aitherly agent that performs this role in workflows (upgraded, not duplicated). */
  existingAgent: string | null;
  origin: "upstream" | "aitherly";
  upstream: { name?: string; path?: string; division?: string; derivedFrom?: string[] };
}

export const CATALOGUE_SOURCE = data.source;
export const CATEGORIES = data.categories as Record<CategoryKey, string>;
export const SPECIALIST_CATALOGUE: readonly Specialist[] = data.specialists as Specialist[];
const BY_ID = new Map(SPECIALIST_CATALOGUE.map((s) => [s.id, s]));

export const getSpecialist = (id: string) => BY_ID.get(id);

/** Credits per model call, the same tiers the run engine charges (TIER_CREDITS). */
export const TIER_CREDIT: Record<SpecialistTier, number> = { fast: 1, standard: 2, deep: 4 };
/** One structured deliverable = one model call at the specialist's tier. */
export const specialistCredits = (s: Pick<Specialist, "tier">) => TIER_CREDIT[s.tier];

/**
 * Enabled unless the workspace changed it: core and supporting specialists are on by default;
 * optional, technical and niche ones are available but off until a user enables or adds them.
 */
export const enabledByDefault = (s: Pick<Specialist, "relevance">) => s.relevance === "core" || s.relevance === "supporting";

/** The agent_key a specialist uses in agents.team_member (enable/disable) and hand-offs. */
export const memberKey = (id: string) => `specialist:${id}`;
export const fromMemberKey = (k: string) => (k.startsWith("specialist:") ? k.slice(11) : null);

export function catalogueStats() {
  const byCategory: Record<string, number> = {};
  for (const s of SPECIALIST_CATALOGUE) byCategory[s.category] = (byCategory[s.category] ?? 0) + 1;
  return {
    total: SPECIALIST_CATALOGUE.length,
    upstream: SPECIALIST_CATALOGUE.filter((s) => s.origin === "upstream").length,
    native: SPECIALIST_CATALOGUE.filter((s) => s.origin === "aitherly").length,
    mappedToExisting: SPECIALIST_CATALOGUE.filter((s) => s.existingAgent).length,
    byCategory,
  };
}

/** Lightweight rows for lists (never ship full instructions to the browser lists). */
export function directoryRows() {
  return SPECIALIST_CATALOGUE.map((s) => ({
    id: s.id, name: s.name, category: s.category, categoryLabel: CATEGORIES[s.category], relevance: s.relevance, tier: s.tier,
    credits: specialistCredits(s), description: s.description, capabilities: s.capabilities, workflow: s.workflow,
    existingAgent: s.existingAgent, origin: s.origin, upstreamName: s.upstream.name ?? null, upstreamPath: s.upstream.path ?? null,
    derivedFrom: s.upstream.derivedFrom ?? null, defaultEnabled: enabledByDefault(s),
  }));
}
export type DirectoryRow = ReturnType<typeof directoryRows>[number];
