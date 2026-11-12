# Prospo — `AGENT_LOCKED` feature-flag analysis

Phase 2 · 2026-11-11 · no configuration was changed and nothing was toggled.

## Definition

**CONFIRMED.** Turbopack module `15174`:

```js
e.s(["AGENT_LOCKED", 0, false, "HOME_PATH", 0, "/agent"]);
```

* **Where it ships:** the module is in `pr_0a180ff1bmlan.js` l.428 (app shell) and in `pr_0cj_n4029f3zu.js` l.249 (login).
* **It is a compile-time literal.** It is not read from `process.env` at runtime, a cookie, an API or a remote-config service.
* **INFERRED:** it is a constant in a shared source module, for example `lib/flags.ts`. It may have been derived from a `NEXT_PUBLIC_*` env var at build time, but nothing in the bundle shows which.
* **Current value:** `false` in the deployed build. Changing it requires a rebuild and redeploy.

## Every use found in the public chunks

| Location | Effect when `true` |
|---|---|
| `Sidebar` l.771 | Skips `listRuns()` and the `agent-runs-changed` listener, so no `agent_runs` reads happen from the sidebar. |
| `Sidebar` l.793 | Renders the reduced nav: **My sites → `/websites`, Billing, Settings** (l.704–708). The full nav is Agent, Dashboard, Leads, Websites, Prospects, Outreach, Settings and Billing, plus "New chat" and the "Recent" run list. |
| Login `HOME_PATH` l.1209 | Post-login redirect goes to `/agent`. This is **independent** of the flag, so a locked build would still send users to `/agent` unless the `/agent` page itself checks the flag (UNKNOWN). |

## Scope assessment

| Question | Answer | Basis |
|---|---|---|
| Hides UI only? | It hides the sidebar entry points and the run list. | CONFIRMED |
| Prevents agent invocation? | Not in the shell. `startRun` has no flag check. The `/agent` page may check it. | UNKNOWN |
| Disables backend routes? | No evidence either way. The flag lives in a client module; server use would need the server bundle. | UNKNOWN |
| Changes config / deployment? | It is a build-time constant, so it is effectively a deployment variant switch. | INFERRED |
| Changes billing or entitlements? | Not in the billing chunk. The plans and top-ups are unchanged. | CONFIRMED for client code |

**Interpretation (INFERRED):** a kill-switch or "sites-only" product mode, possibly used while the agent was in beta or for a white-label/site-hosting tier. The `/api/agent/*` routes must be checked server-side before anyone relies on this flag as a security control.
