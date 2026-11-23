"""Unit tests: fallback chain, ledger rows, cost ceiling, the engine proxy, JSON parsing, schema, packaging, gates."""
import json
import sys
from pathlib import Path

import pytest
import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from pipeline import clients  # noqa: E402
from pipeline.clients import CostLimitExceeded, JobBudget, LedgerProxy, chat, parse_json, should_fallback  # noqa: E402
from pipeline.package import blueprint_markdown, prompts_files, render_html  # noqa: E402
from pipeline.schema import normalize_blueprint, validate_blueprint  # noqa: E402
from pipeline.stages import sniff, template  # noqa: E402


class Resp:
    def __init__(self, status, body):
        self.status_code, self._b = status, body
        self.content = json.dumps(body).encode()

    def json(self):
        return self._b


def ok(model, cost=0.01):
    return Resp(200, {"model": model, "choices": [{"message": {"content": '{"a": 1}'}}], "usage": {"prompt_tokens": 10, "completion_tokens": 5, "cost": cost}})


def budget(rows, limit=0.5):
    return JobBudget(job_id="j", workspace_id="w", limit_usd=limit, recorder=rows.append)


def test_fallback_on_429_and_ledger_rows():
    calls, rows = [], []
    def post(url, **kw):
        m = json.loads(kw["data"])["model"]; calls.append(m)
        return Resp(429, {"error": {"message": "rate limited"}}) if len(calls) == 1 else ok(m)
    text, data = chat(budget(rows), "vision", "vision", [{"role": "user", "content": "x"}], post=post)
    assert text == '{"a": 1}' and len(calls) == 2 and calls[0] != calls[1]
    assert [r["status"] for r in rows] == ["error", "fallback"] and rows[1]["model"] == calls[1] and rows[1]["cost_usd"] == 0.01


def test_no_fallback_on_bad_request():
    rows, calls = [], []
    def post(url, **kw):
        calls.append(1); return Resp(400, {"error": {"message": "bad input"}})
    with pytest.raises(clients.ModelError):
        chat(budget(rows), "synthesis", "synthesis", [], post=post)
    assert len(calls) == 1 and rows[0]["status"] == "error"


def test_timeout_falls_back():
    rows, n = [], []
    def post(url, **kw):
        n.append(1)
        if len(n) == 1:
            raise requests.Timeout()
        return ok("m2")
    chat(budget(rows), "formatting", "formatting", [], post=post)
    assert [r["status"] for r in rows] == ["error", "fallback"]


def test_cost_ceiling_blocks_further_calls():
    rows = []
    b = budget(rows, limit=0.05)
    post = lambda url, **kw: ok("m", cost=0.06)  # noqa: E731
    chat(b, "synthesis", "synthesis", [], post=post)
    with pytest.raises(CostLimitExceeded):
        chat(b, "formatting", "formatting", [], post=post)
    assert rows[-1]["status"] == "blocked" and b.spent_usd == pytest.approx(0.06)


def test_stage_cap():
    rows = []
    b = JobBudget(job_id="j", workspace_id="w", limit_usd=1, stage_caps={"toon": 0.02}, recorder=rows.append)
    chat(b, "toon", "toon", [], post=lambda url, **kw: ok("m", 0.03))
    with pytest.raises(CostLimitExceeded):
        chat(b, "toon", "toon", [], post=lambda url, **kw: ok("m", 0.03))
    chat(b, "synthesis", "synthesis", [], post=lambda url, **kw: ok("m", 0.03))  # other stages still allowed


def test_proxy_routes_engine_calls_through_the_budget(monkeypatch):
    rows = []
    monkeypatch.setattr(clients, "_http_post", lambda url, **kw: ok(json.loads(kw["data"])["model"], 0.2))
    proxy = LedgerProxy()
    try:
        b = budget(rows, limit=0.3)
        base = proxy.route(b, "toon", "toon")
        r1 = requests.post(f"{base}/chat/completions", json={"model": "anything", "messages": []}, timeout=10)
        assert r1.status_code == 200 and rows[0]["stage"] == "toon"
        r2 = requests.post(f"{base}/chat/completions", json={"messages": []}, timeout=10)
        r3 = requests.post(f"{base}/chat/completions", json={"messages": []}, timeout=10)
        assert r2.status_code == 200 and r3.status_code == 402 and rows[-1]["status"] == "blocked"
        assert requests.post(f"http://127.0.0.1:{proxy.port}/p/unknown/v1/chat/completions", json={}, timeout=10).status_code == 404
    finally:
        proxy.close()


def test_should_fallback():
    assert should_fallback(429) and should_fallback(503) and should_fallback("timeout") and should_fallback(404) and not should_fallback(400)


def test_parse_json_with_fences():
    assert parse_json('```json\n{"x": [1]}\n```') == {"x": [1]}
    with pytest.raises(ValueError):
        parse_json("no json here")


SAMPLE = {"meta": {"title": "The clever tortoise", "summary": "A folktale recap."}, "retention": {"hook_pattern": "Opens on the punishment, then rewinds.",
          "open_loops": [{"at": "00:05", "setup": "Why is the shell cracked?", "payoff": "Revealed at the end"}], "pacing": {"avg_shot_sec": "4.2", "map": []}},
          "script_skeleton": [{"section": "Hook", "beats": ["[your hero] in trouble"]}, {"section": "Setup", "beats": ["[your setting]"]}],
          "characters": [{"name": "The trickster", "consistency_prompt": "a small tortoise, cracked shell"}],
          "scenes": [{"id": 1, "shot": "wide", "on_screen": "[your setting] at dusk"}], "voiceover_spec": {"voice": "warm elder", "tone": "playful"},
          "edit_notes": ["cut on the drum hits"]}


def test_schema_normalize_and_validate():
    bp = normalize_blueprint(SAMPLE)
    validate_blueprint(bp)
    assert bp["scenes"][0]["id"] == "1" and bp["retention"]["pacing"]["avg_shot_sec"] == 4.2 and bp["platform_prompts"]["kling"] == []
    with pytest.raises(Exception):
        validate_blueprint(normalize_blueprint({"meta": {"title": "x", "summary": ""}}))


def test_package_projections_escape_and_include_sections():
    bp = normalize_blueprint({**SAMPLE, "meta": {"title": "<script>x</script>", "summary": "s"}})
    bp["platform_prompts"]["kling"] = ["scene one prompt"]
    html = render_html(bp, "blueprint")
    assert "<script>x" not in html and "&lt;script&gt;" in html and "Character bible" in html
    md = blueprint_markdown(bp, "blueprint")
    assert "## Retention anatomy" in md and "The trickster" in md
    assert prompts_files(bp)["kling.txt"].startswith("Scene 1: scene one prompt")
    assert "Upgrade to a full blueprint" in blueprint_markdown({"meta": {}, "retention": {"pacing": {}}, "scenes": []}, "breakdown")


def test_templates_are_versioned_files():
    for name in ("transcript", "vision-scenes", "retention-synthesis", "platform-formatting"):
        body, version, sha = template(name)
        files = sorted((Path(__file__).parent.parent / "prompts").glob(f"{name}.v*.md"))
        assert version == files[-1].stem.split(".")[-1] and len(body) > 100 and len(sha) == 64  # front matter matches the file name


def test_sniff_rejects_non_video(tmp_path):
    p = tmp_path / "fake.mp4"; p.write_bytes(b"hello world, not a video at all")
    assert not sniff(p)
    q = tmp_path / "real.mp4"; q.write_bytes(b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 20)
    assert sniff(q)


def test_routing_never_trains_synthesis_is_anthropic_direct_and_route_is_logged():
    seen, rows = [], []
    def post(url, **kw):
        body = json.loads(kw["data"]); seen.append(body)
        r = ok(body["model"]); r._b["provider"] = "Anthropic" if body["model"].startswith("anthropic/") else "Google AI Studio"; r.content = json.dumps(r._b).encode()
        return r
    b = budget(rows)
    chat(b, "synthesis", "synthesis", [], post=post)
    chat(b, "vision", "vision", [], post=post)
    chat(b, "formatting", "formatting", [], post=post)
    assert all("zdr" not in s["provider"] and s["provider"]["data_collection"] == "deny" for s in seen)
    assert seen[0]["provider"]["only"] == ["anthropic"] and seen[0]["provider"]["allow_fallbacks"] is False and seen[0]["model"].startswith("anthropic/")
    assert seen[1]["model"] == "google/gemini-4-carbon" and seen[2]["model"] == "google/gemini-2.5-flash-lite"
    assert [r["provider"] for r in rows] == ["Anthropic", "Google AI Studio", "Google AI Studio"]


class _Job:
    id = "unit"
    def __init__(self):
        self.budget = JobBudget(job_id="unit", workspace_id="unit")
    def progress(self, *a):
        pass


def _bp(n):
    bp = normalize_blueprint(SAMPLE)
    bp["scenes"] = [{"id": str(i + 1), "shot": "Wide", "motion": "slow pan", "on_screen": f"[your setting] beat {i + 1}"} for i in range(n)]
    return bp


def test_s4_empty_model_reply_still_fills_every_prompt(monkeypatch):
    """gpt-5-nano at the old 4,000-token cap spent it all on reasoning and replied with nothing: prompts were empty."""
    from pipeline import stages
    monkeypatch.setattr(stages, "chat", lambda *a, **k: ("", {}))
    pp = stages.s4_formatting(_Job(), _bp(11))["platform_prompts"]
    assert len(pp["kling"]) == len(pp["hailuo"]) == len(pp["veo3_json"]) == 11
    assert pp["kling"][0].startswith("Wide: [your setting] beat 1")
    assert pp["midjourney_char_refs"] == ["a small tortoise, cracked shell, character reference sheet, front and side view, plain background --ar 2:3"]
    assert pp["capcut_checklist"] == ["cut on the drum hits"] and "warm elder" in pp["elevenlabs"]
    full = {**_bp(11), "platform_prompts": pp}
    validate_blueprint(full)
    assert all(prompts_files(full).values())


def test_s4_batches_scenes_and_fills_short_replies(monkeypatch):
    """Models stop early on long scene lists: S4 asks 8 scenes at a time and fills anything left out."""
    from pipeline import stages
    calls = []
    def fake_chat(budget, stage, role, messages, **k):
        n = len(json.loads(messages[1]["content"])["scenes"]); calls.append(n)
        return json.dumps({"platform_prompts": {"kling": [f"model kling {i}" for i in range(n - 1)], "hailuo": [{"prompt": "h"}] * n,
                                                "veo3_json": [{"scene": "x"}] * n, "elevenlabs": {"voice": "v"}}}), {}
    monkeypatch.setattr(stages, "chat", fake_chat)
    pp = stages.s4_formatting(_Job(), _bp(20))["platform_prompts"]
    assert calls == [8, 8, 4]
    assert len(pp["kling"]) == 20 and pp["kling"][0] == "model kling 0" and pp["kling"][7].startswith("Wide: ")
    assert pp["hailuo"][0] == "h" and json.loads(pp["elevenlabs"]) == {"voice": "v"}


def test_markdown_has_how_to_after_edit_notes():
    md = blueprint_markdown(normalize_blueprint(SAMPLE), "blueprint")
    assert md.index("## Edit notes") < md.index("## How to use this blueprint") < md.index("## Regeneration checklist")
    assert "6. Cut it together in CapCut using the edit notes." in md


def test_autoscale_decide():
    from pipeline.autoscale import decide
    # (queued, running, current, idle minutes, min, max, idle limit) -> instances
    assert decide(3, 1, 1, 0, 1, 5, 10) == 4          # one instance per job
    assert decide(9, 1, 2, 0, 1, 5, 10) == 5          # capped at the maximum
    assert decide(0, 2, 4, 0, 1, 5, 10) == 4          # jobs still running: never shrink under them
    assert decide(0, 0, 4, 3, 1, 5, 10) == 4          # idle, but not for long enough
    assert decide(0, 0, 4, 12, 1, 5, 10) == 1         # idle spell over: back to the minimum
    assert decide(0, 0, 1, 60, 1, 5, 10) == 1         # already at the minimum
    assert decide(1, 0, 0, 0, 1, 5, 10) == 1


def test_autoscale_off_without_settings(monkeypatch):
    import dataclasses
    from pipeline import autoscale
    base = autoscale.CONFIG
    monkeypatch.setattr(autoscale, "CONFIG", dataclasses.replace(base, autoscale_max=5, render_api_key="", render_service_id="srv-x"))
    assert not autoscale.enabled()
    monkeypatch.setattr(autoscale, "CONFIG", dataclasses.replace(base, autoscale_max=5, render_api_key="k", render_service_id="srv-x"))
    assert autoscale.enabled()
    monkeypatch.setattr(autoscale, "CONFIG", dataclasses.replace(base, autoscale_max=1, render_api_key="k", render_service_id="srv-x"))
    assert not autoscale.enabled()


def test_safety_block_falls_back_to_next_model():
    """Production: 'Gemini blocked the request: OTHER' came back as a 400 and failed the job without trying Qwen."""
    calls = []
    def post(url, **kw):
        model = json.loads(kw["data"])["model"]; calls.append(model)
        if model.startswith("google/"):
            return Resp(400, {"error": {"message": "Gemini blocked the request: OTHER"}})
        return Resp(200, {"choices": [{"message": {"content": "{}"}}], "usage": {"cost": 0.001}})
    out = clients.chat_raw(JobBudget(job_id="j", workspace_id="w"), "vision", "vision", {"messages": []}, post=post,
                           models=["google/gemini-2.5-flash", "google/gemini-2.5-flash-lite", "qwen/qwen2.5-vl-72b-instruct"])
    assert calls == ["google/gemini-2.5-flash", "google/gemini-2.5-flash-lite", "qwen/qwen2.5-vl-72b-instruct"] and out["model"]
    assert should_fallback(400, "Gemini blocked the request: OTHER") and not should_fallback(400, "invalid parameter: messages")


def test_vision_batch_refused_everywhere_is_skipped(monkeypatch, tmp_path):
    from pipeline import stages
    from pipeline.clients import ModelError
    (tmp_path / "shots").mkdir()
    shots = []
    for i in range(45):
        (tmp_path / "shots" / f"shot_{i + 1:03d}.jpg").write_bytes(b"\\xff\\xd8\\xff")
        shots.append({"id": f"shot_{i + 1:03d}", "index": i + 1, "start": i})
    seen = {"n": 0}
    def fake_chat(budget, stage, role, messages, **k):
        seen["n"] += 1
        if any("Shot 1 at" in (p.get("text") or "") for p in messages[1]["content"]):
            raise ModelError("vision failed: Gemini blocked the request: OTHER")
        return json.dumps({"scenes": [{"id": "41", "shot": "wide", "on_screen": "x"}], "hook_notes": "h"}), {}
    monkeypatch.setattr(stages, "chat", fake_chat)
    out = stages.s2_vision(_Job(), {"breakdown": {"shots": shots}, "dir": tmp_path, "video_md": ""})
    # 45 frames -> batches of 20, 20 and 5. The first 20 is refused (it holds shot 1), so it is retried as 2 parts of
    # 10: only the part with shot 1 is lost. Calls: 20, 2 parts, 20, 5 = 5; scenes from 1 part + 2 batches = 3.
    assert seen["n"] == 5 and len(out["scenes"]) == 3


def test_clean_title():
    from pipeline.stages import clean_title
    assert clean_title("The tortoise who sold the rain 🐢 #folktale #fyp @storytime") == "The tortoise who sold the rain 🐢"
    assert clean_title("#fyp #viral") == "" and clean_title("Breakdown") == "" and clean_title("") == ""
    assert clean_title("First line\nsecond line") == "First line"
    assert clean_title("9.9K views · 339 reactions | When your trying to help your parents") == "When your trying to help your parents"
    long = clean_title("word " * 60)
    assert len(long) <= 120 and long.endswith("…")


def test_toon_fast_switches_off_only_the_unused_passes():
    pytest.importorskip("rea_toon")
    import rea_toon.subtitles as subtitles
    from rea_toon.breakdown import motion, scenes, screen_text
    from pipeline import toon_fast
    keep = scenes.scenes
    toon_fast._patch()
    assert subtitles.extract("x.mp4") == [] and screen_text.screen_text({}, None, None) == 0
    assert motion.freezes({}, None) == toon_fast.SKIPPED and motion.motions({}, None) == toon_fast.SKIPPED
    assert scenes.scenes is keep  # the drama layer itself (scenes, beats, cast) is untouched


def test_toon_layers_reads_the_detail_not_just_the_index(tmp_path):
    from pipeline.stages import toon_layers
    (tmp_path / "VIDEO.md").write_text("index only")
    assert toon_layers(tmp_path) == "index only"
    (tmp_path / "video").mkdir()
    (tmp_path / "video" / "timeline.md").write_text("T")
    (tmp_path / "video" / "content.md").write_text("C" * 50)
    out = toon_layers(tmp_path, limit=10_000)
    assert out.index("video/content.md") < out.index("video/timeline.md") and "index only" not in out
    assert len(toon_layers(tmp_path, limit=20)) == 20


def test_s4_cost_ceiling_still_delivers_prompts(monkeypatch):
    """A long video can reach the job's cost ceiling after the blueprint is written: S4 must not fail the job."""
    from pipeline import stages
    def broke(*a, **k):
        raise CostLimitExceeded("job cost limit reached")
    monkeypatch.setattr(stages, "chat", broke)
    pp = stages.s4_formatting(_Job(), _bp(9))["platform_prompts"]
    assert len(pp["kling"]) == len(pp["veo3_json"]) == 9 and pp["midjourney_char_refs"] and pp["elevenlabs"]


def test_plan_parts_long_shots_seen_in_parts():
    from pipeline.stages import plan_parts, MAX_PARTS
    shots = [{"start": 0, "duration": 2.0}, {"start": 2, "duration": 17.4}, {"start": 19.4, "duration": 60}]
    plan = plan_parts(shots)
    assert plan[0] == []                                   # a short shot: its keyframe only
    assert len(plan[1]) == 5 and all(2 < t < 19.4 for t in plan[1])
    assert len(plan[2]) == MAX_PARTS and plan[2] == sorted(plan[2])
    tight = plan_parts([{"start": i * 20, "duration": 20} for i in range(60)], budget=130)
    assert sum(max(1, len(w)) for w in tight) <= 130 and all(len(w) >= 2 for w in tight)


def test_exact_times_from_measured_cuts():
    from pipeline.stages import apply_exact_times
    shots = [{"index": 1, "start": 0.0, "duration": 2.0}, {"index": 2, "start": 2.0, "duration": 17.5}]
    scenes = [{"id": "1", "start": "00:09"}, {"id": "2.1"}, {"id": "2.5"}, {"id": "2.9"}, {"id": "x"}]
    assert apply_exact_times(scenes, shots) == 3
    assert scenes[0]["start"] == "00:00" and scenes[0]["duration"] == 2.0 and scenes[0]["timing"] == "measured"
    assert scenes[1]["start_sec"] == 2.0 and scenes[1]["duration"] == 3.5          # 17.5 s seen in 5 parts
    assert scenes[2]["start_sec"] == 16.0
    assert "timing" not in scenes[3] and "timing" not in scenes[4]                   # no part 9, not a shot id: left alone


def test_cast_uses_character_bible_names():
    from pipeline.stages import apply_cast
    bp = {"characters": [{"name": "The runner (hero)"}, {"name": "The love interest"}],
          "scenes": [{"cast": ["the love interest", "The runner", "a dog", "The love interest"]}, {}]}
    apply_cast(bp)
    assert bp["scenes"][0]["cast"] == ["The love interest", "The runner (hero)"] and bp["scenes"][1]["cast"] == []


def test_palette_is_measured(tmp_path):
    from PIL import Image
    from pipeline.stages import measure_palette
    for i, col in enumerate([(240, 140, 40), (40, 90, 200), (240, 140, 40)]):
        Image.new("RGB", (160, 90), col).save(tmp_path / f"shot_{i:03d}.jpg")
    pal = measure_palette(tmp_path)
    assert pal[0]["name"] == "orange" and pal[0]["share"] > 0.6 and any(c["name"] == "blue" for c in pal)
    assert len({c["name"] for c in pal}) == len(pal)                                  # same-named colours merged


def test_palette_reports_vivid_accents_under_dark_frames(tmp_path):
    from PIL import Image
    from pipeline.stages import measure_palette
    for i in range(9):                                                                  # mostly dark frames …
        Image.new("RGB", (160, 90), (14, 14, 18)).save(tmp_path / f"d{i}.jpg")
    img = Image.new("RGB", (160, 90), (20, 20, 24)); img.paste((130, 70, 170), (0, 0, 40, 30)); img.save(tmp_path / "z.jpg")   # … one purple patch
    pal = measure_palette(tmp_path)
    assert pal[0]["role"] == "main" and any(c["name"] == "purple" for c in pal)
    assert measure_palette(tmp_path / "missing") == []


def test_fallback_scene_has_first_frame_and_motion():
    from pipeline.stages import _fallback_scene
    chars = [{"name": "Hero", "consistency_prompt": "teal bob hair"}, {"name": "Dog", "consistency_prompt": "small white dog"}]
    out = _fallback_scene({"shot": "wide", "motion": "camera trucks left", "on_screen": "a park", "cast": ["Dog"]}, chars)
    assert "small white dog" in out["first_frame"] and "teal bob hair" not in out["first_frame"] and "camera trucks left" in out["motion"]


def test_backfill_keeps_every_vision_scene_in_order():
    from pipeline.stages import backfill_scenes
    bp = {"scenes": [{"id": "1"}, {"id": "21.5"}]}
    vision = [{"id": "1"}, {"id": "21.5"}, {"id": "22.1", "on_screen": "dim room", "shot": "wide"}, {"id": "22.2"}]
    assert backfill_scenes(bp, vision) == 2
    assert [s["id"] for s in bp["scenes"]] == ["1", "21.5", "22.1", "22.2"] and bp["scenes"][2]["on_screen"] == "dim room"
    assert backfill_scenes(bp, vision) == 0


def test_synthesis_has_room_and_time():
    from pipeline.clients import ROLE_PARAMS, ROLE_TIMEOUT, finish_reason
    assert ROLE_PARAMS["synthesis"]["max_tokens"] >= 32000 and ROLE_TIMEOUT["synthesis"] >= 300
    assert finish_reason({"choices": [{"finish_reason": "length"}]}) == "length" and finish_reason({}) == ""


def test_camera_words_from_measured_motion():
    from pipeline.stages import camera_words
    assert camera_words(None) is None and camera_words({"motion_pairs": 0}) is None
    st = camera_words({"motion_pairs": 20, "camera": "static_with_subject_motion", "local_motion_ratio": 0.1})
    assert st["text"] == "static camera" and not st["moving"] and st["subject_motion"] == 0.1
    # image content moves up and shrinks: the camera cranes down and pulls back (Spring 6:25)
    cd = camera_words({"motion_pairs": 20, "camera": "smooth_move", "zoom_per_s": -0.05, "pan_px_per_s": 30, "pan_dir_deg": -90})
    assert "crane down" in cd["text"] and "pull back" in cd["text"] and cd["moving"]
    # content moves left: the camera tracks right
    assert "track right" in camera_words({"motion_pairs": 9, "camera": "smooth_move", "pan_px_per_s": 100, "pan_dir_deg": 180})["text"]


def test_scene_risk_levels_and_tips():
    from pipeline.stages import scene_risk
    assert scene_risk({"cast": ["A"]}, {"moving": False, "speed": 0, "subject_motion": 0.01, "text": "static camera"}, [])["level"] == "low"
    r = scene_risk({"cast": ["A", "B", "C"], "duration": 3}, {"moving": True, "speed": 0.06, "subject_motion": 0.02, "text": "steady crane down"}, ["hands_props"])
    assert r["level"] == "medium" and any("crane down" in x for x in r["reasons"]) and len(r["tips"]) == 3 and "Kling 3" in r["tools"]
    assert scene_risk({}, None, ["lip_sync"])["level"] == "high"
    slow = {"moving": True, "speed": 0.03, "subject_motion": 0.01, "text": "slow push in", "kind": "smooth_move"}
    assert scene_risk({}, slow, [])["level"] == "low"                                      # slow moves: models handle them
    assert scene_risk({}, {**slow, "speed": 0.2, "text": "steady track right"}, [])["level"] == "medium"
    assert scene_risk({}, {**slow, "speed": 0.5, "text": "fast track right"}, [])["level"] == "high"


def test_action_views_only_for_moving_short_shots():
    from pipeline.stages import action_views
    shots = [{"start": 0, "duration": 3, "features": {"local_motion_ratio": 0.2}}, {"start": 3, "duration": 3, "features": {"local_motion_ratio": 0.01}},
             {"start": 6, "duration": 12, "features": {"local_motion_ratio": 0.3}}]
    out = action_views(shots, [[], [], [8.0, 12.0]], 10)
    assert out[0] == [0.45, 2.55] and out[1] == [] and out[2] == []
    assert action_views(shots, [[], [], []], 1) == [[], [], []]           # no frame budget left


def test_measured_camera_and_risk_applied_to_scenes():
    from pipeline.stages import apply_measured_camera
    shots = [{"index": 1, "start": 0, "duration": 3, "features": {"motion_pairs": 9, "camera": "smooth_move", "zoom_per_s": -0.05, "pan_px_per_s": 30, "pan_dir_deg": -90}}]
    scenes = [{"id": "1", "cast": ["Girl"]}, {"id": "9"}]
    apply_measured_camera(scenes, shots, [{"id": "1", "flags": ["hands_props"]}])
    assert "crane down" in scenes[0]["camera_measured"] and scenes[0]["risk"]["level"] == "medium"
    assert "camera_measured" not in scenes[1] and scenes[1]["risk"]["level"] == "low"


def test_tool_clip_lengths_never_longer_than_needed():
    from pipeline.stages import tool_plan, TOOL_LENGTHS
    assert tool_plan(3.4, TOOL_LENGTHS["kling"]) == [5] and tool_plan(3.4, TOOL_LENGTHS["veo3"]) == [4] and tool_plan(3.4, TOOL_LENGTHS["hailuo"]) == [6]
    assert tool_plan(7.5, TOOL_LENGTHS["veo3"]) == [8] and tool_plan(17.4, TOOL_LENGTHS["kling"]) == [10, 10] and tool_plan(17.4, TOOL_LENGTHS["veo3"]) == [6, 6, 6]
    assert tool_plan(None, TOOL_LENGTHS["kling"]) == [5]


def test_camera_in_each_tools_words():
    from pipeline.stages import camera_for_tools
    c = camera_for_tools("steady crane down while steady pull back")
    assert c["kling"] == "steady camera cranes down while steady camera pulls back"
    assert "pedestal down" in c["veo3"] and "dolly out" in c["veo3"] and c["hailuo"] == "[Pedestal down] [Pull out]"
    assert camera_for_tools("static camera")["hailuo"] == "[Static shot]" and camera_for_tools(None) is None


def test_measured_facts_enforced_in_tool_prompts():
    from pipeline.stages import enforce_tool_fields
    scenes = [{"duration": 3.4, "camera_by_tool": {"kling": "k", "veo3": "dolly out", "hailuo": "[Pull out]"}, "tool_clips": {"kling": [5], "veo3": [4], "hailuo": [6]}}]
    pp = {"veo3_json": [{"prompt": {"camera": "static", "duration_sec": 8}}], "hailuo": ["girl walks"], "kling": ["girl walks. Duration: 8 seconds."]}
    enforce_tool_fields(scenes, pp)
    assert pp["veo3_json"][0]["prompt"]["camera"].startswith("dolly out") and pp["veo3_json"][0]["prompt"]["duration_sec"] == 4
    assert pp["hailuo"][0] == "[Pull out] girl walks" and pp["kling"][0] == "girl walks. 5 s (trim to 3.4 s)"


def test_duplicate_scene_ids_merge_into_one():
    from pipeline.stages import merge_duplicate_scenes
    bp = {"scenes": [{"id": "14", "on_screen": "x"}, {"id": "15", "on_screen": "She looks down at the seedling.", "cast": ["Girl"]},
                     {"id": "15", "on_screen": "She lifts the staff high.", "cast": ["Girl", "Dog"]}]}
    assert merge_duplicate_scenes(bp) == 1
    assert [s["id"] for s in bp["scenes"]] == ["14", "15"]
    assert bp["scenes"][1]["on_screen"] == "She looks down at the seedling; then she lifts the staff high." and bp["scenes"][1]["cast"] == ["Girl", "Dog"]


def test_vision_flags_combine_duplicates_and_count_held_props():
    from pipeline.stages import vision_flags
    f = vision_flags([{"id": "15", "flags": ["text_on_screen"]}, {"id": "15", "flags": [], "held_props": ["girl: wooden staff, right hand"]},
                      {"id": "3", "held_props": [""]}])
    assert f["15"] == ["text_on_screen", "hands_props"] and f["3"] == []


def test_analyst_notes_never_reach_prompts():
    from pipeline.stages import strip_notes
    assert strip_notes("girl, bun with antler-like shapes [uncertain], red top") == "girl, bun with antler-like shapes, red top"
    assert strip_notes({"kling": ["dog, red collar [uncertain: maybe orange]."]}) == {"kling": ["dog, red collar."]}
    assert strip_notes("[Uncertain alternate read of the final shot] Close-up from behind") == "Close-up from behind"
    assert strip_notes("[small green objects on the floor]") == "[small green objects on the floor]"   # real placeholders stay


def test_thumb_sheet_tiles_one_frame_per_scene(tmp_path):
    import shutil, subprocess
    import pytest
    from PIL import Image
    from pipeline.stages import thumb_sheet, _scene_time
    assert _scene_time({"start": "1:02", "duration": 4}) == 64.0 and _scene_time({"start_sec": 10.5, "duration": 3}) == 12.0
    assert _scene_time({"start": "soon"}) is None
    if not shutil.which("ffmpeg"):
        pytest.skip("ffmpeg not installed")
    v = tmp_path / "v.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc=size=320x180:rate=10:duration=6", "-pix_fmt", "yuv420p", str(v)], check=True)
    scenes = [{"id": str(i), "start_sec": i * 0.5, "duration": 0.5} for i in range(12)]
    lay = thumb_sheet(v, scenes, tmp_path, 6.0)
    assert lay == {"cols": 10, "rows": 2, "w": 192, "h": 108, "n": 12}
    with Image.open(tmp_path / "thumbs.jpg") as im:
        assert im.size == (1920, 216)
    assert thumb_sheet(None, scenes, tmp_path) is None


def test_link_failure_message_names_the_site_when_the_video_is_unavailable():
    from pipeline.stages import link_failure_message, COPY
    tt = "ERROR: [TikTok] 7695805144058826014: Video not available, status code 10240; please report this issue"
    m = link_failure_message("https://www.tiktok.com/@someone/video/7695805144058826014", [tt])
    assert m.startswith("TikTok didn't let us download this video") and "Upload the video file instead" in m
    assert link_failure_message("https://vm.tiktok.com/ZMabc/", [tt]).startswith("TikTok")
    assert link_failure_message("https://www.instagram.com/reel/x/", ["ERROR: Private video"]).startswith("Instagram")
    assert link_failure_message("https://www.tiktok.com/@a/video/1", ["ERROR: HTTP Error 403: Forbidden"]) == COPY["link_failed"]


def test_vision_and_story_layer_have_separate_models(monkeypatch):
    from pipeline.config import Config
    monkeypatch.delenv("MODEL_VISION", raising=False); monkeypatch.delenv("MODEL_TOON", raising=False)
    c = Config()
    assert c.models("vision")[0] == "google/gemini-4-carbon" and "google/gemini-2.5-flash" in c.models("vision")
    assert c.models("toon")[0] == "google/gemini-2.5-flash"
    monkeypatch.setenv("MODEL_TOON", "google/gemini-4-carbon")
    assert Config().models("toon") == ["google/gemini-4-carbon"]
