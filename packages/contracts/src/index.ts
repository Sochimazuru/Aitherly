/** Shared zod contracts between the browser, the API and the worker (api-contracts.md). */
import { z } from "zod";

// ── Errors ─────────────────────────────────────────────────────────────────────
export const ErrorCode = z.enum([
  "unauthenticated", "forbidden", "not_found", "validation_failed", "insufficient_credits",
  "quota_exceeded", "plan_required", "rate_limited", "conflict", "provider_error", "bad_origin", "internal",
]);
export type ErrorCode = z.infer<typeof ErrorCode>;
export interface ApiError { error: { code: ErrorCode; message: string; details?: unknown } }

// ── Roles and runs ─────────────────────────────────────────────────────────────
export const WorkspaceRole = z.enum(["owner", "admin", "member", "viewer"]);
export type WorkspaceRole = z.infer<typeof WorkspaceRole>;

export const RunStatus = z.enum(["queued", "running", "waiting_input", "waiting_approval", "succeeded", "failed", "cancelled"]);
export type RunStatus = z.infer<typeof RunStatus>;
export const TERMINAL: readonly RunStatus[] = ["succeeded", "failed", "cancelled"];
export const isTerminal = (s: RunStatus) => TERMINAL.includes(s);

export const RunEventType = z.enum(["status", "log", "partial", "item", "approval", "reply", "error", "step"]);
export type RunEventType = z.infer<typeof RunEventType>;

export const Provenance = z.enum(["verified", "assumption", "simulated", "ai_generated", "calculated"]);
export type Provenance = z.infer<typeof Provenance>;

export const StartRunBody = z.object({
  agent: z.string().min(3).max(80),
  projectId: z.string().uuid().optional(),
  threadId: z.string().uuid().optional(),
  input: z.record(z.unknown()).default({}),
});

export const ApprovalDecisionBody = z.object({
  decision: z.enum(["approve", "reject"]),
  note: z.string().max(500).optional(),
});

export const ThreadMessageBody = z.object({
  text: z.string().min(1).max(4000),
  mention: z.string().max(80).optional(),
});

// ── Core ───────────────────────────────────────────────────────────────────────
export const ProjectCreateBody = z.object({
  name: z.string().trim().min(1).max(80),
  tagline: z.string().trim().max(160).default(""),
});

export const BriefBody = z.object({
  problem: z.string().trim().max(2000).default(""),
  customer: z.string().trim().max(2000).default(""),
  solution: z.string().trim().max(2000).default(""),
  market: z.string().trim().max(2000).default(""),
  business_model: z.string().trim().max(2000).default(""),
  differentiation: z.string().trim().max(2000).default(""),
});
export type Brief = z.infer<typeof BriefBody>;

export const ProviderId = z.enum(["openai", "anthropic", "gemini", "openrouter"]);
export type ProviderId = z.infer<typeof ProviderId>;
export const ProviderKeyBody = z.object({
  apiKey: z.string().trim().min(12).max(300),
  defaultModel: z.string().trim().min(2).max(80).optional(),
});
export const ActiveProviderBody = z.object({ provider: z.union([ProviderId, z.literal("platform")]) });

export const MemberRoleBody = z.object({ role: z.enum(["admin", "member", "viewer"]) });
export const InvitationBody = z.object({ email: z.string().email().max(200), role: z.enum(["admin", "member", "viewer"]) });
export const WorkspaceSettingsBody = z.object({ name: z.string().trim().min(1).max(80) });
export const ProfileBody = z.object({ displayName: z.string().trim().min(1).max(80), title: z.string().trim().max(80).default("") });
/** acceptTerms: the buyer ticked the Terms (incl. billing and refund terms) at checkout; recorded as consent. */
/** fxRateId: the exchange-rate row the buyer was shown in the quote (required when collection is not in USD). */
export const CheckoutBody = z.union([
  z.object({ plan: z.string().min(2).max(40), acceptTerms: z.literal(true, { errorMap: () => ({ message: "Please accept the Terms of Service, including the billing and refund terms." }) }), fxRateId: z.string().regex(/^\d{1,18}$/).optional() }),
  z.object({ topup: z.string().min(2).max(40), acceptTerms: z.literal(true, { errorMap: () => ({ message: "Please accept the Terms of Service, including the billing and refund terms." }) }), fxRateId: z.string().regex(/^\d{1,18}$/).optional() }),
]);

// ── Design: EditOp and the design-frame/1 protocol ─────────────────────────────
export const Aid = z.string().regex(/^[a-z0-9]{6,16}$/, "invalid element id");

export const StyleProp = z.enum([
  "color", "background-color", "font-size", "font-weight", "text-align", "padding", "margin",
  "border-radius", "gap", "letter-spacing", "line-height", "border-color", "border-width", "width", "max-width",
]);
export type StyleProp = z.infer<typeof StyleProp>;

export const InsertKind = z.enum(["heading", "paragraph", "button", "divider", "image", "card"]);

export const EditOp = z.discriminatedUnion("op", [
  z.object({ op: z.literal("text"), aid: Aid, value: z.string().max(2000) }),
  z.object({ op: z.literal("style"), aid: Aid, prop: StyleProp, value: z.string().max(80) }),
  z.object({ op: z.literal("class"), aid: Aid, value: z.string().max(300) }),
  z.object({ op: z.literal("icon"), aid: Aid, value: z.string().regex(/^[a-z0-9-]{2,40}$/) }),
  z.object({ op: z.literal("delete"), aid: Aid }),
  z.object({ op: z.literal("duplicate"), aid: Aid, newAid: Aid }),
  z.object({ op: z.literal("move"), aid: Aid, direction: z.enum(["up", "down"]) }),
  z.object({ op: z.literal("insert"), after: Aid, kind: InsertKind, newAid: Aid }),
]);
export type EditOp = z.infer<typeof EditOp>;

export const OpsBody = z.object({ baseVersionId: z.string().uuid(), ops: z.array(EditOp).min(1).max(200) });

export const DesignTokens = z.object({
  colors: z.object({
    background: z.string(), surface: z.string(), text: z.string(), muted: z.string(),
    primary: z.string(), primaryText: z.string(), accent: z.string(), border: z.string(),
  }),
  fonts: z.object({ heading: z.string(), body: z.string() }),
  radius: z.number().int().min(0).max(32),
  spacing: z.number().int().min(2).max(12),
});
export type DesignTokens = z.infer<typeof DesignTokens>;
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const DesignTokensBody = DesignTokens.extend({
  colors: z.object({
    background: hex, surface: hex, text: hex, muted: hex, primary: hex, primaryText: hex, accent: hex, border: hex,
  }),
  fonts: z.object({ heading: z.enum(["Geist", "Manrope", "Georgia", "System"]), body: z.enum(["Geist", "Manrope", "Georgia", "System"]) }),
});

export interface LayerNode {
  type: "FRAME" | "TEXT" | "IMAGE" | "SVG";
  name: string;
  aid?: string;
  x: number; y: number; width: number; height: number;
  fills?: { type: "SOLID"; color: { r: number; g: number; b: number; a: number } }[];
  strokes?: { color: { r: number; g: number; b: number; a: number }; weight: number }[];
  radius?: number;
  text?: { characters: string; fontFamily: string; fontSize: number; fontWeight: number; lineHeight: number; align: string; color: { r: number; g: number; b: number; a: number } };
  layout?: { mode: "HORIZONTAL" | "VERTICAL" | "NONE"; gap: number; padding: [number, number, number, number] };
  svg?: string;
  children?: LayerNode[];
}

/** parent → frame */
export const FrameInbound = z.discriminatedUnion("type", [
  z.object({ type: z.literal("set"), html: z.string().max(400_000), css: z.string().max(100_000) }),
  z.object({ type: z.literal("edit-mode"), on: z.boolean() }),
  z.object({ type: z.literal("select"), aid: Aid.nullable() }),
  z.object({ type: z.literal("export"), requestId: z.string().max(40), format: z.literal("layer-tree/1") }),
  z.object({ type: z.literal("viewport"), width: z.number().int().min(280).max(2400) }),
]);
export type FrameInbound = z.infer<typeof FrameInbound>;

/** frame → parent */
export const FrameOutbound = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready"), nonce: z.string().max(64) }),
  z.object({ type: z.literal("rendered"), height: z.number() }),
  z.object({
    type: z.literal("select"),
    aid: Aid.nullable(),
    tag: z.string().max(20).optional(),
    text: z.string().max(2000).optional(),
    editableText: z.boolean().optional(),
    styles: z.record(z.string().max(120)).optional(),
    rect: z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }).optional(),
  }),
  z.object({ type: z.literal("text-commit"), aid: Aid, value: z.string().max(2000) }),
  z.object({ type: z.literal("export-result"), requestId: z.string().max(40), tree: z.any() }),
  z.object({ type: z.literal("hover"), aid: Aid.nullable() }),
]);
export type FrameOutbound = z.infer<typeof FrameOutbound>;

// ── Founder ────────────────────────────────────────────────────────────────────
const CostItem = z.object({ label: z.string().trim().min(1).max(80), cost: z.coerce.number().min(0).max(1e9) });
export const NumbersSpec = z.object({
  business: z.string().max(120).default(""),
  unit: z.string().trim().min(1).max(40),
  price: z.coerce.number().positive().max(1e7),
  variable: z.array(CostItem).max(30).default([]),
  fixed_monthly: z.array(CostItem).max(30).default([]),
  startup: z.array(CostItem).max(30).default([]),
  days_per_month: z.coerce.number().min(1).max(31).default(30),
  capacity_per_day: z.coerce.number().positive().max(1e7).nullable().optional(),
  plan_per_day: z.coerce.number().min(0).max(1e7).optional(),
  ramp_per_day: z.array(z.coerce.number().min(0).max(1e7)).length(12).optional(),
});
export type NumbersSpec = z.infer<typeof NumbersSpec>;

export const AssumptionBody = z.object({
  category: z.enum(["customer", "problem", "demand", "pricing", "channel", "cost", "competition"]),
  statement: z.string().trim().min(3).max(400),
  provenance: z.enum(["verified", "assumption"]).default("assumption"),
  evidence: z.string().trim().max(600).default(""),
  confidence: z.coerce.number().int().min(0).max(100).default(50),
});

export const PlanSection = z.object({
  key: z.string().max(40),
  heading: z.string().max(120),
  body: z.string().max(20_000),
  provenance: Provenance,
});
export type PlanSection = z.infer<typeof PlanSection>;
export const PlanEditBody = z.object({ baseVersion: z.number().int().min(1), sections: z.array(PlanSection).min(1).max(30), note: z.string().max(200).default("") });

// ── Growth ─────────────────────────────────────────────────────────────────────
export const LandingContent = z.object({
  headline: z.string().trim().min(3).max(120),
  subheadline: z.string().trim().max(300),
  cta: z.string().trim().min(2).max(40),
  proof: z.string().trim().max(160).default(""),
  benefits: z.array(z.object({ title: z.string().trim().min(2).max(80), body: z.string().trim().max(240) })).min(1).max(5),
  steps: z.array(z.string().trim().min(2).max(160)).max(4).default([]),
  faq: z.array(z.object({ q: z.string().trim().min(3).max(160), a: z.string().trim().max(500) })).max(8).default([]),
  consentText: z.string().trim().min(20).max(400),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#1F5C4A"),
});
export type LandingContent = z.infer<typeof LandingContent>;

export const LandingCreateBody = z.object({ projectId: z.string().uuid(), title: z.string().trim().min(2).max(80) });
export const OutreachCreateBody = z.object({
  projectId: z.string().uuid(),
  audience: z.string().trim().min(3).max(200),
  channel: z.enum(["email", "linkedin", "community", "other"]),
  count: z.coerce.number().int().min(1).max(5).default(3),
});
export const OutreachEditBody = z.object({
  subject: z.string().max(200).default(""),
  body: z.string().trim().min(1).max(5000),
  status: z.enum(["draft", "ready"]).default("draft"),
});
