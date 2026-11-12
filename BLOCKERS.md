# Blockers and environment limits

| # | Item | Impact | Workaround / next step |
|---|---|---|---|
| B1 | No Docker, no root, no system PostgreSQL on the build machine. | Docker Compose could not be exercised here. | Embedded PostgreSQL 17 binaries (`pnpm db:start`). `docker-compose.yml` is provided but untested in this environment. |
| B2 | Repository on a Windows-mounted drive (WSL drvfs). | Slow installs, slow first compiles (30–60 s per route), file-watch misses, build-manifest races. | Stores and `.next` on the Linux file system, polling watcher (`scripts/dev.mjs`). Moving the repo into the Linux home directory removes all of these. |
| B3 | 8 GB RAM shared by Postgres, web, worker, site host and Chromium. | Next dev restarted itself at its memory threshold during the first e2e run. | 5 GB heap for `next dev`, route warm-up before the journeys. |
| B4 | 21st.dev MCP tools did not load during the build session; they loaded in a later session (2026-11-12). | No 21st.dev components are in the build. A test search (approval cards) works; retrieving component code is a paid call, so nothing was fetched without the owner's go-ahead. | Decide whether to spend on 21st.dev components; the app already has its own token-based component library. |
| B5 | Demo auth is refused in production mode by design. | Resolved for local testing: `AITHERLY_LOCAL_BUILD` allows it in a production build only when `WEB_URL` is localhost. | Deployed builds still need a real identity provider (ADR-005). |
| B6 | Owner-dependent decisions remain open: identity provider (ADR-005), billing provider (ADR-014), hosting provider and domain (ADR-016, ADR-013), source data migration. | No real providers or deployment. | Out of scope for this build by instruction. |
