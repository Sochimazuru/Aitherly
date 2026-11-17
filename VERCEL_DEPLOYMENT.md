# Vercel deployment: `aitherly-web` (protected staging)

**Status:** configuration prepared in the repository. The Vercel project has not been created or deployed by Claude. Nothing is public. No custom domain is attached. DNS is unchanged.

## Repository configuration (done)

| File | Setting |
|---|---|
| `.vercelignore` | Excludes local environment files, credentials, caches, E2E output, database artifacts, benchmark output and local product media from CLI uploads. |
| `apps/web/vercel.json` | `framework: nextjs`; `regions: ["dub1"]` (Dublin, next to Supabase eu-west-1). The install command runs at the monorepo root: `pnpm install --frozen-lockfile` with the store and virtual store inside the build (`--config.store-dir=/tmp/pnpm-store --config.virtual-store-dir=node_modules/.pnpm --config.package-import-method=auto`). The repository `.npmrc` keeps the WSL workstation's out-of-repo stores, and these flags override them on Vercel only. `buildCommand: pnpm run build:prod`. |
| `apps/web/package.json` | `build:prod` explicitly sets `AITHERLY_LOCAL_BUILD=false` and `AITHERLY_DIST_DIR=.next`, so production builds cannot inherit the local E2E output directory. The separate `build:test` script uses `.next-test`. |
| `apps/web/next.config.ts` | `outputFileTracingRoot` is the monorepo root. Traced includes: `pnpm-workspace.yaml` and the embedded Geist font. `pg`, `linkedom`, `sanitize-html` and `@node-rs/argon2` (native) are server-external. |
| `packages/db` | The pool size comes from `DATABASE_POOL_MAX` (use **3** on Vercel). TLS is verified with `DATABASE_SSL_CA` (verify-full equivalent). Production refuses a remote database without a CA. |

`vercel.json` was validated against Vercel's published schema (`https://openapi.vercel.sh/vercel.json`), with negative controls. The root `.vercelignore` is required for CLI deployments so local secret files and workstation-only data are not uploaded.

## Create the project (owner, Vercel dashboard)

1. **Add New… → Project → Import Git Repository** → `Sochimazuru/Aitherly`.
2. **Project name:** `aitherly-web`. **Framework preset:** Next.js. **Root Directory:** `apps/web`. Keep "Include source files outside of the Root Directory" **enabled**, because the workspace packages live outside `apps/web`.
3. Leave the install and build commands empty in the dashboard: `apps/web/vercel.json` supplies them.
4. **Before the first deploy, set the environment variables** below with **Preview** scope only.
5. **Settings → Git → Production Branch: set it to `main`.**
   - GitHub currently shows `feat/aitherly-production-transition` as the repository's default branch, and Vercel would otherwise treat it as production.
   - With `main` as the production branch, every push to the feature branch is a **Preview** deployment, and nothing reaches production until `main` exists, which needs your approval.
6. **Settings → Deployment Protection:** **Vercel Authentication** enabled for **Standard Protection** (all preview deployments). Only members of your Vercel team can open them.
7. **Settings → Functions → Region:** confirm **Dublin (dub1)**. `vercel.json` sets it; plan limits may apply.
8. Deploy the feature branch (Vercel builds it on import, or via **Deployments → Redeploy**). Copy the **branch URL** (`…-git-feat-aitherly-production-transition-….vercel.app`). That is `WEB_URL` and `AUTH_URL` for staging. Add them and redeploy.

## Environment variables (Preview scope only)

| Name | Value |
|---|---|
| `AITHERLY_ENV` | `staging` |
| `AITHERLY_PROCESS` | `web` |
| `AITHERLY_PROVIDER_MODE` | `mock` |
| `AITHERLY_DEMO_AUTH` | `false`, so no demo sign-in, test identity provider or `/dev/mail` in the cloud |
| `DATABASE_URL` | `postgresql://app_login.jbjhkvvuhrxdzegmdeuo:<app_login password>@aws-0-eu-west-1.pooler.supabase.com:6543/postgres`. This is the **transaction pooler**, with no `sslmode` parameter. |
| `DATABASE_SSL_CA` | PEM text of `deploy/certs/supabase-root-2021-ca.crt` |
| `DATABASE_POOL_MAX` | `3` |
| `AITHERLY_LOCAL_KEK` | 32 random bytes, base64. **Identical** to the Render worker's value. |
| `AUTH_SECRET` | 32+ random bytes (for example `openssl rand -base64 48`). Used only by the web app. |
| `WEB_URL`, `AUTH_URL` | The staging branch URL, from step 8 above |
| `SITE_HOST_URL` | The Render site-host URL, once it exists |
| `EMAIL_PROVIDER` | `capture` until a transactional provider is configured (see the limitation below) |
| `PAYMENTS_PROVIDER` | `mock` (Paystack test only after rotated test keys are supplied; never live) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Only when created (`AUTH_PROVIDER_SETUP.md`). Unset means the Google button is shown as unavailable. |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | The same, for GitHub |

None of these is `NEXT_PUBLIC_`. Database credentials, the KEK and provider secrets stay server-side.

## Known staging limitations

| Limitation | Effect |
|---|---|
| No transactional email provider yet | Email/password sign-up cannot be completed on staging: confirmation links are captured but not delivered, and `/dev/mail` is disabled in the cloud. Google and GitHub sign-in work once their credentials are added. |
| Vercel deployment protection | Also applies to inbound webhooks. Paystack test webhooks to a protected preview need Vercel's **Protection Bypass for Automation** secret appended to the webhook URL. Do that only when the Paystack test is set up. |
| Build-time database access | Public pages that read plans (for example `/pricing`) may be rendered at build time, so the build needs the staging `DATABASE_URL`. |

## Not done (needs approval or credentials)

- Creating the Vercel project, and every deployment.
- Custom domains (`app.theaitherly.com`) and DNS. When staging passes, copy the exact DNS records Vercel shows into `DEPLOYMENT_CHECKLIST.md`. Do not invent them.
- Production environment variables.
