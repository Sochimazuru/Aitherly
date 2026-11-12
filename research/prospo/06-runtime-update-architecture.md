# Prospo — Runtime update architecture

Phase 2 · 2026-11-11

## Run list (sidebar): CONFIRMED

`Sidebar` in `evidence/pr_0a180ff1bmlan.js` l.770–781:

```js
useEffect(() => {
  if (AGENT_LOCKED) return;
  const refresh = () => listRuns().then(setRuns).catch(() => {});
  refresh();
  window.addEventListener("agent-runs-changed", refresh);
  return () => window.removeEventListener("agent-runs-changed", refresh);
}, []);
```

* The list refreshes **once on mount**, and again on a **browser `CustomEvent` named `agent-runs-changed`**.
* It does not poll, and it has no Supabase channel.
* **No dispatcher in the public chunks:** none of the shipped chunks calls `dispatchEvent` with this name. The only matches are the Next.js runtime and the Sentry SDK. The dispatcher is therefore in the unseen `/agent` page chunk (INFERRED).
* **Practical consequence:** a run that finishes keeps its spinner in the sidebar until something dispatches the event or the shell remounts (INFERRED).

The same sidebar also fetches `GET /api/billing/usage` on every pathname change (l.762–768).

## Live execution view: UNKNOWN

The evidence searched, all bounded to the 23 public Prospo chunks:

| Mechanism | Finding |
|---|---|
| Supabase Realtime (`.channel(`, `postgres_changes`) | The library is bundled, but **no application call site exists** in the public chunks. |
| WebSocket / EventSource / SSE | Only framework or library code |
| `setInterval` / polling | None in application modules |
| `fetch().body.getReader()` streaming | Only in the Next.js runtime (`0d0no3fgw2x37.js`) |
| Custom events | `agent-runs-changed`, used for the list only |
| Query cache (SWR / React Query) | Not present |

* **Candidate mechanisms:**
  1. Polling `loadThread(id)` on an interval, while `status === "running"`.
  2. A Supabase Realtime subscription on `agent_runs` filtered by `id` / `state->>thread`.
  3. Streaming from `/api/agent/runs`.
* **Leading candidate (INFERRED, low confidence):** option 1. `loadThread` returns the whole state each time, and `updated_at` is selected, which is consistent with change detection by polling.
* **Resolution requires either:**
  * (a) the `/agent` route chunk, from an authenticated session or the owners' repository, or
  * (b) a redacted HAR of one run with the WebSocket frames tab included.
* The procedure is in [`../shared/har-capture-protocol.md`](../shared/har-capture-protocol.md).

```mermaid
flowchart LR
  subgraph Confirmed
    M[Sidebar mount] --> LR[listRuns via PostgREST]
    EV[window 'agent-runs-changed'] --> LR
  end
  subgraph Unknown["Live view (unseen /agent chunk)"]
    P1["poll loadThread?"] -.-> DB[(agent_runs)]
    RT1["Realtime channel?"] -.-> DB
    SS1["stream from API?"] -.-> API["/api/agent/runs"]
  end
  LR --> DB
```
