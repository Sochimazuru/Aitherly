# Render setup: Aitherly staging (worker and site host)

**Status:** prepared, not created. The Blueprint (`render.yaml`) validates against Render's published schema (`https://render.com/schema/render.yaml.json`, fetched 2026-11-13). No Render service has been created and nothing has been deployed.

## What the Blueprint defines

| Service | Render type | Image | Purpose | Database credential |
|---|---|---|---|---|
| `aitherly-worker` | Background Worker (Docker) | `deploy/docker/worker.Dockerfile` | Agent runs, outbox, recovery sweeps, credit expiry, subscription sweep, account email delivery | `app_login` only (`DATABASE_URL`) |
| `aitherly-site-host` | Web Service (Docker) | `deploy/docker/site-host.Dockerfile` | Published landing pages on a separate origin; `GET /health` checks the database | `site_login` only (`SITE_DATABASE_URL`) |

**Settings shared by both services:**
- project `Aitherly`, environment `staging`;
- region `frankfurt`;
- branch `feat/aitherly-production-transition`;
- Docker build context: the repository root (`.`), so the monorepo's shared packages and modules are included;
- `autoDeployTrigger: "off"`;
- graceful shutdown: up to 30 s;
- preview environments off.

**Not in the Blueprint:**
- No Render Postgres: the database is Supabase `aitherly-staging`.
- No custom domains, no production credentials, no Paystack live keys.
- Nothing that touches other services in the workspace (for example PHLife). A Blueprint manages only the resources it defines.

## Before creating the Blueprint

Render deploys every service as soon as a Blueprint is created. The services can only start once their database roles can log in, so do these first:

1. **A3 (pending your confirmation):**
   - run the staging migrations;
   - set the `app_login` and `site_login` passwords in Supabase;
   - store them in your password manager.

   See `INFRASTRUCTURE_AUDIT.md` §15.7.
2. **Collect these values** (paste them only into Render; never into chat or Git):

   | Variable | Service | Value |
   |---|---|---|
   | `DATABASE_URL` | worker | `postgresql://app_login.jbjhkvvuhrxdzegmdeuo:<app_login password>@aws-0-eu-west-1.pooler.supabase.com:5432/postgres` (session pooler; no `sslmode` parameter) |
   | `SITE_DATABASE_URL` | site host | `postgresql://site_login.jbjhkvvuhrxdzegmdeuo:<site_login password>@aws-0-eu-west-1.pooler.supabase.com:5432/postgres` |
   | `DATABASE_SSL_CA` | both | The full PEM text of `deploy/certs/supabase-root-2021-ca.crt` (a public certificate, SHA-256 `80:70:25:AD…:CA:FA`). Paste it with its line breaks. A single line with `\n` escapes also works. |
   | `AITHERLY_LOCAL_KEK` | worker | 32 random bytes, base64 encoded. It must be **identical** to the staging web app's value on Vercel, because the worker decrypts workspace provider keys the web app stored. Generate it once, for example with `openssl rand -base64 32` in your own terminal, and put the same value in both places. |
   | `WEB_URL` | worker | The staging web app's public URL on Vercel, for example `https://aitherly-staging.vercel.app`. |
   | `RESEND_API_KEY` | worker | The Resend API key for the verified sending domain `mail.theaitherly.com`. A secret: only in Render (and Vercel), never in Git. |
   | `EMAIL_FROM` | worker | The sender on the verified domain, for example `Aitherly <no-reply@mail.theaitherly.com>`. It must be a plain address or `Name <address>`, otherwise the worker refuses to start. |


3. **Check the cost.** Both services use the `starter` instance type, a paid plan; background workers have no free plan. Check current prices on Render's pricing page before applying.

## Dashboard steps

1. Open the Render Dashboard, select the workspace that holds the **Aitherly** project, and confirm the GitHub connection can see `Sochimazuru/Aitherly`.
2. Click **New** → **Blueprint**.
3. Choose the repository **Sochimazuru/Aitherly**.
4. Set **Branch** to `feat/aitherly-production-transition`. Leave **Blueprint path** as `render.yaml`.
5. Give the Blueprint a name, for example `aitherly-staging`.
6. Review the plan Render shows before applying:
   - It must list exactly two new services, `aitherly-worker` and `aitherly-site-host`, both in project **Aitherly** and environment **staging**, region Frankfurt.
   - If Render says it will **create a new project or environment**, the names in `render.yaml` (`Aitherly`, `staging`) don't exactly match yours, including capitalisation. Cancel, correct the two names in `render.yaml` to match the dashboard, commit, and start again.
   - It must not list any database or any change to other services.
7. Fill in the prompted secret values from step 2 of the previous section. Render asks only once, at creation. Later Blueprint syncs ignore `sync: false` values, and you then edit them on each service's **Environment** page.
8. Click **Apply**. Render builds both images and starts the first deploy.
9. Verify:
   - `aitherly-site-host` → **Events**: the deploy turns **Live** once `GET /health` returns 200 (`{"ok":true,"database":"ok"}`). A 503 means the site host cannot reach Supabase: check `SITE_DATABASE_URL` and `DATABASE_SSL_CA`.
   - `aitherly-worker` → **Logs** shows `[worker] … ready (concurrency 4, payments: mock)` and no configuration errors.
   - Open `https://aitherly-site-host.onrender.com/health` in a browser (the exact subdomain is shown on the service page).
10. Leave auto-deploy off. Deploy later changes with **Manual Deploy** → **Deploy latest commit** on each service.

## Account email (staging)

The staging worker delivers account email through **Resend**. `render.yaml` sets `EMAIL_PROVIDER=resend` for `aitherly-worker` only; the site host sends no email.

**How it works:**
- The web app (Vercel, also `EMAIL_PROVIDER=resend`) writes each message to `core.email_outbox` as `queued`, in the same transaction as the action that caused it.
- The worker's sweep (every 10 s) sends queued messages through Resend's API with the outbox id as the `Idempotency-Key`.
- Each message is claimed and sent inside its own database transaction (row lock held until the result is recorded), so two workers or overlapping sweeps never send the same message twice.

**Outcomes:**

| Resend response | Result |
|---|---|
| 2xx | `sent`, with the Resend message id stored |
| 408, 429, 5xx, timeout, network error | Stays `queued` with the error recorded; retried on the next sweep with the same idempotency key |
| Any other 4xx (for example an invalid sender) | `failed`, not retried |

**Required on the worker:** `EMAIL_PROVIDER=resend` (set by the Blueprint), `RESEND_API_KEY` and `EMAIL_FROM` (secrets, `sync: false`). With `EMAIL_PROVIDER=resend`, the worker refuses to start without both.

**Existing service:** Render ignores `sync: false` variables when it syncs an existing Blueprint, so values already saved in the worker's Environment page are kept. If the worker still shows `EMAIL_PROVIDER=capture`, a Blueprint sync changes it to `resend`. Changing it by hand on the Environment page is equivalent. Either way the change takes effect on the next deploy.

## Validation performed

| Check | Result |
|---|---|
| Schema validation (JSON Schema 2020-12, Render's published schema) | Valid |
| Negative controls: an invalid region, deploy trigger, runtime, unknown service field and unknown env-var field | All rejected, so the validator is effective |
| No database defined; no secret has a literal value | Confirmed |
| Docker build emulated without Docker: repository copied through `.dockerignore`, the same `.npmrc` edits, `pnpm install --frozen-lockfile --prod --filter "<service>..."` | Succeeds for both services |
| Emulated site host, with **only** `SITE_DATABASE_URL`, `PORT` and `NODE_ENV=production` | Binds `0.0.0.0:$PORT`; `/health` returns 200 with database ok. With an unreachable database, `/health` returns 503. |
| Emulated worker, with `app_login` and the KEK against the test database | Starts, processes jobs and the outbox, and stops cleanly on SIGTERM. A shutdown race found here was fixed. |
| A process missing its required credential | Refuses to start with a clear configuration error |

**Not validated here:** an actual `docker build`, since Docker isn't available on this workstation (BLOCKERS B1). Render builds the images on Apply. Watch the first build log.

## Notes

- **Image size:** about 500 MB of dependencies per image. `geist`, which provides the embedded font, declares Next.js as a peer dependency, and the workspace installs peers automatically. Turning that off needs a lockfile settings change, deferred as an optimisation.
- **Latency:** Supabase staging runs in `eu-west-1` (Ireland), and Render was requested in Frankfurt. Expect roughly 20–30 ms per query round trip. Staging can accept that; for production, consider co-locating the two.
- **Connectivity:** Supabase's direct host is IPv6-only, so Render must use the pooler host `aws-0-eu-west-1.pooler.supabase.com`.
- **Fail-safe TLS:** the processes refuse to start in production against a non-local database without `DATABASE_SSL_CA`.
