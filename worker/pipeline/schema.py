"""blueprint.json: normalisation (fill defaults, coerce types) and JSON Schema validation (tech spec §9)."""
from __future__ import annotations

from typing import Any

import jsonschema

_S = {"type": "string"}
_NUM = {"type": ["number", "null"]}
BLUEPRINT_SCHEMA: dict[str, Any] = {
    "type": "object",
    "required": ["meta", "retention", "script_skeleton", "characters", "scenes", "platform_prompts", "voiceover_spec", "edit_notes"],
    "properties": {
        "meta": {"type": "object", "required": ["title", "summary"], "properties": {"title": _S, "summary": _S, "niche": _S, "duration_sec": _NUM}},
        "retention": {"type": "object", "required": ["hook_pattern", "open_loops", "pacing"], "properties": {
            "hook_pattern": {"type": "string", "minLength": 10},
            "open_loops": {"type": "array", "items": {"type": "object", "required": ["setup", "payoff"]}},
            "pacing": {"type": "object", "properties": {"avg_shot_sec": _NUM, "cuts_per_minute": _NUM, "map": {"type": "array"}}}}},
        "script_skeleton": {"type": "array", "minItems": 2, "items": {"type": "object", "required": ["section", "beats"]}},
        "characters": {"type": "array", "items": {"type": "object", "required": ["name", "consistency_prompt"]}},
        "scenes": {"type": "array", "minItems": 1, "items": {"type": "object", "required": ["id", "shot", "on_screen"]}},
        "platform_prompts": {"type": "object", "required": ["veo3_json", "kling", "hailuo", "capcut_checklist", "midjourney_char_refs", "elevenlabs"]},
        "voiceover_spec": {"type": "object", "required": ["voice", "tone"]},
        "edit_notes": {"type": "array", "items": _S},
        "regeneration_checklist": {"type": "array", "items": _S},
    },
}

_DEFAULTS: dict[str, Any] = {
    "meta": {}, "retention": {"hook_pattern": "", "open_loops": [], "pacing": {"avg_shot_sec": None, "cuts_per_minute": None, "map": []}},
    "script_skeleton": [], "characters": [], "scenes": [],
    "platform_prompts": {"veo3_json": [], "kling": [], "hailuo": [], "first_frame": [], "motion": [], "capcut_checklist": [], "midjourney_char_refs": [], "elevenlabs": ""},
    "voiceover_spec": {"voice": "", "tone": "", "pace_wpm": None, "notes": []}, "edit_notes": [], "regeneration_checklist": [],
}


def _num(v: Any) -> float | None:
    try:
        return None if v is None or v == "" else float(v)
    except (TypeError, ValueError):
        return None


def normalize_blueprint(raw: Any) -> dict:
    if not isinstance(raw, dict):
        raise ValueError("blueprint is not an object")
    bp = {k: raw.get(k, v) for k, v in _DEFAULTS.items()}
    bp.update({k: v for k, v in raw.items() if k not in bp})
    bp["meta"] = {"title": "", "summary": "", "niche": "", "language": "", **(bp["meta"] if isinstance(bp["meta"], dict) else {})}
    ret = bp["retention"] if isinstance(bp["retention"], dict) else {}
    pacing = ret.get("pacing") if isinstance(ret.get("pacing"), dict) else {}
    bp["retention"] = {**ret, "hook_pattern": str(ret.get("hook_pattern") or ""), "open_loops": list(ret.get("open_loops") or []),
                       "pacing": {**pacing, "avg_shot_sec": _num(pacing.get("avg_shot_sec")), "cuts_per_minute": _num(pacing.get("cuts_per_minute")), "map": list(pacing.get("map") or [])}}
    bp["platform_prompts"] = {**_DEFAULTS["platform_prompts"], **(bp["platform_prompts"] if isinstance(bp["platform_prompts"], dict) else {})}
    if not isinstance(bp["platform_prompts"]["elevenlabs"], str):
        bp["platform_prompts"]["elevenlabs"] = str(bp["platform_prompts"]["elevenlabs"])
    bp["voiceover_spec"] = {**_DEFAULTS["voiceover_spec"], **(bp["voiceover_spec"] if isinstance(bp["voiceover_spec"], dict) else {})}
    bp["scenes"] = [{**s, "id": str(s.get("id", i + 1)), "shot": str(s.get("shot") or ""), "on_screen": str(s.get("on_screen") or "")}
                    for i, s in enumerate(bp["scenes"] or []) if isinstance(s, dict)]
    bp["characters"] = [{**c, "name": str(c.get("name") or "Character"), "consistency_prompt": str(c.get("consistency_prompt") or "")}
                        for c in bp["characters"] or [] if isinstance(c, dict)]
    for k in ("edit_notes", "regeneration_checklist"):
        bp[k] = [str(x) for x in (bp[k] or [])]
    return bp


def validate_blueprint(bp: dict) -> None:
    jsonschema.validate(bp, BLUEPRINT_SCHEMA)
