# Authenticated API inventory: VisionPeek and Prospo

Phase 2 · 2026-11-11.

* **Source:** call sites in the public client chunks, which is **static evidence only**. Nothing was requested against these endpoints.
* **Not run:** Part C (HAR capture), because no owner test accounts were supplied. Every "Response" column is therefore inferred from how the client reads the result.
* **Correlation column:** this is where HAR evidence should be attached later, following the [HAR capture protocol](har-capture-protocol.md).

Legend: **C** = CONFIRMED call site · **I** = INFERRED · **U** = UNKNOWN

## VisionPeek

The server is a self-hosted Next.js 16.4.5 instance behind nginx. Auth uses a custom session through Server Actions; the cookie name is not visible.

| Endpoint | Method | Request | Response (client expectation) | Caller (chunk) | Authz (server) | HAR |
|---|---|---|---|---|---|---|
| `/api/settings/ai` | POST | `{provider, apiKey, model}` | `{}` or `{error}` | `AiSettings`, 3xts5bca6ozk_ | session plus subscriber, I | — |
| `/api/settings/ai` | PATCH | `{aiProvider}` | `{}` or `{error}` | same | session, I | — |
| `/api/settings/ai` | DELETE | `{provider}` | `{}` or `{error}` | same | session, I | — |
| `/api/billing/checkout` | POST | `{plan, period: "monthly"\|"annual"}` | `{url}` → redirect to Dodo | 128mcev69jzsr | session, I | — |
| `/api/billing/change` | POST | `{plan, period}` | `{}` or `{error}` | same | session plus active subscription, I | — |
| `/api/billing/sync` | POST | — | `{plan}` (polled up to 8× after checkout) | 128mcev, 0hk1a3 | session, I | — |
| `/api/billing/portal` | GET | — | `{url}`, I | 0hk1a3 | session, I | — |
| `/api/account/export` | GET (link) | — | file download (data export) | 0hk1a3 | session, I | — |
| `/api/health` | GET | — | `{"ok":true,"db":"up","ms":n}` | public, OBSERVED earlier | none | — |
| Server actions | POST (RSC) | `loginAction`, `registerAction`, `googleAction`, `changePasswordAction`, `updateProfileAction`, `deleteAccountAction`, `setLocaleAction` | RSC | auth and account chunks | action-level, U | — |
| Studio generation / edit / team / advisor / report / paywall / save screen / Figma bundle | U | U | U | **unseen studio chunk** | U | needed |
| Admin (`admin.*` strings: users, plans, "+100 credits") | U | U | U | unseen | role = admin, I | needed |

## Prospo

Hosted on Vercel. Auth is Supabase Auth (email and password, Google OAuth, `/auth/callback`).

| Endpoint / table | Method | Request | Response | Caller | Authz | HAR |
|---|---|---|---|---|---|---|
| `/api/agent/runs` | POST | `{goal, thread}` | `{id}` or `{error}` | `startRun`, 0a180ff1bmlan | session, I. Plan or credit check, U | — |
| `/api/agent/runs/stop` | POST | `{id}` | ignored | `stopRun` | ownership, U | — |
| `/api/agent/runs/nudge` | POST | `{id}` | ignored | `nudgeRun` | ownership, U | — |
| `/api/billing/usage` | GET | `?transactions=1` (optional) | `{plan, plan_status, credits_remaining, leads_used_this_period, websites_created_this_period, transactions[]}` | Sidebar, Billing | session, I | — |
| `/api/stripe/topup` | POST | `{pack: "credits_100"\|"credits_500"\|"leads_1000"}` | `{url}` → Stripe Checkout | Billing, 0pe8p3lo7ch-j | session, I | — |
| `/api/stripe/portal` | POST | — | `{url}` | Billing | session, I | — |
| `/api/track-open` | POST (keepalive) | `{slug, referrer}` | — | public site page, 096m_bapmnu67 | none (public beacon), I | — |
| `agent_runs` (PostgREST) | GET | the select, filters and limit shown in [05](../prospo/05-agent-run-architecture.md) | rows | `loadThread`, `listRuns` | **RLS only**, U | — |
| `websites` (PostgREST) | GET | `select id, business_name, html_content, user_id, slug where slug=…` | one row | public `/sites/[slug]` | **anon RLS**, OBSERVED readable earlier | — |
| Supabase Auth | — | `signInWithPassword`, `signInWithOAuth(google)`, `resend(signup)`, `signOut` | — | login and signup chunks | Supabase | — |
| Leads / Prospects / Outreach / Websites CRUD / Settings / custom domains / WhatsApp | U | U | U | **unseen route chunks** | U | needed |

## Plan constants (CONFIRMED, client-side)

* **Prospo plans:**
  * `starter` $29: 50 credits, 300 leads, 10 sites.
  * `pro` $99: 200 credits, 2,000 leads, 50 sites.
  * `agency` $199: 600 credits, 10k leads, 200 sites. It is defined but not in `SELLABLE_PLANS`.
  * `business` $500: unlimited, encoded as ≥ 1e6.
* **Prospo trial:** 7 days, with 5 credits, 2 leads and 1 site.
* **Prospo top-ups:** 100 credits for $15, 500 credits for $59, 1,000 leads for $19.
* **Prospo edit-cost estimator** (`estimateEditCost`): a client-side regex that classifies an edit as 1 (tweak), 2 (structural) or 3 (major/new section) credits. The server's actual charge is UNKNOWN.
* **VisionPeek:** see [04](../visionpeek/04-model-provider-credits.md).
