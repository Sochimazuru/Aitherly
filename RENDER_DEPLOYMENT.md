# Render deployment: worker and site host (staging)

**Status:** Blueprint prepared and validated (`render.yaml`); nothing created on Render. The step-by-step guide is `deploy/RENDER_SETUP.md`.

## Approval gate

Applying a Blueprint creates **and deploys** the services immediately, with real cost. Before applying, the owner confirms each of these:

| Check | Required |
|---|---|
| Target | Project **Aitherly**, environment **staging**. The Blueprint plan must show exactly two new services and no database, project, environment or PHLife change. |
| Prerequisite | A3 completed: login-role passwords exist. |
| Prerequisite | The Vercel staging URL exists (needed for `WEB_URL`). |
| Cost | See below. |

## Estimated cost

From render.com/pricing, read 2026-11-13. Prices may change; confirm on the dashboard before applying.

| Service | Instance type in `render.yaml` | Compute |
|---|---|---|
| `aitherly-worker` (background worker) | `starter`: 512 MB, 0.5 CPU | **$7/month** |
| `aitherly-site-host` (web service) | `starter`: 512 MB, 0.5 CPU | **$7/month** |
| **Total compute** | | **about $14/month**, plus the workspace plan fee (Hobby $0, Pro $25/month; the PHLife workspace's existing plan applies) and bandwidth beyond the plan allowance |

**Sizing risk:** the worker runs TypeScript through `tsx`, and agent runs hold model output in memory. If it restarts with out-of-memory errors, move it to `standard` (2 GB, $25/month). That change needs your approval.

## Exactly what is created

| Service | Type | Image | Branch | Region | Auto-deploy | Health check | Credentials it receives |
|---|---|---|---|---|---|---|---|
| `aitherly-worker` | Background Worker | `deploy/docker/worker.Dockerfile` (repository-root context) | `feat/aitherly-production-transition` | frankfurt | off | — | `DATABASE_URL` (`app_login`, session pooler), `DATABASE_SSL_CA`, `AITHERLY_LOCAL_KEK`, `WEB_URL` |
| `aitherly-site-host` | Web Service | `deploy/docker/site-host.Dockerfile` | same | frankfurt | off | `/health` (database readiness; 200 or 503) | `SITE_DATABASE_URL` (`site_login`, session pooler), `DATABASE_SSL_CA` |
