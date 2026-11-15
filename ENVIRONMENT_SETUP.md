# Environment variables by environment and service

**Rules:**
- Names only here; values live in the secret managers.
- Never put database passwords, owner connection strings, keys or tokens in `.env`, Git, logs or chat.
- Test and live payment keys never share an environment.

**Legend:** ✔ required · ○ optional or later · — must not be set

| Variable | Local (`.env`) | Vercel web (Preview = staging) | Render worker (staging) | Render site host (staging) | Migration (one-off) |
|---|---|---|---|---|---|
| `NODE_ENV` | development | (set by Vercel) | `production` | `production` | `production` |
| `AITHERLY_ENV` | `local` (default) | `staging` | `staging` | `staging` | — |
| `AITHERLY_PROCESS` | `web` (default) | `web` | `worker` | `site-host` | `migrate` |
| `AITHERLY_PROVIDER_MODE` | `mock` | `mock` | `mock` | `mock` | `mock` |
| `AITHERLY_DEMO_AUTH` | `true` | `false` | `false` | — | `false` |
| `DATABASE_URL` | local `app_login` | ✔ `app_login`, transaction pooler 6543 | ✔ `app_login`, session pooler 5432 | — | placeholder, no password |
| `SITE_DATABASE_URL` | local `site_login` | — | — | ✔ `site_login`, session pooler 5432 | — |
| `DATABASE_OWNER_URL` | local superuser | — | — | — | ✔ supplied only to the one-off command (`scripts/supabase-staging-a3.mjs` builds it in memory) |
| `DATABASE_SSL_CA` / `DATABASE_SSL_CA_FILE` | — | ✔ CA PEM | ✔ CA PEM | ✔ CA PEM | ✔ file |
| `DATABASE_POOL_MAX` | 24 (default) | `3` | `10` | — | — |
| `SITE_DATABASE_POOL_MAX` | 6 (default) | — | — | `5` | — |
| `AITHERLY_LOCAL_KEK` | ✔ local | ✔ **same value as the worker** | ✔ **same value as web** | — | — |
| `AUTH_SECRET` | ○ (derived locally) | ✔ | — | — | — |
| `WEB_URL` / `AUTH_URL` | `http://localhost:3000` | ✔ staging branch URL | ✔ `WEB_URL` = staging branch URL | — | — |
| `SITE_HOST_URL` | `http://localhost:4100` | ○ Render site-host URL | — | — | — |
| `GOOGLE_CLIENT_ID` / `_SECRET` | ○ | ○ when created | — | — | — |
| `GITHUB_CLIENT_ID` / `_SECRET` | ○ | ○ when created (staging app) | — | — | — |
| `EMAIL_PROVIDER` | `capture` | `resend` (domain `mail.theaitherly.com` verified) | `resend` (set in `render.yaml`) | — | — |
| `RESEND_API_KEY` | — | ✔ secret | ✔ secret (`sync: false`) | — | — |
| `EMAIL_FROM` | — | ✔ e.g. `Aitherly <no-reply@mail.theaitherly.com>` | ✔ same sender | — | — |
| `RESEND_API_BASE` | — (tests only, loopback) | **must not be set** | **must not be set** | — | — |
| `PAYMENTS_PROVIDER` | `mock` | `mock` → `paystack` (test) when approved | same as web | — | — |
| `PAYSTACK_MODE` | — | `test` only | `test` only | — | — |
| `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY` | — | ○ rotated **test** keys only | ○ test only | — | — |
| `PAYSTACK_WEBHOOK_SECRET` | — | ○ only if Paystack issues a separate signing secret | — | — | — |
| `PAYMENTS_LIVE_APPROVED` | — | **must not be `true`** | **must not be `true`** | — | — |

**Startup guards (`packages/config`):**
- Each process requires only its own credentials.
- Production refuses a remote database without a CA, and refuses demo auth on a non-loopback URL.
- Live payments need live-prefixed keys, `PAYMENTS_LIVE_APPROVED=true` and https.
- Test keys are refused in live mode, and live keys in test mode.
