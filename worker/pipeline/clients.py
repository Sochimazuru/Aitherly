"""OpenRouter gateway for the worker: the ONLY way a model is called.

* Per-role model routing with an automatic fallback chain (429 / 5xx / timeout move to the next model).
* Every attempt (including fallbacks and errors) is written to blueprint.llm_call with the model actually used.
* JobBudget enforces the per-job cost ceiling (JOB_COST_LIMIT_USD, default $0.50) and optional per-stage caps: once
  reached, further calls are refused (status "blocked") and the stage raises CostLimitExceeded.
* LedgerProxy: a loopback OpenAI-compatible endpoint for the vendored engines (rea-toon / rea-video VLM). Their calls are
  forwarded through the same budget and ledger, so nothing reaches a model unlogged or past the ceiling.
"""
from __future__ import annotations

import json
import re
import logging
import secrets
import threading
import time
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Callable

import requests

from .config import CONFIG

LOG = logging.getLogger("blueprint.clients")
# Routing preferences sent with every request. Never a provider that may train on prompts; zero data retention is NOT
# enforced (owner decision). Synthesis goes to Anthropic directly (no Bedrock/Vertex resellers, no other fallback provider).
NO_TRAINING = {"data_collection": "deny"}
ROLE_PROVIDER = {"synthesis": {**NO_TRAINING, "only": ["anthropic"], "allow_fallbacks": False}}
ROLE_PARAMS = {"vision": {"temperature": 0.2, "max_tokens": 8000}, "synthesis": {"temperature": 0.4, "max_tokens": 32000},
               "formatting": {"temperature": 0.3, "max_tokens": 12000, "reasoning": {"effort": "low"}}, "perception": {"temperature": 0.1, "max_tokens": 8000}, "toon": {}}


class CostLimitExceeded(RuntimeError):
    pass


class ModelError(RuntimeError):
    pass


BLOCKED = re.compile(r"block|safety|moderat|content (policy|filter)|prohibited|recitation", re.I)


def should_fallback(status: int | str, message: str = "") -> bool:
    """Next model on rate limits, provider errors, timeouts, 404 "no endpoint matches the routing/data policy", and a
    provider's own safety block (e.g. "Gemini blocked the request: OTHER", sent as a 400): another provider may accept
    the same input. Other 400s are our own mistakes and would fail everywhere."""
    return status in ("timeout", 0, 404, 429) or (isinstance(status, int) and status >= 500) or bool(BLOCKED.search(message or ""))


@dataclass
class JobBudget:
    job_id: str
    workspace_id: str
    limit_usd: float = field(default_factory=lambda: CONFIG.job_cost_limit_usd)
    spent_usd: float = 0.0
    stage_caps: dict[str, float] = field(default_factory=dict)
    stage_spent: dict[str, float] = field(default_factory=dict)
    recorder: Callable[[dict], None] | None = None
    _lock: threading.Lock = field(default_factory=threading.Lock, repr=False)

    def check(self, stage: str) -> None:
        with self._lock:
            if self.spent_usd >= self.limit_usd:
                raise CostLimitExceeded(f"job cost limit ${self.limit_usd:.2f} reached")
            cap = self.stage_caps.get(stage)
            if cap is not None and self.stage_spent.get(stage, 0.0) >= cap:
                raise CostLimitExceeded(f"{stage} stage cap ${cap:.2f} reached")

    def add(self, stage: str, cost: float) -> None:
        with self._lock:
            self.spent_usd += cost
            self.stage_spent[stage] = self.stage_spent.get(stage, 0.0) + cost

    def record(self, row: dict) -> None:
        if self.recorder:
            try:
                self.recorder({"job_id": self.job_id, "workspace_id": self.workspace_id, **row})
            except Exception as e:  # the ledger must never crash the job, but a failure is logged loudly
                LOG.error("llm_call ledger write failed for job %s: %s", self.job_id, type(e).__name__)


Poster = Callable[..., requests.Response]


# The blueprint is one long JSON answer (14k+ tokens on a 50-scene film): it needs more time than the default call.
ROLE_TIMEOUT = {"synthesis": 420}


def finish_reason(data: dict) -> str:
    return str(((data.get("choices") or [{}])[0] or {}).get("finish_reason") or "")


def _http_post(*a: Any, **kw: Any) -> requests.Response:  # the one network call; tests replace it
    return requests.post(*a, **kw)


def chat_raw(budget: JobBudget, stage: str, role: str, body: dict, *, template: str | None = None, version: str | None = None,
             post: Poster | None = None, models: list[str] | None = None) -> dict:
    """Send one chat-completions body through the role's fallback chain. Returns the provider JSON (with "model")."""
    post = post or _http_post
    chain = models or CONFIG.models(role)
    last = "no model configured"
    for i, model in enumerate(chain):
        try:
            budget.check(stage)
        except CostLimitExceeded as e:
            budget.record({"stage": stage, "model": model, "prompt_template": template, "prompt_template_version": version, "tokens_in": 0,
                           "tokens_out": 0, "cost_usd": 0, "latency_ms": 0, "status": "blocked", "error": str(e)})
            raise
        started = time.monotonic()
        status: int | str = 0
        try:
            r = post(f"{CONFIG.openrouter_base}/chat/completions", timeout=max(CONFIG.call_timeout, ROLE_TIMEOUT.get(role, 0)),
                     headers={"authorization": f"Bearer {CONFIG.openrouter_key}", "content-type": "application/json", "x-title": "Aitherly Blueprint"},
                     data=json.dumps({**body, "model": model, "usage": {"include": True}, "stream": False, "provider": ROLE_PROVIDER.get(role, NO_TRAINING)}))
            status = r.status_code
            data = r.json() if r.content else {}
            if r.status_code >= 400 or "error" in data and not data.get("choices"):
                raise ModelError((data.get("error") or {}).get("message") or f"HTTP {r.status_code}")
            usage = data.get("usage") or {}
            cost = float(usage.get("cost") or 0)
            budget.add(stage, cost)
            budget.record({"stage": stage, "model": data.get("model") or model, "provider": data.get("provider"), "prompt_template": template, "prompt_template_version": version,
                           "tokens_in": usage.get("prompt_tokens"), "tokens_out": usage.get("completion_tokens"), "cost_usd": cost,
                           "latency_ms": int((time.monotonic() - started) * 1000), "status": "fallback" if i else "ok", "error": None})
            data.setdefault("model", model)
            return data
        except requests.Timeout:
            status, last = "timeout", "timeout"
        except (requests.RequestException, ModelError, ValueError) as e:
            last = str(e)[:300]
        budget.record({"stage": stage, "model": model, "provider": None, "prompt_template": template, "prompt_template_version": version, "tokens_in": 0,
                       "tokens_out": 0, "cost_usd": 0, "latency_ms": int((time.monotonic() - started) * 1000), "status": "error", "error": last})
        if not should_fallback(status, last):
            break
    raise ModelError(f"{role} failed: {last}")


def chat(budget: JobBudget, stage: str, role: str, messages: list[dict], *, json_mode: bool = False, template: str | None = None,
         version: str | None = None, post: Poster | None = None) -> tuple[str, dict]:
    body: dict[str, Any] = {"messages": messages, **ROLE_PARAMS.get(role, {})}
    if json_mode:
        body["response_format"] = {"type": "json_object"}
    data = chat_raw(budget, stage, role, body, template=template, version=version, post=post)
    text = ((data.get("choices") or [{}])[0].get("message") or {}).get("content") or ""
    if isinstance(text, list):
        text = "".join(p.get("text", "") for p in text if isinstance(p, dict))
    return text, data


def parse_json(text: str) -> Any:
    """Models sometimes wrap JSON in fences or prose; take the outermost object."""
    t = text.strip()
    if t.startswith("```"):
        t = t.split("\n", 1)[1] if "\n" in t else t
        t = t.rsplit("```", 1)[0]
    start, end = t.find("{"), t.rfind("}")
    if start < 0 or end < start:
        raise ValueError("no JSON object in model output")
    return json.loads(t[start:end + 1])


class LedgerProxy:
    """Loopback OpenAI-compatible endpoint: /p/<token>/v1/chat/completions → chat_raw with that job's budget and stage."""

    def __init__(self) -> None:
        self._routes: dict[str, tuple[JobBudget, str, str]] = {}
        proxy = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_: Any) -> None:  # no request logging (prompts may contain user content)
                pass

            def do_POST(self) -> None:  # noqa: N802
                parts = self.path.strip("/").split("/")
                route = proxy._routes.get(parts[1]) if len(parts) >= 4 and parts[0] == "p" and parts[-1] == "completions" else None
                if not route:
                    return self._send(404, {"error": {"message": "unknown route"}})
                budget, stage, role = route
                body = json.loads(self.rfile.read(int(self.headers.get("content-length", "0") or 0)) or b"{}")
                body.pop("model", None)
                try:
                    self._send(200, chat_raw(budget, stage, role, body, template=f"engine:{stage}", version="vendor"))
                except CostLimitExceeded as e:
                    self._send(402, {"error": {"message": str(e), "type": "cost_limit"}})
                except ModelError as e:
                    self._send(502, {"error": {"message": str(e)}})

            def _send(self, code: int, payload: dict) -> None:
                raw = json.dumps(payload).encode()
                self.send_response(code); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(raw)))
                self.end_headers(); self.wfile.write(raw)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.port = self.server.server_address[1]
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def route(self, budget: JobBudget, stage: str, role: str) -> str:
        token = secrets.token_urlsafe(16)
        self._routes[token] = (budget, stage, role)
        return f"http://127.0.0.1:{self.port}/p/{token}/v1"

    def drop(self, base_url: str) -> None:
        self._routes.pop(base_url.rstrip("/").split("/")[-2], None)

    def close(self) -> None:
        self.server.shutdown()
