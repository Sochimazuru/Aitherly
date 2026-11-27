"""Studio configuration. Reads ONLY `STUDIO_`-prefixed variables, from the process environment or the env file at
`STUDIO_ENV_FILE` (default ~/.config/aitherly/studio.env). It never reads Aitherly's own variables
(OPENROUTER_API_KEY, DATABASE_URL, ...): that is the wall between the studio and the live product."""
from __future__ import annotations

import os
from dataclasses import dataclass, field, fields
from pathlib import Path
from typing import Mapping

PREFIX = "STUDIO_"
STUDIO_DIR = Path(__file__).resolve().parent.parent

MODELS = {
    "writer": "anthropic/claude-sonnet-5.5,anthropic/claude-sonnet-4.5",
    "vision": "google/gemini-4-carbon,google/gemini-2.5-flash",
    "image": "google/gemini-2.5-flash-image,openai/gpt-image-1",
    "cheap": "google/gemini-2.5-flash-lite",
}
STAGE_CAPS = {"brand_propose": 1.0, "brand_refs": 2.0, "brand_cast": 6.0, "brand_check": 1.0, "voice": 2.0}
# Fields holding a variable name: secrets are masked in repr and named in errors.
VAR = {"openrouter_key": "STUDIO_OPENROUTER_API_KEY", "runpod_key": "STUDIO_RUNPOD_API_KEY", "vault_path": "STUDIO_VAULT_PATH"}


class ConfigError(Exception):
    pass


@dataclass(frozen=True)
class Config:
    openrouter_key: str = ""
    runpod_key: str = ""
    vault_path: Path = Path()
    runs_path: Path = STUDIO_DIR / "runs"
    ssh_key: Path = Path("~/.ssh/aitherly_runpod").expanduser()
    openrouter_base: str = "https://openrouter.ai/api/v1"
    run_limit_usd: float = 10.0
    stage_caps: dict[str, float] = field(default_factory=lambda: dict(STAGE_CAPS))
    models: dict[str, list[str]] = field(default_factory=dict)

    def require(self, *names: str) -> None:
        missing = [VAR.get(n, n) for n in names if not getattr(self, n) or getattr(self, n) == Path()]
        if missing:
            raise ConfigError(f"Missing {', '.join(missing)} (set it in the studio env file, ~/.config/aitherly/studio.env)")

    def __repr__(self) -> str:
        parts = [f"{f.name}={'***' if f.name.endswith('_key') and getattr(self, f.name) and f.name != 'ssh_key' else getattr(self, f.name)!r}"
                 for f in fields(self)]
        return f"Config({', '.join(parts)})"


def _read_file(path: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    if not path.is_file():
        return out
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        out[k.strip()] = v.strip().strip('"').strip("'")
    return out


def load_config(env: Mapping[str, str] | None = None) -> Config:
    env = dict(os.environ if env is None else env)
    file = Path(env.get("STUDIO_ENV_FILE", "~/.config/aitherly/studio.env")).expanduser()
    merged = {**_read_file(file), **env}
    s = {k: v for k, v in merged.items() if k.startswith(PREFIX)}
    caps = dict(STAGE_CAPS)
    for k, v in s.items():
        if k.startswith("STUDIO_CAP_"):
            caps[k[len("STUDIO_CAP_"):].lower()] = float(v)
    models = {role: [m.strip() for m in s.get(f"STUDIO_MODEL_{role.upper()}", default).split(",") if m.strip()]
              for role, default in MODELS.items()}
    kw = dict(
        openrouter_key=s.get("STUDIO_OPENROUTER_API_KEY", ""),
        runpod_key=s.get("STUDIO_RUNPOD_API_KEY", ""),
        vault_path=Path(s["STUDIO_VAULT_PATH"]).expanduser() if s.get("STUDIO_VAULT_PATH") else Path(),
        openrouter_base=s.get("STUDIO_OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1").rstrip("/"),
        run_limit_usd=float(s.get("STUDIO_RUN_LIMIT_USD", "10.0")),
        stage_caps=caps,
        models=models,
    )
    if s.get("STUDIO_RUNS_PATH"):
        kw["runs_path"] = Path(s["STUDIO_RUNS_PATH"]).expanduser()
    if s.get("STUDIO_SSH_KEY"):
        kw["ssh_key"] = Path(s["STUDIO_SSH_KEY"]).expanduser()
    return Config(**kw)
