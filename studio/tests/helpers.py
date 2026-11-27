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
