# Aitherly Studio

An automated studio for long-form explainer videos. First channel: **Like You're 5** (tech explained simply, and
space told as stories, for teens and adults). Design: `docs/superpowers/specs/2026-11-27-aitherly-studio-design.md`.

## The walls (the studio never touches the live product)

- **Secrets:** the studio reads only `STUDIO_`-prefixed variables, never Aitherly's (`OPENROUTER_API_KEY`, database
  URLs, ...). A missing studio key is an error, never a fallback to a production key.
- **Deploys:** pushes that change only `studio/` or `docs/superpowers/` skip the web app's Vercel build
  (`scripts/vercel-ignore-studio.sh`). The studio has no deploy of its own yet.
- **Code:** nothing under `studio/` imports from `apps/`, `modules/` or `worker/`, and nothing there imports the studio.
- **Data:** the studio's outputs live in its own vault and `studio/runs/`, never in the product database or storage.

## Setup

Put the studio's own keys in `~/.config/aitherly/studio.env` (never committed, never printed):

```
STUDIO_OPENROUTER_API_KEY=...   # a key made for the studio, with its own credit limit
STUDIO_RUNPOD_API_KEY=...
STUDIO_VAULT_PATH=/mnt/c/Users/XPS/Documents/Aitherly-Studio-Vault
```

Optional: `STUDIO_RUN_LIMIT_USD` (default 10), `STUDIO_CAP_<STAGE>`, `STUDIO_MODEL_<ROLE>` (comma-separated chain),
`STUDIO_SSH_KEY`, `STUDIO_RUNS_PATH`.

## Run

```
cd studio
uv run --python 3.12 python -m aitherly_studio --help
uv run --python 3.12 pytest -q
```
