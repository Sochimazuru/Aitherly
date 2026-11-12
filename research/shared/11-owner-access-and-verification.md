# Owner access request and security verification plan (Phase 3)

2026-11-11.

* **Status:** at the time of writing, no owner access had been granted.
* **What this document does:** it lists what to request and how each high-priority security question will be verified once access arrives.
* **What it does not do:** none of the security questions below has been tested. Everything here is a plan or a classification of existing static evidence.

## Part 1: Access checklist

**General rules for every request:**

* **Read-only access only.** No production write credentials.
* **No passwords and no raw production secrets.** Configuration is requested *sanitized*: secret values replaced by `<set>` / `<unset>`.
* **No customer data.** Schema-only database exports. Where row counts help with sizing, aggregate counts are enough.
* **Repository access:** a read-only collaborator seat, a time-boxed deploy key, or a source archive.

### VisionPeek

| # | Item | Why (gap IDs) | Form |
|---|---|---|---|
| V1 | Full source repository at the deployed commit | all G-VP-* | read-only repo access |
| V2 | Authenticated studio implementation: canvas, editor page, screen list, team view | G-VP-1, G-VP-9 | in V1 |
| V3 | Generation API routes and prompts: generate, edit, AI element edit, paywall, report, team agents, advisor | G-VP-2, G-VP-9 | in V1 |
| V4 | Screen persistence: tables, versioning, undo history, save trigger | G-VP-1 | in V1 + schema |
| V5 | AI provider abstraction and BYOK backend: encryption code, KEK source, key test call, error and log handling | G-VP-5, VP-S7 | in V1 + sanitized env |
| V6 | Credit ledger: debit, refund, monthly reset, plan gates, BYOK bypass, admin "+100 credits" | G-VP-6 | in V1 + schema |
| V7 | Figma plugin (`figma-plugin/` folder) and a sample `.visionpeek.json` produced from test data | G-VP-3, G-VP-4 | repo path + sample file |
| V8 | Reference-site fetcher: URL validation, timeouts, robots handling | G-VP-7, VP-S5 | in V1 |
| V9 | Database engine, ORM, migrations, backups and restore runbook | G-VP-8, Risk #2 | schema-only dump + runbook |
| V10 | Deployment: VPS provisioning, nginx config, process manager, CI, secrets handling | Risk #2 | sanitized configs |
| V11 | Payment-provider (Dodo) webhook handler and `/api/billing/sync` | Risk #6 | in V1 |

### Prospo

| # | Item | Why | Form |
|---|---|---|---|
| P1 | Full source repository at the deployed commit | all G-PR-* | read-only repo access |
| P2 | Authenticated agent interface (`/agent` route): live view, approvals, thread UI | G-PR-1, G-PR-4 | in P1 |
| P3 | Agent execution engine: where it runs, time limits, retries, model, prompts, nudge semantics | G-PR-3 | in P1 + Vercel function config (sanitized) |
| P4 | API routes under `/api/*`, including each route's auth and ownership checks | PR-S1, PR-S5 | in P1 |
| P5 | Tool and integration definitions: Maps/places source, site builder, WhatsApp, email, custom domains | G-PR-7, Risk #4 | in P1 + vendor contract summary |
| P6 | Run persistence: `agent_runs` writes, the status enum, the `state` JSON schema | G-PR-2, G-PR-4 | in P1 + schema |
| P7 | Website management: publish flow, slug assignment, form submission destination, custom domains, `track-open` storage | PR-S2, G-PR-8 | in P1 |
| P8 | **Supabase schema-only dump, with every RLS policy, grant, function and trigger** | PR-S1, PR-S2 (security-critical) | `pg_dump --schema-only` + the policy queries below |
| P9 | Billing and entitlement implementation: Stripe webhooks, plan limits, credit debits, the trial | G-PR-6 | in P1 |
| P10 | Inventory of where the service-role key is used: file list, not the key | PR-S1 | grep output from the owners, or in P1 |

### Shared

| # | Item | Form |
|---|---|---|
| S1 | Schema-only exports of both databases | SQL files |
| S2 | Sanitized environment variable lists for every deployment target | names plus `<set>` / `<unset>` |
| S3 | Third-party service inventory: vendor, purpose, data categories, region, contract or DPA status | table |
| S4 | Deployment architecture: hosts, regions, domains, DNS, CDN, email | diagram or notes |
| S5 | Licences and IP ownership: who owns each codebase, contributor agreements, third-party licences, and the confirmation that the Figma plugin and the prompts are owned | documents |
| S6 | Aggregate business metrics: active users, MRR, generations per day, LLM spend per action type | numbers only |
| S7 | Legal entities and countries of sale (this decides the billing provider and the GDPR controller role) | statement |
| S8 | Two test accounts per product (tenant A and tenant B) with test data only, for the verification tests below | credentials delivered out of band, never stored in the repository |

## Part 2: Priority security questions

Each question below lists its current classification and the read-only verification to run once access exists.

**Severity scale:** the impact if the issue is real.
**Likelihood scale:** a prior estimate from static evidence only.

**Rule:** no item is called a vulnerability until the verification step confirms it.

### Prospo

| ID | Question | Evidence today | Severity if real | Likelihood | Verification (non-destructive) | Recommended action |
|---|---|---|---|---|---|---|
| PQ1 | **`agent_runs` tenant isolation** | CONFIRMED: the browser queries `agent_runs` with no user filter, so isolation must come from RLS | Critical: cross-tenant run history, which can hold business data | Low–Medium. Supabase projects usually enable RLS, but this is unverified. | Run the SQL below. Then, as tenant B, run the exact `listRuns` query and confirm that none of tenant A's runs appear. | Owner confirms the `USING (user_id = auth.uid())` policy. Aitherly: server-side reads only. |
| PQ2 | **`websites` tenant isolation** | OBSERVED: the anon key reads `id, business_name, html_content, user_id, slug` by slug | High if anon can list all rows; Medium if limited to published rows by slug | Medium. Some anon read is required by design. | Policy SQL. Check whether the anon `SELECT` policy constrains anything (`published = true`, a view, or column grants). As anon, run a `select count(*)` against the test project only, never production. | Serve public sites from a server route or a narrow view that excludes `user_id`. |
| PQ3 | RLS on every other table | UNKNOWN | High | Unknown | `select relname, relrowsecurity, relforcerowsecurity from pg_class where relnamespace='public'::regnamespace and relkind='r';` | Enable and force RLS everywhere, with deny by default. |
| PQ4 | Service-role usage | UNKNOWN | High if the service role reaches a client bundle or an unauthenticated route | Low. It was not found in any public chunk (bounded search of 23 chunks). | Repo grep for `SERVICE_ROLE` / `service_role` / `createClient(` with a secret key. Map each use to the route and the auth check before it. | Service role only inside authenticated server code that checks ownership first. |
| PQ5 | API authorization on `/api/agent/runs`, `/stop`, `/nudge` and `/api/billing/*` | UNKNOWN | High: one tenant could stop or drive another's run | Unknown | Code review: each handler must resolve `auth.getUser()` and check `run.user_id`. Test: tenant B posts `/stop {id: A's run}` against **test accounts only** and expects 403/404. | Central `requireOwnership()` helper. |
| PQ6 | Server-side ownership checks on websites and leads mutations | UNKNOWN | High | Unknown | Code review of the update and delete paths | Same as PQ5 |
| PQ7 | Agent tool permissions: outbound messages, domain purchases, scraping | UNKNOWN | High: abuse, legal exposure, cost | Unknown | Read the tool definitions. Check whether any tool sends externally without human approval, and whether per-run spend caps exist. | Approval gate for outbound and paid actions. |

**Policy SQL** (read-only, run by the owners or on a schema-only restore):

```sql
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies where tablename in ('agent_runs','websites') order by tablename, cmd;
select grantee, table_name, privilege_type from information_schema.role_table_grants
where table_name in ('agent_runs','websites') and grantee in ('anon','authenticated');
select column_name, data_type, is_nullable from information_schema.columns where table_name='agent_runs';
```

### VisionPeek

| ID | Question | Evidence today | Severity if real | Likelihood | Verification | Action |
|---|---|---|---|---|---|---|
| VQ1 | Preview-frame isolation | CONFIRMED: `sandbox="allow-scripts"` with no `allow-same-origin`, so the frame has an opaque origin, and the parent checks the message source | (isolation holds) | — | Already established statically. Re-check that the studio page uses the same component and the same sandbox value (V2). | Keep it, and add a CSP inside the frame. |
| VQ2 | Execution environment for generated HTML | CONFIRMED: scripts and network are allowed, there is no CSP, and public share pages render other users' HTML | Medium: visitor tracking or phishing content on share pages, but no access to app cookies | Medium. It depends on whether the generator or a sanitiser strips scripts (UNKNOWN). | Read the generation post-processing (V3) and look for sanitisation such as DOMPurify. Render a test design containing `<script>` in a test account. | Strip scripts from model output, apply a CSP `<meta>` in srcdoc, self-host the libraries. |
| VQ3 | Message protocol validation | CONFIRMED: the frame side has no sender check, and payloads are not validated | Low: cross-screen tampering within one project | Low | The studio page (V2): how many frames share one parent, and what `onChanged` persists | Per-frame `MessageChannel` and schema validation |
| VQ4 | BYOK key protection | UNKNOWN beyond the UI claim of AES-256-GCM | High: leaked user provider keys | Unknown | V5: the KEK must not sit in the same DB as the ciphertext, IVs must be unique, the key must never be returned to the client (only a mask), and no key may appear in logs or error messages. Test by saving a test key and inspecting the API response and server logs. | KMS-held KEK, envelope encryption |
| VQ5 | Model endpoint authorization | UNKNOWN | High: credit theft, or cost abuse with the platform's Gemini key | Unknown | V3: every generation route checks the session, project ownership and the credit reservation *before* calling the model. A rate limit exists (`errors.tooMany`). | Central guard + per-workspace rate limits |
| VQ6 | Credit accounting integrity | INFERRED: there is server-side debit and refund | Medium: double-refund, or debit races allowing negative balances | Unknown | V6: debit in the same transaction as the reservation, an idempotency key per generation, and the refund path guarded. | Ledger with reservations (see `architecture/database-architecture.md`) |
| VQ7 | Reference fetcher (SSRF) | INFERRED from UI copy | High if the fetcher can reach internal addresses | Unknown | V8: does URL validation block private IP ranges, redirects and non-HTTP schemes? | Egress proxy with an allowlist of public addresses |

## Part 3: After verification

* **Research files:** update `09-security-findings.md` with the verified status (Confirmed vulnerability / Not vulnerable / Mitigated), and close the matching rows in `10-evidence-gap-register.md`.
* **Architecture decisions:** re-check each decision marked **[OWNER-DEPENDENT]** in `architecture/architecture-decisions.md`.
