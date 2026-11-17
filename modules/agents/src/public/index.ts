/** Agents module public surface. */
export * as agentsService from "../service";
export { agentAgents, agentTools, DEFAULT_TEAM, ensureTeam } from "../agents";
export { registerAgentResponders, SPECIALISTS } from "../mock";
export { SPECIALIST_CATALOGUE, CATEGORIES, CATALOGUE_SOURCE, getSpecialist, specialistCredits, enabledByDefault, memberKey, fromMemberKey, catalogueStats, directoryRows, TIER_CREDIT, type Specialist, type DirectoryRow } from "../catalogue";
export { PRESETS, getPreset, planWorkflow, type WorkflowPlan, type Preset } from "../catalogue/workflows";
export { recommendSpecialists, type Recommendation } from "../catalogue/router";
export { enabledSpecialists } from "../agents";
