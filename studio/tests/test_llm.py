"""OpenRouter client: fallback chains, budget checks before calls, ledger rows, image decoding, refusals."""
import json

import pytest
import requests

from aitherly_studio.ledger import BudgetExceeded, Ledger
from aitherly_studio.llm import ModelError, NoImage, chat, image, parse_json, should_fallback
from helpers import PNG_1PX, FakeHTTP, cfg, ok_image, ok_text, resp


def test_falls_back_on_429_and_logs_both(tmp_path):
    http = FakeHTTP([resp(429, {}), resp(200, ok_text("hi", model="b", cost=0.01))])
    led = Ledger(tmp_path, 10, {})
    r = chat(cfg(models={"writer": ["a", "b"]}), led, role="writer", stage="s",
             messages=[{"role": "user", "content": "x"}], http=http)
    assert (r.text, r.model) == ("hi", "b") and http.models_called == ["a", "b"]
    assert led.spent() == pytest.approx(0.01)
    rows = [json.loads(x) for x in (tmp_path / "ledger.jsonl").read_text().splitlines()]
    assert rows[-1]["meta"]["model"] == "b" and rows[-1]["meta"]["role"] == "writer"


def test_falls_back_on_timeout(tmp_path):
    http = FakeHTTP([requests.Timeout(), resp(200, ok_text("ok", model="b"))])
    assert chat(cfg(models={"writer": ["a", "b"]}), Ledger(tmp_path, 10, {}), role="writer", stage="s",
                messages=[], http=http).model == "b"


def test_does_not_fall_back_on_400(tmp_path):
    http = FakeHTTP([resp(400, {"error": {"message": "bad request"}})])
    with pytest.raises(ModelError):
        chat(cfg(models={"writer": ["a", "b"]}), Ledger(tmp_path, 10, {}), role="writer", stage="s", messages=[], http=http)
    assert http.models_called == ["a"]


def test_should_fallback_rules():
    assert should_fallback(429) and should_fallback(503) and should_fallback("timeout") and should_fallback(404)
    assert should_fallback(400, "Gemini blocked the request: SAFETY")
    assert not should_fallback(400, "invalid json") and not should_fallback(401)


def test_budget_checked_before_call(tmp_path):
    http = FakeHTTP([])
    with pytest.raises(BudgetExceeded):
        chat(cfg(), Ledger(tmp_path, 0.01, {}), role="writer", stage="s", messages=[], estimate_usd=0.02, http=http)
    assert http.models_called == []


def test_images_sent_as_data_urls(tmp_path):
    p = tmp_path / "a.png"
    p.write_bytes(PNG_1PX)
    http = FakeHTTP([resp(200, ok_text("seen"))])
    chat(cfg(models={"vision": ["v"]}), Ledger(tmp_path, 10, {}), role="vision", stage="s",
         messages=[{"role": "user", "content": "look"}], images=[p], http=http)
    content = http.bodies[0]["messages"][-1]["content"]
    assert content[0] == {"type": "text", "text": "look"} and content[1]["image_url"]["url"].startswith("data:image/png;base64,")


def test_image_decodes_png(tmp_path):
    r = image(cfg(models={"image": ["m"]}), Ledger(tmp_path, 10, {}), stage="s", prompt="p",
              http=FakeHTTP([resp(200, ok_image(PNG_1PX))]))
    assert r.images[0][:8] == b"\x89PNG\r\n\x1a\n" and r.cost_usd == pytest.approx(0.04)


def test_image_refusal_raises_no_image(tmp_path):
    http = FakeHTTP([resp(200, ok_text("I can't make that")), resp(200, ok_text("no"))])
    with pytest.raises(NoImage):
        image(cfg(models={"image": ["m1", "m2"]}), Ledger(tmp_path, 10, {}), stage="s", prompt="p", http=http)
    assert http.models_called == ["m1", "m2"]


def test_parse_json_fenced():
    assert parse_json('```json\n{"a": 1}\n```') == {"a": 1}
    assert parse_json('Here you go: {"a": {"b": 2}} thanks') == {"a": {"b": 2}}


def test_broken_image_falls_through(tmp_path):
    http = FakeHTTP([resp(200, ok_image(b"not really a png")), resp(200, ok_image(PNG_1PX, model="m2"))])
    r = image(cfg(models={"image": ["m1", "m2"]}), Ledger(tmp_path, 10, {}), stage="s", prompt="p", http=http)
    assert r.model == "m2"
