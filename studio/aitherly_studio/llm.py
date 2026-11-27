"""OpenRouter client for the studio: the only way a model is called.

Per-role model chains with fallback (same rule as worker/pipeline/clients.py:should_fallback), a budget check before
every attempt and a ledger row after every billed attempt. `image()` asks image models for a picture and raises
`NoImage` when no model in the chain returns one (e.g. a text refusal)."""
from __future__ import annotations

import base64
import io
import json
import re
from dataclasses import dataclass, field
from pathlib import Path

import requests
from PIL import Image

from .config import Config
from .ledger import Ledger

BLOCKED = re.compile(r"block|safety|moderat|content (policy|filter)|prohibited|recitation", re.I)
DATA_URL = re.compile(r"^data:image/(png|jpeg|jpg|webp);base64,(.+)$", re.S)
TIMEOUT = 180


class ModelError(RuntimeError):
    pass


class NoImage(ModelError):
    pass


@dataclass
class Result:
    text: str
    model: str
    cost_usd: float
    images: list[bytes] = field(default_factory=list)


def should_fallback(status: int | str, message: str = "") -> bool:
    return status in ("timeout", 0, 404, 429) or (isinstance(status, int) and status >= 500) or bool(BLOCKED.search(message or ""))


def _data_url(p: Path) -> str:
    mime = {".jpg": "jpeg", ".jpeg": "jpeg", ".webp": "webp"}.get(p.suffix.lower(), "png")
    return f"data:image/{mime};base64," + base64.b64encode(Path(p).read_bytes()).decode()


def _with_images(messages: list[dict], images) -> list[dict]:
    if not images:
        return messages
    msgs = [dict(m) for m in messages] or [{"role": "user", "content": ""}]
    last = msgs[-1]
    text = last.get("content") or ""
    parts = [{"type": "text", "text": text}] if isinstance(text, str) else list(text)
    parts += [{"type": "image_url", "image_url": {"url": _data_url(Path(p))}} for p in images]
    last["content"] = parts
    return msgs


def _call(cfg: Config, ledger: Ledger, *, role: str, stage: str, body: dict, estimate_usd: float, http, want_image: bool) -> Result:
    cfg.require("openrouter_key")
    chain = cfg.models.get(role) or []
    if not chain:
        raise ModelError(f"no models configured for role {role!r}")
    last_err = "no attempt"
    for model in chain:
        ledger.check(stage, estimate_usd)
        try:
            r = http.post(f"{cfg.openrouter_base}/chat/completions",
                          headers={"Authorization": f"Bearer {cfg.openrouter_key}", "Content-Type": "application/json",
                                   "X-Title": "Aitherly Studio"},
                          json={**body, "model": model, "provider": {"data_collection": "deny"}}, timeout=TIMEOUT)
        except requests.Timeout:
            last_err = f"{model}: timeout"
            continue
        except requests.RequestException as e:
            last_err = f"{model}: {type(e).__name__}"
            continue
        if r.status_code != 200:
            try:
                msg = (r.json().get("error") or {}).get("message", "")
            except ValueError:
                msg = ""
            last_err = f"{model}: HTTP {r.status_code} {msg}"[:300]
            if should_fallback(r.status_code, msg):
                continue
            raise ModelError(last_err)
        data = r.json()
        cost = float((data.get("usage") or {}).get("cost") or 0.0)
        used = data.get("model") or model
        ledger.record(stage, "image" if want_image else "llm", cost, model=used, role=role)
        msg = ((data.get("choices") or [{}])[0].get("message") or {})
        text = msg.get("content") or ""
        if isinstance(text, list):
            text = "".join(p.get("text", "") for p in text if isinstance(p, dict))
        imgs = []
        for im in msg.get("images") or []:
            url = ((im or {}).get("image_url") or {}).get("url", "")
            m = DATA_URL.match(url)
            if m:
                try:
                    raw = base64.b64decode(m.group(2), validate=True)
                    Image.open(io.BytesIO(raw)).verify()  # a truncated or junk image counts as no image
                    imgs.append(raw)
                except (ValueError, OSError):
                    pass
        if want_image and not imgs:
            last_err = f"{used}: no image returned ({text[:120]!r})"
            continue
        return Result(text=text, model=used, cost_usd=cost, images=imgs)
    raise (NoImage if want_image else ModelError)(f"all models failed for {role}: {last_err}")


def chat(cfg: Config, ledger: Ledger, *, role: str, stage: str, messages: list[dict], images=(), json_mode: bool = False,
         estimate_usd: float = 0.02, http=requests) -> Result:
    body = {"messages": _with_images(messages, list(images))}
    if json_mode:
        body["response_format"] = {"type": "json_object"}
    return _call(cfg, ledger, role=role, stage=stage, body=body, estimate_usd=estimate_usd, http=http, want_image=False)


def image(cfg: Config, ledger: Ledger, *, stage: str, prompt: str, refs=(), estimate_usd: float = 0.05, http=requests) -> Result:
    body = {"messages": _with_images([{"role": "user", "content": prompt}], list(refs)), "modalities": ["image", "text"]}
    return _call(cfg, ledger, role="image", stage=stage, body=body, estimate_usd=estimate_usd, http=http, want_image=True)


def parse_json(text: str) -> dict:
    t = text.strip()
    fence = re.search(r"```(?:json)?\s*(\{.*\})\s*```", t, re.S)
    if fence:
        t = fence.group(1)
    else:
        start, end = t.find("{"), t.rfind("}")
        if start == -1 or end < start:
            raise ValueError("no JSON object in model output")
        t = t[start:end + 1]
    return json.loads(t)
