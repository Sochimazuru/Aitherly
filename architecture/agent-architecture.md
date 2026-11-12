# Agent architecture

Status: PROPOSED, 2026-11-11.

* **Run engine:** lives in Aitherly Infrastructure (`packages/infra/runs`).
* **Registry, threads, approvals and orchestration strategies:** live in Aitherly Agents (`modules/agents`).
* **Domain agents and tools:** live in each product module.

## 1. Requirements drawn from the evidence

| Need | Evidence | Requirement |
|---|---|---|
| Single long-running tool agent with stop, nudge and waiting | research `prospo/05`: CONFIRMED client API, INFERRED semantics | Statuses `waiting_input` / `waiting_approval`, cancel, resume |
| Thread with follow-ups | `prospo/05`: root plus children keyed by thread | First-class `thread` and `message`; one run per turn |
| Team channel with routing, `@mention`, hand-offs, tasks, outputs, kickoff | `visionpeek/02` i18n: `team.*`, `tasks.*`, `outputs.*` (UI only; orchestration UNKNOWN) | Router strategy, hand-off strategy, task board as an artefact |
| Fan-out: board ×3, panel ×N in waves | Report 3, CONFIRMED | Child runs with a concurrency cap and budget |
| Per-action credit pricing; refund on failure | `visionpeek/04`: CONFIRMED constants | Reserve, settle and release via `usage` |
| Deterministic computations next to the LLM | Report 3: calculators, computed verdict | Tools may be pure functions with no LLM |
| Prompt-injection exposure from scraped pages | VP-S5, Report 5 security | Tool output marked untrusted; never treated as instructions |

## 2. Core abstractions

```ts
interface AgentDefinition<I, O, S> {
  key: string;                    // 'founder.board_member', 'design.screen_generator', 'growth.lead_scout'
  version: number;
  module: 'agents'|'design'|'founder'|'growth';
  displayName: string;            // user-visible; editable per workspace for team agents
  inputSchema: ZodType<I>; outputSchema: ZodType<O>; stateSchema: ZodType<S>;
  prompt: PromptRef;              // versioned template id, stored in repo, rendered server-side
  tools: string[];                // tool keys this agent may call
  modelTier: 'fast'|'standard'|'deep';
  budget: { maxCredits: number; maxSteps: number; maxChildren?: number; timeoutSec: number };
  approvalPolicy: { requireFor: ToolPermission[] };  // e.g. ['external_message','spend','publish']
  strategy?: 'single'|'fanout'|'router'|'handoff'|'pipeline';
}

interface ToolDefinition<A, R> {
  key: string;                    // 'design.render_screen', 'founder.unit_economics', 'growth.places_search'
  module: string;
  argsSchema: ZodType<A>; resultSchema: ZodType<R>;
  permissions: ToolPermission[];  // 'read_project','write_artifact','network_fetch','external_message','spend','publish'
  price?: { action: string };     // price_catalog entry, if metered
  untrustedOutput: boolean;       // wraps result as data, never instructions
  execute(args: A, ctx: RunContext): Promise<R>;
}

interface RunContext {
  run: { id; workspaceId; projectId?; threadId?; agentKey; attempt };
  principal: { userId; role };    // the user who started the run; tools inherit their permissions
  gateway: Gateway; storage: Storage; emit(e: RunEvent): Promise<void>;
  checkpoint(state): Promise<void>; requestApproval(a): Promise<ApprovalDecision>;
  startChild(agentKey, input): Promise<{ runId }>; awaitChildren(ids): Promise<RunResult[]>;
  signal: AbortSignal;            // cancellation
}
```

## 3. Run lifecycle

```mermaid
stateDiagram-v2
  [*] --> queued: POST /runs (reserve credits)
  queued --> running: worker claims
  running --> waiting_input: agent asks user
  running --> waiting_approval: tool needs approval
  waiting_input --> queued: user replies
  waiting_approval --> queued: approved / rejected
  running --> succeeded: output valid
  running --> failed: error / budget / timeout
  queued --> cancelled
  running --> cancelled: cancel signal
  waiting_input --> cancelled
  waiting_approval --> cancelled
  succeeded --> [*]: settle(actual)
  failed --> [*]: release()
  cancelled --> [*]: settle(used so far)
```

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant API as web /api/v1
  participant AZ as authz + entitlements
  participant BL as usage (ledger)
  participant R as runs
  participant Q as queue
  participant W as worker executor
  participant GW as model gateway
  participant T as tools (module)
  U->>API: POST /runs {agent, input} + Idempotency-Key
  API->>AZ: can(user,'run.start',project) · entitlement(agent)
  API->>BL: reserve(module, action)
  API->>R: insert run(queued) + outbox
  API-->>U: 202 {runId}, then U opens SSE /runs/:id/events
  R->>Q: enqueue(runId)
  W->>Q: claim (lease, heartbeat)
  loop until done / budget
    W->>GW: complete(tier, messages, tools)
    GW-->>W: text / tool_calls + usage_event
    W->>R: emit(partial/log), step row
    alt tool call
      W->>T: execute(args, ctx)  [permission check]
      opt permission requires approval
        W->>R: status waiting_approval + approval row
        R-->>U: SSE approval
        U->>API: POST /approvals/:id approve
        API->>Q: re-enqueue
      end
      T-->>W: result (untrusted → wrapped)
    end
    W->>R: checkpoint(state)
  end
  W->>R: output (validated) · status succeeded
  W->>BL: settle(actual credits)
  R-->>U: SSE status + reply
```

### Execution guarantees

* **Leases:** a run is claimed with a lease of 60 s, renewed by heartbeat. A crashed worker's run is re-queued with `attempt + 1`, and resumes from its last checkpoint.
* **Idempotent tools:** tools with external effects must be idempotent. They receive `idempotencyKey = runId:step:toolCallIndex`.
* **Budget limits:** budgets are enforced before each step. When a limit is exceeded, the run moves to `failed` with code `budget_exceeded`, and partial output is kept.
* **Cancellation:** the abort signal is checked between steps and passed to provider calls.

## 4. Orchestration strategies

| Strategy | Used by | Behaviour |
|---|---|---|
| `single` | General assistant, Growth lead scout | One agent and a tool loop |
| `fanout` | Founder board (3 lenses), buyer panel (N personas) | The parent creates N child runs (`maxConcurrency`, default 10) and awaits them; an aggregator step validates each child's output and drops invalid ones, mirroring the source's "delete invalid answers" rule |
| `router` | Team channel | A cheap `fast`-tier classifier picks one agent per user message (`@mention` overrides it); only the kickoff fans out to the whole team. This matches the source UI copy; the actual routing logic there is UNKNOWN |
| `handoff` | Team suggestions ("{from} → {to}") | An agent output proposes a hand-off, the user approves with one click, and a new run starts in the same thread |
| `pipeline` | Founder plan compile, design "generate screens" | Fixed ordered steps; deterministic tools compute verdicts |

## 5. Tool permissions and approval

| Permission | Default policy |
|---|---|
| `read_project` / `write_artifact` | Allowed within the run's project |
| `network_fetch` | Allowed only through the egress proxy (public IPs, size and time limits); the result is untrusted |
| `spend` (paid API, domain purchase) | **Approval required** |
| `external_message` (email, WhatsApp, SMS) | **Approval required.** Opt-out and lawful basis are checked before sending (Growth) |
| `publish` (site, share link) | Approval required on first publish; later republishes are allowed |

A tool runs with the **starting user's** permissions intersected with the agent's tool list. An agent can never exceed what its user can do.

## 6. Prompt and context management

* **Prompt templates:** versioned files in `modules/<m>/agents/prompts/`, rendered server-side. They are never sent to the client.
* **Context assembly:** the project brief (through `founder.getBrief`), the relevant artefacts, the thread messages (summarised past N tokens), and tool results wrapped in `<untrusted_data>` blocks.
* **Memory:** project artefacts and thread history only. Vector retrieval (`pgvector`) is added when an eval shows the need.

## 7. Observability and evaluation

* **Per-step data:** every step records tokens, cost, latency, model and key source. OpenTelemetry spans go `run → step → model/tool`.
* **Evals:** each agent definition ships an eval set in `evals/<agent-key>/`. CI runs a smoke subset on prompt changes.
* **Honesty rules carried over:** the founder method states that simulated buyers are an upper bound, not real demand. That rule is a non-removable output field, enforced by the agent's output schema.

## 8. [OWNER-DEPENDENT] items

* The source executor model (in-request, background or queue) and its time limits (G-PR-3). This may change the lease and heartbeat defaults.
* The source team-routing logic and the hand-off data model (G-VP-9).
* The source tool catalogue and models (P3, P5, V3). It decides which tools are ported and which are rebuilt.
