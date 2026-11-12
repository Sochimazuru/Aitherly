# VisionPeek — Model provider (BYOK) and credit architecture

Phase 2 · 2026-11-11 · Sources:

* `evidence/vp_3xts5bca6ozk_.js`: the `AiSettings` component, shipped inside the redirect response for `/ayarlar` (307 → `/giris?next=/ayarlar`).
* `evidence/vp_128mcev69jzsr.js`: pricing and checkout. It is l.1228 for the cost table, and the same module (Turbopack id `84067`) is also in `1gqlfs6d5sbok.js` l.383.
* `evidence/vp_0hk1a3-4bj793.js`: account page.
* The i18n catalogue.

No API key was viewed, submitted or stored.

## Credit constants

CONFIRMED: module `84067`.

| Plan | Monthly credits | Price (USD) monthly / annual |
|---|---|---|
| free | 15 | 0 / 0 |
| pro | 300 | 19 / 190 |
| studio | 1200 | 59 / 590 |

| Action key | Credits | Meaning (INFERRED from i18n) |
|---|---|---|
| `generate` | 3 | new design / screen generation (`studio.costPerGen`) |
| `edit` | 2 | design edit by prompt, and AI element edit (`editor.aiApply`) |
| `paywall` | 2 | paywall strategy (gated: `pro`, `studio`) |
| `report` | 3 | project report (gated: `pro`, `studio`) |
| `agent` | 1 | one agent response in team mode (`team.costHint` "{n} credits per agent response") |
| `consult` | 0 | advisor chat. Free ("Unlimited advisor chat" on the free plan). It still calls a model. |

* **Client-only, 0 credits (CONFIRMED):** text, class, icon, delete, duplicate and reorder edits, and the Figma export.
* **Server-side deduction and refund:** INFERRED from `errors.credits` and `errors.noScreens` ("credits have been refunded"). The ledger implementation is UNKNOWN.
* **Usage chart (CONFIRMED in the account chunk):** it shows daily `{day, credits, count}`, so actions with 0 credits (consult, BYOK) are still counted.

## BYOK workflow

| Step | Evidence | Status |
|---|---|---|
| Entitlement | Settings copy: *"Subscribers can add their own OpenAI, Anthropic, or Gemini keys."* `AiSettings({subscriber, active, keys, providers})` shows a locked "Go Pro" card when `!subscriber`. `errors.subscribersOnly` exists. | UI gate CONFIRMED. The server check is INFERRED from that error string. |
| Submit | `POST /api/settings/ai {provider, apiKey, model: model \|\| providers[p].defaultModel}` | CONFIRMED |
| Validate | Button "Test and save". *"Key verified and saved"* / *"Key could not be verified: {error}"*. INFERRED: the server makes a live test call to the provider. | INFERRED |
| Persist / encrypt | *"Keys are stored encrypted with AES-256-GCM."* | Claimed in the UI only. Implementation, key management and IV handling are UNKNOWN. |
| Retrieve | The server passes `keys` to the component as props. The fields used (probably a mask) are not visible because the page redirects without auth. | UNKNOWN |
| Provider selection | `PATCH /api/settings/ai {aiProvider: "default" \| "openai" \| "anthropic" \| "gemini"}`, then `router.refresh()`. `studio.byok` badge "Your own key: {provider}". | CONFIRMED |
| Model execution | *"no credits deducted"* when an own key is active. `errors.engine` shows the platform key comes from the `GEMINI_API_KEY` env var. | INFERRED |
| Delete | `DELETE /api/settings/ai {provider}` | CONFIRMED |
| Errors | `{error}` from the JSON body is shown, otherwise `common.requestFailed` | CONFIRMED |
| Logging and redaction | — | UNKNOWN |
| Model list per provider | `providers[p].defaultModel`, server-supplied | UNKNOWN values |

## Cost flow

```mermaid
flowchart TD
  U[User action] --> Q{Type}
  Q -->|text/class/icon/delete/dup/reorder| C0[Client-only DOM op · no inference · 0 credits]
  Q -->|Figma export| C0
  Q -->|advisor chat| M0[Model call · 0 credits]
  Q -->|generate 3 / edit 2 / paywall 2 / report 3 / agent 1| ENT{plan gate?}
  ENT -->|paywall/report on free| DENY[subscribersOnly]
  ENT --> PROV{active provider}
  PROV -->|default| GEM[Platform Gemini GEMINI_API_KEY] --> DEBIT[deduct credits]
  PROV -->|openai/anthropic/gemini BYOK| BYOK[decrypt user key → provider] --> NODEBIT[no credit deduction]
  DEBIT --> OK{valid output?}
  OK -->|no| REF[refund]
```

**Open questions:**

* Does BYOK also bypass the plan gates on paywall and report?
* Are BYOK calls rate-limited (`errors.tooMany`)?
* Does the team agent's research step (fetching reference sites) run on the platform or the user's key?
