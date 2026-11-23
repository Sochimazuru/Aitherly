"""Worker configuration from the environment. Secrets are read here and never logged."""
from __future__ import annotations
import os
import socket
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROMPTS = ROOT / "prompts"
ASSETS = ROOT / "assets"
VENDOR = ROOT.parent / "vendor"


def _models(name: str, default: str) -> list[str]:
    return [m.strip() for m in os.getenv(name, default).split(",") if m.strip()]


@dataclass(frozen=True)
class Config:
    database_url: str = field(default_factory=lambda: os.environ.get("DATABASE_URL", ""))
    database_ssl_ca: str = field(default_factory=lambda: os.getenv("DATABASE_SSL_CA", ""))
    openrouter_key: str = field(default_factory=lambda: os.getenv("OPENROUTER_API_KEY", ""))
    openrouter_base: str = field(default_factory=lambda: os.getenv("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1").rstrip("/"))
    storage: str = field(default_factory=lambda: os.getenv("BLUEPRINT_STORAGE", "supabase"))
    local_storage_dir: str = field(default_factory=lambda: os.getenv("BLUEPRINT_LOCAL_STORAGE_DIR", ".blueprint-storage"))
    supabase_url: str = field(default_factory=lambda: os.getenv("SUPABASE_URL", "").rstrip("/"))
    supabase_service_role: str = field(default_factory=lambda: os.getenv("SUPABASE_SERVICE_ROLE", ""))
    worker_id: str = field(default_factory=lambda: os.getenv("WORKER_ID") or f"{socket.gethostname()}-{os.getpid()}")
    job_cost_limit_usd: float = field(default_factory=lambda: float(os.getenv("JOB_COST_LIMIT_USD", "0.50")))
    toon_cost_limit_usd: float = field(default_factory=lambda: float(os.getenv("TOON_COST_LIMIT_USD", "0.12")))
    # Vision reads the frames: gemini-4-carbon (2026-11-23 staging test: 6 of 6 known moments right, Flash 2 of 6), Flash as fallback.
    model_vision: list[str] = field(default_factory=lambda: _models("MODEL_VISION", "google/gemini-4-carbon,google/gemini-2.5-flash,google/gemini-2.5-flash-lite,qwen/qwen2.5-vl-72b-instruct"))
    # The story/drama layer has its own setting: its cost grows with video length, so it stays on the cheaper model.
    model_toon: list[str] = field(default_factory=lambda: _models("MODEL_TOON", "google/gemini-2.5-flash,google/gemini-2.5-flash-lite,qwen/qwen2.5-vl-72b-instruct"))
    model_synthesis: list[str] = field(default_factory=lambda: _models("MODEL_SYNTHESIS", "anthropic/claude-sonnet-5.5,anthropic/claude-sonnet-4.5"))
    model_format: list[str] = field(default_factory=lambda: _models("MODEL_FORMAT", "google/gemini-2.5-flash-lite,openai/gpt-5-nano"))
    model_perception: list[str] = field(default_factory=lambda: _models("MODEL_PERCEPTION", "anthropic/claude-haiku-5.5"))
    max_upload_mb: int = field(default_factory=lambda: int(os.getenv("BLUEPRINT_MAX_UPLOAD_MB", "500")))
    workers: int = field(default_factory=lambda: int(os.getenv("ANALYSIS_WORKERS", str(max(2, os.cpu_count() or 2)))))
    toon_timeout_seconds: int = field(default_factory=lambda: int(os.getenv("TOON_TIMEOUT_SECONDS", "300")))
    poll_seconds: float = field(default_factory=lambda: float(os.getenv("POLL_SECONDS", "3")))
    call_timeout: int = field(default_factory=lambda: int(os.getenv("AI_TIMEOUT_SECONDS", "120")))
    # Autoscaling (worker/pipeline/autoscale.py): off unless AUTOSCALE_MAX > AUTOSCALE_MIN and a Render API key is set.
    # RENDER_SERVICE_ID is injected by Render into every running service.
    autoscale_min: int = field(default_factory=lambda: int(os.getenv("AUTOSCALE_MIN", "1")))
    autoscale_max: int = field(default_factory=lambda: int(os.getenv("AUTOSCALE_MAX", "1")))
    autoscale_idle_minutes: float = field(default_factory=lambda: float(os.getenv("AUTOSCALE_IDLE_MINUTES", "10")))
    render_api_key: str = field(default_factory=lambda: os.getenv("RENDER_API_KEY", ""))
    render_service_id: str = field(default_factory=lambda: os.getenv("RENDER_SERVICE_ID", ""))
    max_duration_sec: int = 20 * 60
    min_duration_sec: int = 60
    toon_enabled: bool = field(default_factory=lambda: (VENDOR / "CONSENT-rea-toon.md").exists() and os.getenv("TOON_ENABLED", "true") == "true")

    def models(self, role: str) -> list[str]:
        return {"vision": self.model_vision, "synthesis": self.model_synthesis, "formatting": self.model_format,
                "perception": self.model_perception, "toon": self.model_toon}[role]


CONFIG = Config()
