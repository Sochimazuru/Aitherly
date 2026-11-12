# Prospo — Agent-run architecture

Phase 2 · 2026-11-11 · Source: `evidence/pr_0a180ff1bmlan.js` (SHA-256 `bb95d46d…7b2a`), Turbopack module `714744`, l.529–617, and the `Sidebar` at l.750–960.

That chunk is the authenticated app shell. It is shipped in the redirect response for `/billing`. The `/agent` page chunk itself was **not** served without a session.

## What the client code proves (CONFIRMED)

| Function (export) | Code | Network / DB |
|---|---|---|
| `startRun(goal, thread?)` (`i`, l.546) | `POST /api/agent/runs` with `{goal, thread}`. Returns `{id}`, or `{error}` with the fallback text "Couldn't start the agent. Please try again." | Server route. Body is JSON. |
| `stopRun(id)` (`s`, l.557) | `POST /api/agent/runs/stop {id}`. Errors are swallowed. | Server route |
| `nudgeRun(id)` (`o`, l.579) | `POST /api/agent/runs/nudge {id}`. Errors are swallowed. | Server route |
| `loadThread(id)` (`l`, l.566) | Two parallel Supabase queries from the **browser**:<br>• `agent_runs.select("id, agent, goal, status, updated_at, state").eq("id", id).maybeSingle()`<br>• the same columns `.eq("state->>thread", id).order("created_at", asc)`<br>Returns `[root, ...children].map(normalise)`. | PostgREST, anon key plus the user's JWT |
| `listRuns()` (`d`, l.588) | `agent_runs.select("id, goal, status").is("state->>thread", null).order("created_at", desc).limit(30)` | PostgREST |
| `normalise(row)` (`n`, l.529) | `{id, updated_at, agent: agent \|\| "bob", goal, status: status \|\| "running", log: state.log ?? [], current: state.current ?? null, items: state.items ?? [], reply: state.reply ?? null, waiting: state.waiting === true}` | — |
| `RUNS_CHANGED` | the string `"agent-runs-changed"` (a window event name) | — |

## Data model

INFERRED from the queries; there is no DDL access.

```mermaid
erDiagram
  AUTH_USERS ||--o{ AGENT_RUNS : "owns (INFERRED, column not selected)"
  AGENT_RUNS ||--o{ AGENT_RUNS : "state.thread = root.id"
  AGENT_RUNS {
    uuid id PK "CONFIRMED (used as thread key)"
    text agent "CONFIRMED, default 'bob' client-side"
    text goal "CONFIRMED (user message)"
    text status "CONFIRMED; 'running' observed in code"
    timestamptz created_at "CONFIRMED (order by)"
    timestamptz updated_at "CONFIRMED"
    jsonb state "CONFIRMED: log[], current, items[], reply, waiting, thread"
    uuid user_id "INFERRED (RLS scope)"
  }
```

* **Thread model (CONFIRMED):** a conversation is a **root run**, where `state.thread` is null, plus **follow-up runs** whose `state.thread` equals the root's id.
  * The structure is flat, not a linked list: every follow-up points at the root.
  * Order comes from `created_at`. There is **no `parent_id` column** in what the client reads.
* **Follow-ups (CONFIRMED):** a follow-up is a new `POST /api/agent/runs {goal: message, thread: rootId}`.
* **Server-side context (INFERRED):** the server presumably rebuilds context by reading earlier runs in the thread (their `goal` and `state.reply`). The server code is not visible, so this is UNKNOWN in detail.
* **Status values:** only `"running"` appears in the client (the spinner in the sidebar). Completed, failed and cancelled values are UNKNOWN; `stopRun` implies a cancelled state.
* **`state.waiting`:** INFERRED to mean the agent paused for user input or approval, with `nudge` to resume or poke it. The exact semantics are UNKNOWN.
* **Tool invocations:** INFERRED to be recorded in `state.log[]` and `state.current`, with results in `state.items[]` (for example leads or sites). The element schemas are UNKNOWN because the `/agent` renderer is unseen.
* **Authorization:** the client queries contain **no `user_id` filter**, so tenant isolation depends entirely on Postgres RLS on `agent_runs` (UNKNOWN; the gap register asks the owners to confirm it).

## Execution sequence

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant UI as /agent page (unseen) + Sidebar
  participant API as Next route /api/agent/runs (Vercel)
  participant W as Executor (UNKNOWN: same function / queue / cron)
  participant DB as Supabase agent_runs
  U->>UI: type goal
  UI->>API: POST {goal, thread:null}
  API->>DB: insert run (status running) [INFERRED]
  API-->>UI: {id}
  UI->>UI: navigate /agent?run=id ; dispatch "agent-runs-changed" [INFERRED]
  UI->>DB: listRuns() (sidebar refresh)
  W->>DB: update state.log/current/items/reply, status [INFERRED]
  UI->>DB: loadThread(id) (mechanism of repeat: UNKNOWN, see 06)
  U->>UI: follow-up message
  UI->>API: POST {goal, thread:rootId}
  U->>UI: Stop
  UI->>API: POST /stop {id}
  U->>UI: (waiting) Continue
  UI->>API: POST /nudge {id}
```
