# API contracts

Status: PROPOSED, 2026-11-11. Contracts are written as TypeScript types. In the implementation each one becomes a zod schema shared by the server and the client.

## 1. Conventions

* **Base path:** `/api/v1`. Workspace-scoped routes are `/api/v1/w/:workspaceId/...`.
* **Authentication:** a session cookie (httpOnly, `SameSite=Lax`, `Secure`). Server-to-server and the Figma plugin use short-lived personal access tokens (`Authorization: Bearer`), scoped to `design:export` only.
* **Authorization:** every handler calls `authz.can(user, action, resource)` before reading.
* **Errors:** `{ error: { code: string; message: string; details?: unknown } }`. Codes include `unauthenticated`, `forbidden`, `not_found`, `validation_failed`, `insufficient_credits`, `quota_exceeded`, `plan_required`, `rate_limited`, `conflict`, `provider_error`.
* **Idempotency:** every POST that spends credits or starts a run requires an `Idempotency-Key` header and is deduplicated for 24 h.
* **Long work:** returns `202 { runId }`. Progress comes from §3.

## 2. Core

```ts
// Workspaces & members
POST   /api/v1/workspaces                         { name } → Workspace
GET    /api/v1/workspaces                         → Workspace[]
GET    /api/v1/w/:ws/members                      → Member[]
POST   /api/v1/w/:ws/invitations                  { email, role } → Invitation       // can(ws,'members.invite')
PATCH  /api/v1/w/:ws/members/:userId              { role } → Member                  // owner/admin
DELETE /api/v1/w/:ws/members/:userId
POST   /api/v1/w/:ws/projects                     { name } → Project
GET    /api/v1/w/:ws/projects/:id                 → Project

// AI providers (BYOK)
GET    /api/v1/w/:ws/ai/providers                 → { active: ProviderId|'platform', keys: { provider, last4, status, defaultModel, verifiedAt }[] }  // never ciphertext
PUT    /api/v1/w/:ws/ai/providers/:provider       { apiKey, defaultModel? } → { status:'active'|'invalid', error? }  // test call, then store; entitlement 'byok'
PATCH  /api/v1/w/:ws/ai/active                    { provider: ProviderId|'platform' }
DELETE /api/v1/w/:ws/ai/providers/:provider

// Usage & billing
GET    /api/v1/w/:ws/usage?from&to                → { balance, buckets[], quotas[], daily: {day, credits, runs}[] }
GET    /api/v1/w/:ws/usage/ledger?cursor          → LedgerEntry[]
GET    /api/v1/billing/catalog                    → { plans[], topups[], prices: PriceCatalogEntry[] }
POST   /api/v1/w/:ws/billing/checkout             { plan, period } | { topup } → { url }
POST   /api/v1/w/:ws/billing/portal               → { url }
POST   /api/v1/billing/webhooks/:provider         (signature-verified, idempotent; no session)
```

## 3. Runs and threads (Agents / Infrastructure)

```ts
type RunStatus = 'queued'|'running'|'waiting_input'|'waiting_approval'|'succeeded'|'failed'|'cancelled';

POST /api/v1/w/:ws/runs           { agent: string; projectId?: string; threadId?: string; input: unknown }
                                  → 202 { runId, threadId }      // validates input_schema; reserve credits; enqueue
GET  /api/v1/w/:ws/runs/:id       → { id, agent, status, input, output?, error?, cost: {credits, usd}, createdAt, finishedAt? }
GET  /api/v1/w/:ws/runs/:id/events   (text/event-stream; Last-Event-ID supported)
       event: status   data: { status }
       event: log      data: { text, level }
       event: partial  data: { path, delta }          // streamed model text
       event: item     data: { kind, item }           // agent-specific, typed by output_schema
       event: approval data: { approvalId, summary, proposed }
       event: reply    data: { text }
       event: error    data: { code, message }
POST /api/v1/w/:ws/runs/:id/cancel
POST /api/v1/w/:ws/runs/:id/input      { message }          // resumes waiting_input
POST /api/v1/w/:ws/approvals/:id       { decision:'approve'|'reject', edits? }
GET  /api/v1/w/:ws/threads?projectId&cursor   → Thread[]        // list view; invalidated by SSE status
GET  /api/v1/w/:ws/threads/:id                → { thread, messages[], runs[] }
POST /api/v1/w/:ws/threads/:id/messages       { text, mention?: agentKey } → 202 { runId }
```

## 4. Design

```ts
POST  /api/v1/w/:ws/design/spaces                       { projectId, platform } → DesignSpace
GET   /api/v1/w/:ws/design/spaces/:id                   → { space, designSystem, screens: ScreenSummary[] }
POST  /api/v1/w/:ws/design/spaces/:id/generate          { prompt, screens?: string[], references?: string[] } → 202 { runId }   // price: design.generate
POST  /api/v1/w/:ws/design/screens/:id/edit             { instruction, targetAid?: string } → 202 { runId }                 // price: design.edit
GET   /api/v1/w/:ws/design/screens/:id/versions?cursor  → ScreenVersion[]
GET   /api/v1/w/:ws/design/screens/:id/versions/:v      → { html, designSystemVersion }
POST  /api/v1/w/:ws/design/screens/:id/ops              { baseVersionId, ops: EditOp[] } → { versionId } | 409 conflict   // client-side edits; 0 credits
POST  /api/v1/w/:ws/design/screens/:id/restore          { versionId } → { versionId }
PUT   /api/v1/w/:ws/design/systems/:id                  { tokens } → DesignSystem
POST  /api/v1/w/:ws/design/spaces/:id/exports           { format:'figma'|'html'|'png', screenIds? } → { exportId, url }
POST  /api/v1/w/:ws/design/spaces/:id/share             { screenIds, expiresAt? } → { url }   // served by site-host

type EditOp =
  | { op:'text'; aid:string; value:string }
  | { op:'class'; aid:string; value:string }
  | { op:'icon'; aid:string; value:string }
  | { op:'delete'; aid:string }
  | { op:'duplicate'; aid:string }
  | { op:'move'; aid:string; direction:'up'|'down' };
```

The server re-applies `ops` to `baseVersionId` in a headless DOM, sanitises the result and stores a new version. It never stores client-submitted HTML directly (see design-engine §4).

### Design-frame message protocol (`design-frame/1`)

This protocol carries messages between the parent page and the sandboxed frame. Transport is a `MessageChannel` port, transferred once in an init message whose nonce the frame verifies. That replaces `window.postMessage` with a wildcard target.

| Direction | Type | Payload |
|---|---|---|
| parent → frame | `init` | `{ nonce, protocol:'design-frame/1' }` + transferred port |
| parent → frame | `set` | `{ html, designSystem }` |
| parent → frame | `edit-mode` | `{ on: boolean }` |
| parent → frame | `op` | `{ requestId, op: EditOp }` |
| parent → frame | `export` | `{ requestId, format:'layer-tree/1' }` |
| frame → parent | `ready` | `{ nonce }` |
| frame → parent | `rendered` | `{ height, cursor? }` |
| frame → parent | `select` | `{ aid, tag, classes, text?, icon? }` |
| frame → parent | `op-result` | `{ requestId, ok, error? }` |
| frame → parent | `changed` | `{ ops: EditOp[] }`. The **ops**, not HTML; the server re-derives the HTML. |
| frame → parent | `export-result` | `{ requestId, tree: LayerTree }` |

Every message is validated against its zod schema on receipt. Unknown types are dropped and logged.

## 5. Founder Intelligence

```ts
PUT  /api/v1/w/:ws/founder/projects/:projectId/brief    { idea, audience, problem, … } → Brief
POST /api/v1/w/:ws/founder/projects/:projectId/board    → 202 { runId }       // 3 child runs
POST /api/v1/w/:ws/founder/projects/:projectId/competitors → 202 { runId }
POST /api/v1/w/:ws/founder/projects/:projectId/panel    { size: 20|50|100, offerId? } → 202 { runId }  // budget-capped
POST /api/v1/w/:ws/founder/projects/:projectId/pricing  → 202 { runId }
PUT  /api/v1/w/:ws/founder/projects/:projectId/numbers  { spec } → { analysis }  // deterministic, 0 credits
POST /api/v1/w/:ws/founder/projects/:projectId/plan     → 202 { runId }       // verdict computed in code
GET  /api/v1/w/:ws/founder/projects/:projectId          → { brief, artefacts[], verdict? }
```

## 6. Growth (proposed)

```ts
POST /api/v1/w/:ws/growth/campaigns                     { projectId, target } → Campaign
POST /api/v1/w/:ws/growth/campaigns/:id/discover        { area, category, limit } → 202 { runId }   // quota: leads
GET  /api/v1/w/:ws/growth/campaigns/:id/leads?cursor    → Lead[]
POST /api/v1/w/:ws/growth/leads/:id/site                → 202 { runId }                              // quota: sites
POST /api/v1/w/:ws/growth/sites/:id/publish             → { url }                                     // site-host
POST /api/v1/w/:ws/growth/leads/:id/outreach-drafts     { channel } → 202 { runId }
POST /api/v1/w/:ws/growth/outreach-drafts/:id/send      → requires approved approval; logs lawful basis
DELETE /api/v1/w/:ws/growth/leads/:id                   // erasure
```

## 7. Internal service interfaces

These are in-process interfaces only, not HTTP.

```ts
interface Authz { can(user: Principal, action: Action, resource: ResourceRef): Promise<boolean>; assert(...): Promise<void>; }
interface Usage {
  reserve(i: { workspaceId; module; action; estimate?: number; idempotencyKey }): Promise<Reservation>; // throws insufficient_credits
  settle(reservationId: string, actualCredits: number): Promise<void>;
  release(reservationId: string, reason: string): Promise<void>;
}
interface Quota { consume(workspaceId: string, key: 'leads'|'sites'|string, n: number): Promise<void>; }  // throws quota_exceeded
interface Gateway {
  complete(req: { workspaceId; runId?; tier: 'fast'|'standard'|'deep'; messages; tools?; schema?; maxTokens? }): Promise<ModelResult>;
  stream(req: …): AsyncIterable<ModelChunk>;
}
interface Vault { put(workspaceId, provider, secret): Promise<KeyMeta>; use<T>(workspaceId, provider, fn: (secret) => Promise<T>): Promise<T>; revoke(...): Promise<void>; }
interface Runs {
  start(i: { workspaceId; agent; input; projectId?; threadId?; parentRunId?; startedBy; idempotencyKey }): Promise<{ runId }>;
  emit(runId, event: RunEvent): Promise<void>; checkpoint(runId, state): Promise<void>;
  requestApproval(runId, a: ApprovalRequest): Promise<ApprovalDecision>;  // suspends run
  cancel(runId): Promise<void>;
}
interface Render { sanitize(html, profile): SanitizedHtml; buildSrcdoc(html, designSystem, profile): string; publish(artifact): Promise<{ url }>; }
interface Storage { put(key, body, meta): Promise<void>; signedUrl(key, ttl): Promise<string>; }
interface Audit { record(e: AuditEvent): Promise<void>; }
```
