/** Agent SDK types (agent-architecture §2, with ADR-021 startableVia). */
import type { ZodType } from "zod";
import type { ModuleRole, Tx } from "@aitherly/db";
import type { RunStatus, WorkspaceRole } from "@aitherly/contracts";

export type ToolPermission = "read_project" | "write_artifact" | "network_fetch" | "external_message" | "spend" | "publish";
export type ModelTier = "fast" | "standard" | "deep";

/**
 * Internet access an agent may use, enforced in code by the run engine and the web research service.
 * An agent without a policy has no internet access. Prompts cannot widen it: the agent's identity
 * comes from the run record, never from model output or a request parameter.
 */
export type WebAccessLevel = "none" | "search_only" | "search_and_fetch" | "official_sources_only";
export type ResearchCategory = "market" | "competitors" | "customer_discussions" | "industry_benchmarks" | "official_statistics" | "regulation";
export interface AgentWebPolicy {
  accessLevel: WebAccessLevel;
  /** What the agent may research; a search must name one of these. */
  allowedResearchCategories: ResearchCategory[];
  /** Domains the agent may search and retrieve, in addition to official sources for official_sources_only. Empty = any public domain. */
  allowedDomains: string[];
  maxQueriesPerTask: number;
  maxResultsPerQuery: number;
  /** Pages the agent may retrieve per run (0 for search-only). */
  maxSourcesPerTask: number;
}
export type Strategy = "single" | "fanout" | "router" | "handoff" | "pipeline";

export interface ToolContext {
  run: RunInfo;
  principal: { userId: string | null; role: WorkspaceRole };
  /** Module-scoped DB access in the run's workspace (fresh transaction). */
  db<T>(role: ModuleRole, fn: (tx: Tx) => Promise<T>): Promise<T>;
  idempotencyKey: string;
  log(text: string): Promise<void>;
}

export interface ToolDefinition<A = any, R = any> {
  key: string;
  module: string;
  title: string;
  description: string;
  argsSchema: ZodType<any, any, any>;
  permissions: ToolPermission[];
  /** Result is third-party content: wrapped as data, never treated as instructions. */
  untrustedOutput?: boolean;
  /** Return false to skip approval (e.g. republish of an already-approved page). */
  needsApproval?(args: A, ctx: ToolContext): Promise<boolean>;
  approvalSummary?(args: A): { summary: string; proposed?: Record<string, unknown> };
  execute(args: A, ctx: ToolContext): Promise<R>;
}

export interface RunInfo {
  id: string;
  workspaceId: string;
  projectId: string | null;
  threadId: string | null;
  parentRunId: string | null;
  agentKey: string;
  attempt: number;
  input: any;
  state: Record<string, any>;
  keySource: "platform" | "byok";
}

export interface ChildResult { runId: string; status: RunStatus; output: any; error: any; input: any }

export interface ModelCall { task: string; input: Record<string, unknown>; tier?: ModelTier; stream?: boolean; label?: string }
export interface ModelResult {
  text: string; data: any; provider: string; model: string; keySource: "platform" | "byok";
  tokensIn: number; tokensOut: number; cacheReadTokens?: number; cacheWriteTokens?: number;
  /** Billed reasoning tokens (included in tokensOut). */
  reasoningTokens?: number;
  /** Provider-reported billed cost in micro-USD (OpenRouter usage.cost); null when not reported. */
  costUsdMicros?: number | null;
  /** The endpoint provider that served the call (e.g. "Google"), when reported. */
  servedProvider?: string | null;
  /** Provider request id, for support tickets. Never the prompt. */
  requestId?: string | null;
  /** true when produced by an offline mock responder (no provider call, no cost). */
  mock: boolean;
}

export interface RunContext<I = any> {
  run: RunInfo & { input: I };
  principal: { userId: string | null; role: WorkspaceRole };
  /** Deterministic, memoised step. Completed steps are replayed from storage on resume. */
  step<T>(name: string, fn: () => Promise<T>, opts?: { kind?: "compute" | "tool" }): Promise<T>;
  model(call: ModelCall): Promise<ModelResult>;
  tool<R = any>(key: string, args: unknown): Promise<R>;
  startChildren(agentKey: string, inputs: unknown[], opts?: { perChildCredits?: number }): Promise<string[]>;
  awaitChildren(ids: string[]): Promise<ChildResult[]>;
  askUser(question: string): Promise<string>;
  log(text: string, level?: "info" | "warn"): Promise<void>;
  item(kind: string, item: unknown): Promise<void>;
  reply(text: string): Promise<void>;
  checkpoint(patch: Record<string, unknown>): Promise<void>;
  markUsable(): Promise<void>;
  db<T>(role: ModuleRole, fn: (tx: Tx) => Promise<T>): Promise<T>;
}

export interface AgentDefinition<I = any, O = any> {
  key: string;
  version: number;
  module: "agents" | "design" | "founder" | "growth";
  displayName: string;
  description: string;
  capabilities: string[];
  strategy: Strategy;
  startableVia: "api" | "module" | "internal";
  inputSchema: ZodType<any, any, any>;
  outputSchema: ZodType<any, any, any>;
  tools: string[];
  modelTier: ModelTier;
  budget: { maxCredits: number; maxSteps: number; maxChildren?: number; timeoutSec: number };
  approvalPolicy: { requireFor: ToolPermission[] };
  /** Internet access policy. Absent means no internet access at all. */
  webAccess?: AgentWebPolicy;
  /** Versioned prompt template text (hashed into runtime.agent_version). */
  prompt: string;
  /** Credits to hold at T1. Defaults to budget.maxCredits. */
  estimateCredits?(input: I): number;
  execute(ctx: RunContext<I>): Promise<O>;
}

/** Thrown inside a run to suspend it (approval, user input or children). */
export class Suspend extends Error {
  constructor(readonly reason: "approval" | "input" | "children", readonly info: Record<string, unknown> = {}) { super(`suspend:${reason}`); }
}
export class BudgetExceeded extends Error { constructor(msg = "The run reached its credit budget") { super(msg); } }
export class RunCancelled extends Error { constructor() { super("cancelled"); } }
export class ApprovalRejected extends Error { constructor(readonly tool: string, readonly note?: string | null) { super(`approval rejected for ${tool}`); } }
export class ProviderError extends Error { constructor(readonly provider: string, msg: string) { super(msg); } }
