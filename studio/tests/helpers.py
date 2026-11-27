"""Shared test fakes: config, HTTP responses, a tiny PNG."""
import base64
import io
import json

from PIL import Image

from aitherly_studio.config import load_config


def cfg(models=None, **env):
    c = load_config({"STUDIO_OPENROUTER_API_KEY": "sk-test", "STUDIO_VAULT_PATH": "/tmp/v", "STUDIO_ENV_FILE": "/nonexistent", **env})
    if models:
        c.models.update(models)
    return c


def png(size=(8, 8), color=(200, 60, 60, 255)) -> bytes:
    b = io.BytesIO()
    Image.new("RGBA", size, color).save(b, "PNG")
    return b.getvalue()


PNG_1PX = png((1, 1))


class Resp:
    def __init__(self, status, body):
        self.status_code, self._b = status, body
        self.text = json.dumps(body)

    def json(self):
        return self._b


def resp(status, body):
    return Resp(status, body)


def ok_text(text, model="m", cost=0.01):
    return {"model": model, "choices": [{"message": {"content": text}}], "usage": {"cost": cost}}


def ok_image(data: bytes, model="m", cost=0.04):
    url = "data:image/png;base64," + base64.b64encode(data).decode()
    return {"model": model, "choices": [{"message": {"content": "", "images": [{"type": "image_url", "image_url": {"url": url}}]}}],
            "usage": {"cost": cost}}


class FakeHTTP:
    """requests stand-in: returns queued responses and records which model each call asked for."""

    def __init__(self, queue):
        self.queue = list(queue)
        self.models_called = []
        self.bodies = []

    def post(self, url, headers=None, json=None, timeout=None):
        self.models_called.append(json["model"])
        self.bodies.append(json)
        if not self.queue:
            raise AssertionError("no queued response")
        r = self.queue.pop(0)
        if isinstance(r, Exception):
            raise r
        return r


GOOD_SPEC = {
    "tone": "Playful and warm for curious teens and adults; simple words, smart ideas, never childish.",
    "palette": [
        {"name": "Night", "hex": "#14162B", "role": "background"},
        {"name": "Spark", "hex": "#FF7A1F", "role": "primary"},
        {"name": "Sky", "hex": "#3FB8F0", "role": "accent"},
        {"name": "Paper", "hex": "#F5F1E8", "role": "text"},
        {"name": "Leaf", "hex": "#6CCB5F", "role": "support"},
        {"name": "Berry", "hex": "#C2477A", "role": "support"},
    ],
    "fonts": {"heading": "Baloo 2", "body": "Nunito"},
    "line_weight_px": 4,
    "corner_style": "rounded",
    "cast": [
        {"id": "pip", "name": "Pip", "role": "mascot and guide", "personality": "curious, brave", "look": "small round robot", "mascot": True},
        {"id": "nova", "name": "Nova", "role": "space explorer", "personality": "dreamy", "look": "astronaut", "mascot": False},
        {"id": "byte", "name": "Byte", "role": "tech helper", "personality": "precise", "look": "cube", "mascot": False},
        {"id": "ada", "name": "Ada", "role": "everyday person", "personality": "practical", "look": "young woman", "mascot": False},
    ],
}


class FakeChat:
    """llm.chat stand-in: returns queued texts, records the prompts it was given."""

    def __init__(self, texts):
        self.texts = list(texts)
        self.prompts = []
        self.images = []

    def __call__(self, cfg, ledger, *, role, stage, messages, images=(), json_mode=False, estimate_usd=0.02, http=None):
        from aitherly_studio.llm import Result
        self.prompts.append("\n".join(m["content"] if isinstance(m["content"], str) else str(m["content"]) for m in messages))
        self.images.append(list(images))
        ledger.record(stage, "llm", 0.001, model="fake", role=role)
        text = self.texts.pop(0) if len(self.texts) > 1 else self.texts[0]
        return Result(text=text, model="fake", cost_usd=0.001)
