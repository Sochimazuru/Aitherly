"""The S0–S6 stage machine (tech spec §4).

S0 normalize + dedupe (ffmpeg, sha256, cache) · S1 tools-only breakdown (rea-video, offline, no AI)
S2 vision pass (keyframes → scene JSON) + perception (audio → transcript) · S2b drama layer (rea-toon, consent-gated)
S3 retention synthesis (blueprint.json) · S4 platform formatting · S5 package (PDF, Markdown, JSON, prompts zip)
S6 delivery + ledger. Breakdown mode runs S0, S1, S5, S6 only and makes ZERO model calls.
"""
from __future__ import annotations

import base64
import hashlib
import json
import math
import logging
import os
import re
import shutil
import subprocess
import sys
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

from . import storage
from .clients import finish_reason, CostLimitExceeded, JobBudget, LedgerProxy, ModelError, chat, parse_json
from .config import CONFIG, PROMPTS
from .schema import normalize_blueprint, validate_blueprint

LOG = logging.getLogger("blueprint.stages")
COPY = {
    "link_failed": "Link download failed — upload the video file instead.",
    "link_unavailable": "{site} didn't let us download this video. It may be private, deleted or blocked in our region. Upload the video file instead and it will work.",
    "too_long": "That video is longer than 20 minutes. Trim it to 20 minutes or less to keep your cost low, then try again.",
    "too_short": "That video is shorter than a minute. Blueprints need at least 60 seconds of video.",
    "not_video": "That file has no readable video track. Export it again as an mp4 and upload it.",
    "error": "That one didn't make it. Upload the file directly and we'll take it from here.",
    "cost": "This analysis hit our cost safety limit and was stopped. Half your credit was refunded.",
}


class JobRejected(Exception):
    """A user-facing, non-retryable failure (bad file, too long, link failed)."""


@dataclass
class Job:
    id: str
    workspace_id: str
    video_id: str
    user_id: str
    mode: str
    title: str
    source_kind: str
    source_url: str | None
    upload_path: str | None
    storage_path: str | None
    charge_source: str | None
    credits_charged: float
    work: Path
    budget: JobBudget
    progress: Callable[[str, str, dict | None], None]
    toon_route: Callable[[JobBudget], str] | None = None
    source_title: str = ""   # the post's own title for link jobs (yt-dlp), used to name an untitled video
    templates: dict[str, tuple[str, str]] = field(default_factory=dict)


# ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────────
def run(cmd: list[str], timeout: int = 1800, env: dict | None = None, cwd: Path | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, env={**os.environ, **(env or {})}, cwd=cwd)


def probe(path: Path) -> dict:
    r = run(["ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams", str(path)], timeout=120)
    if r.returncode != 0:
        raise JobRejected(COPY["not_video"])
    return json.loads(r.stdout or "{}")


MAGIC = [(b"ftyp", 4), (b"\x1aE\xdf\xa3", 0), (b"RIFF", 0)]  # mp4/mov (ftyp at 4), mkv/webm (EBML), avi (RIFF)


def sniff(path: Path) -> bool:
    with open(path, "rb") as f:
        head = f.read(16)
    return any(head[off:off + len(sig)] == sig for sig, off in MAGIC)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


LINK_ATTEMPTS = 5

FB_COUNTS = re.compile(r"^(?:[\d.,]+[KMB]?\s+(?:views|reactions|comments|shares|plays)\s*·?\s*)+\|\s*", re.I)

GENERIC_TITLES = {"", "blueprint", "breakdown", "untitled", "video", "tiktok", "na"}


def clean_title(raw: str) -> str:
    """A readable name from a post title or caption: first line, hashtags and @mentions dropped, at most 120 characters."""
    line = next((l.strip() for l in (raw or "").splitlines() if l.strip()), "")
    line = FB_COUNTS.sub("", line)  # Facebook: "9.9K views · 339 reactions | the caption"
    line = re.sub(r"(^|\s)[#@][\w.]+", " ", line)
    line = re.sub(r"\s+", " ", line).strip(" -|·:")
    if line.lower() in GENERIC_TITLES:
        return ""
    return line if len(line) <= 120 else line[:117].rsplit(" ", 1)[0] + "…"


def mmss(sec: float) -> str:
    s = int(round(sec or 0)); return f"{s // 60:02d}:{s % 60:02d}"


def template(name: str) -> tuple[str, str, str]:
    """(body, version, sha) of worker/prompts/<name>.v1.md (front matter stripped)."""
    files = sorted(PROMPTS.glob(f"{name}.v*.md"))
    if not files:
        raise RuntimeError(f"prompt template {name} missing")
    raw = files[-1].read_text(encoding="utf-8")
    version = re.search(r"^version:\s*(\S+)", raw, re.M).group(1) if raw.startswith("---") else files[-1].stem.split(".")[-1]
    body = raw.split("---", 2)[2].strip() if raw.startswith("---") else raw
    return body, version, hashlib.sha256(raw.encode()).hexdigest()


# ── S0 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
def s0_ingest(job: Job) -> dict:
    job.progress("S0", "Preparing your video", None)
    src: Path
    if job.source_kind == "link":
        src = None  # type: ignore[assignment]
        # curl_cffi (requirements: yt-dlp[curl-cffi]) lets yt-dlp impersonate a browser: TikTok answers 403 to plain
        # requests from cloud IPs, sometimes for several attempts in a row (production: 3 failures within 10 s).
        errors: list[str] = []
        for attempt in range(LINK_ATTEMPTS):
            if attempt:
                time.sleep(3 * attempt)  # 3, 6, 9, 12 s: TikTok's blocks can last tens of seconds
            r = run(["yt-dlp", "--no-playlist", "--no-progress", "--no-update", "--max-filesize", "500M", "-f", "bv*[height<=720]+ba/b[height<=720]/b",
                     "--print-to-file", "%(title)s", str(job.work / "title.txt"),
                     "--merge-output-format", "mp4", "-o", str(job.work / "source.%(ext)s"), job.source_url or ""], timeout=900)
            found = sorted(job.work.glob("source.mp4")) or sorted(p for p in job.work.glob("source.*") if not p.name.endswith((".part", ".ytdl")))
            if r.returncode == 0 and found:
                src = found[0]
                tf = job.work / "title.txt"
                job.source_title = clean_title(tf.read_text(encoding="utf-8", errors="ignore")) if tf.exists() else ""
                break
            # The reason (bot check, private, geo-block, removed) goes to the log for operators; the customer sees the plain message.
            LOG.warning("yt-dlp attempt %s failed for job %s: %s", attempt + 1, job.id, " | ".join((r.stderr or "").strip().splitlines()[-3:])[:600])
            errors.append(r.stderr or "")
        if not src:
            raise JobRejected(link_failure_message(job.source_url or "", errors))
    else:
        ext = (job.upload_path or "upload.mp4").rsplit(".", 1)[-1]
        src = storage.download(storage.INBOX, job.upload_path or "", job.work / f"upload.{ext}")
        if not sniff(src):
            raise JobRejected(COPY["not_video"])
    info = probe(src)
    if not any(s.get("codec_type") == "video" for s in info.get("streams", [])):
        raise JobRejected(COPY["not_video"])
    duration = float(info.get("format", {}).get("duration") or 0)
    if duration > CONFIG.max_duration_sec:
        raise JobRejected(COPY["too_long"])
    if duration < CONFIG.min_duration_sec:
        raise JobRejected(COPY["too_short"])
    out = job.work / "normalized.mp4"
    r = run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-vf", "scale=-2:'min(720,ih)'", "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
             "-c:a", "aac", "-b:a", "128k", "-ac", "2", "-movflags", "+faststart", str(out)], timeout=1800)
    if r.returncode != 0 or not out.exists():
        raise JobRejected(COPY["not_video"])
    src.unlink(missing_ok=True)  # link sources: deleted immediately; uploads: the raw file is replaced by the normalized one
    digest = sha256_file(out)
    return {"path": out, "sha256": digest, "duration": round(duration), "size": out.stat().st_size}


# ── S1 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
def s1_breakdown(job: Job, video: Path) -> dict:
    job.progress("S1", "Finding the cuts, shots and sound", None)
    out = job.work / "rea"
    r = run(["rea-video", "decompose", str(video), "-o", str(out), "--no-stems", "--no-vlm", "--no-packaging", "--lang", "en", "--workers", str(CONFIG.workers)], timeout=3600)
    if r.returncode != 0 or not (out / "breakdown.json").exists():
        LOG.error("rea-video failed for job %s: %s", job.id, (r.stderr or "")[-500:])
        raise RuntimeError("rea-video breakdown failed")
    breakdown = json.loads((out / "breakdown.json").read_text(encoding="utf-8"))
    video_md = (out / "VIDEO.md").read_text(encoding="utf-8") if (out / "VIDEO.md").exists() else ""
    layers = ""
    for name in ("timeline.md", "content.md", "cast.md", "audio.md", "rhythm.md"):
        p = out / "video" / name
        if p.exists():
            layers += f"\n\n<!-- {name} -->\n" + p.read_text(encoding="utf-8")
    return {"dir": out, "breakdown": breakdown, "video_md": video_md, "layers": layers, "video": video}


def breakdown_payload(job: Job, s1: dict, duration: int) -> dict:
    """Tools-only report payload (free tier): structure from the offline breakdown, no model involved."""
    shots = s1["breakdown"].get("shots") or []
    desc = re.search(r"^description:\s*'?(.*?)'?$", s1["video_md"], re.M)
    lengths = [float(s.get("duration") or 0) for s in shots]
    return {"meta": {"title": job.title or "Breakdown", "duration_sec": duration, "summary": desc.group(1) if desc else "", "kind": "breakdown",
                     "template_version": "tools-only"},
            "retention": {"pacing": {"avg_shot_sec": round(sum(lengths) / len(lengths), 1) if lengths else None,
                                     "cuts_per_minute": round(len(shots) / max(duration / 60, 1e-6), 1) if duration else None}},
            "scenes": [{"id": str(s.get("index", i + 1)), "start": mmss(s.get("start", 0)), "duration": round(float(s.get("duration") or 0), 1),
                        "shot": s.get("framing") or "", "motion": s.get("camera_motion") or "", "on_screen": s.get("made") or s.get("label") or "",
                        "narration_summary": ""} for i, s in enumerate(shots)]}


# ── S2 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
def _frame_b64(path: Path) -> str:
    small = path.with_suffix(".small.jpg")
    # 768 px: shallow-focus close-ups (flowers, icicles) read as "blurry shapes" at 512; still one image tile, same cost
    run(["ffmpeg", "-v", "error", "-y", "-i", str(path), "-vf", "scale=768:-2", "-q:v", "5", str(small)], timeout=60)
    return base64.b64encode((small if small.exists() else path).read_bytes()).decode()


def s2_perception(job: Job, s1: dict) -> dict:
    """Transcript from rea-video's LOCAL speech recognition (SenseVoice on the worker): no audio leaves the worker and it
    costs nothing. Used for structure and pacing only; the blueprint never reproduces the narration."""
    sp = s1["breakdown"].get("speech") or {}
    lines = sp.get("lines") or []
    return {"language": sp.get("language", ""), "engine": sp.get("engine", "none"),
            "segments": [{"start": mmss(l.get("start", 0)), "end": mmss(l.get("end", 0)), "text": l.get("text", "")} for l in lines[:400]]}


# Bumped when the analysis itself improves: cached blueprints made before it are not reused (main.deliver_from_cache).
PIPELINE = "p5-tool-clips"

VISION_BATCH = 20  # frames per scene-analysis call (40 often came back refused or cut off on long videos)
SPLIT_FRAMES = 10  # a refused vision batch is retried in parts of this many frames
LONG_SHOT = 5.0    # a shot longer than this is seen in parts: one keyframe hides a long camera move through several places
PART_SEC = 3.5     # one look per this many seconds of a long shot …
MAX_PARTS = 6      # … up to this many per shot
FRAME_BUDGET = 160  # frames sent to the vision model per video, all shots and parts together


def plan_parts(shots: list[dict], budget: int = FRAME_BUDGET) -> list[list[float]]:
    """For each shot, the times (seconds) to look at it. A short shot: its keyframe only ([]). A long shot (a continuous
    camera move, common in animation, travel and vlogs) gets a look every PART_SEC seconds, so each place and action
    it passes through is described instead of only the first. Trimmed evenly to stay inside the frame budget."""
    want = []
    for s in shots:
        start, dur = float(s.get("start") or 0), float(s.get("duration") or 0)
        n = min(MAX_PARTS, max(2, round(dur / PART_SEC))) if dur > LONG_SHOT else 0
        want.append([round(start + dur * (k + 0.5) / n, 2) for k in range(n)])
    while sum(max(1, len(w)) for w in want) > budget and any(len(w) > 2 for w in want):
        i = max(range(len(want)), key=lambda j: len(want[j]))  # thin the longest first
        s, n = shots[i], len(want[i]) - 1
        start, dur = float(s.get("start") or 0), float(s.get("duration") or 0)
        want[i] = [round(start + dur * (k + 0.5) / n, 2) for k in range(n)]
    return want


def _part_frame(video: Path, at: float, dest: Path) -> Path | None:
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{at:.2f}", "-i", str(video), "-frames:v", "1", "-vf", "scale=768:-2", "-q:v", "4", str(dest)], timeout=60)
    return dest if dest.exists() else None


_SHOT_ID = re.compile(r"^(\d+)(?:\.(\d+))?$")


def apply_exact_times(scenes: list[dict], shots: list[dict]) -> int:
    """Scene timings from the measured cuts, not from the language model. A scene id is a shot number ("21") or a part
    of a long shot ("21.2" = part 2 of the parts it was looked at in, see plan_parts). Ids that match nothing keep the
    model's timing. Returns how many scenes were timed."""
    shots = shots[:120]
    plan = plan_parts(shots)
    by_index = {str(s.get("index", i + 1)): (float(s.get("start") or 0), float(s.get("duration") or 0), len(plan[i])) for i, s in enumerate(shots)}
    n_timed = 0
    for sc in scenes:
        m = _SHOT_ID.match(str(sc.get("id", "")).strip())
        if not m or m.group(1) not in by_index:
            continue
        start, dur, parts = by_index[m.group(1)]
        if m.group(2):
            k = int(m.group(2))
            if not parts or not 1 <= k <= parts:
                continue
            start, dur = start + dur * (k - 1) / parts, dur / parts
        sc["start"], sc["start_sec"], sc["duration"], sc["timing"] = mmss(start), round(start, 2), round(dur, 1), "measured"
        n_timed += 1
    return n_timed


# Analyst notes ("[uncertain]", "[uncertain: one frame shows …]", "[from the other analysis pass …]") help a reader but
# must never reach a generator: pasted into a prompt, the model draws them or ignores the line.
_NOTE = re.compile(r"\s*\[(?:un(?:certain|clear|known|confirmed)|from the other analysis)[^\]]*\]", re.I)


def strip_notes(v):
    """Remove analyst notes from a prompt string, or from every string inside a list/dict of prompts."""
    if isinstance(v, str):
        return re.sub(r"\s+([,.;:])", r"\1", _NOTE.sub("", v)).strip()
    if isinstance(v, list):
        return [strip_notes(x) for x in v]
    if isinstance(v, dict):
        return {k: strip_notes(x) for k, x in v.items()}
    return v


def merge_duplicate_scenes(bp: dict) -> int:
    """A shot shown at its start and end sometimes comes back as two scenes with the same id: keep one scene, with both
    descriptions in order ("…; then …"), so prompts and ids stay one per scene. Returns how many were merged."""
    seen: dict[str, dict] = {}
    out, merged = [], 0
    for s in bp.get("scenes", []):
        k = str(s.get("id"))
        if k in seen:
            first = seen[k]
            s["on_screen"] = strip_notes(s.get("on_screen") or "")
            if s.get("on_screen") and s["on_screen"] not in first.get("on_screen", ""):
                first["on_screen"] = f"{first.get('on_screen', '').rstrip('. ')}; then {s['on_screen'][0].lower()}{s['on_screen'][1:]}"
            first["cast"] = list(dict.fromkeys((first.get("cast") or []) + (s.get("cast") or [])))
            merged += 1
            continue
        seen[k] = s; out.append(s)
    bp["scenes"] = out
    return merged


def backfill_scenes(bp: dict, vision_scenes: list[dict]) -> int:
    """No scene the vision pass saw may disappear from the blueprint: any id it left out is added back, in film order,
    from the vision description. Returns how many were added."""
    have = {str(s.get("id")) for s in bp.get("scenes", [])}
    order = {str(v.get("id")): i for i, v in enumerate(vision_scenes)}
    missing = [v for v in vision_scenes if str(v.get("id")) not in have and v.get("id") is not None]
    for v in missing:
        bp["scenes"].append({"id": str(v.get("id")), "start": str(v.get("start") or ""), "duration": v.get("duration"), "shot": str(v.get("shot") or ""),
                             "motion": str(v.get("motion") or ""), "on_screen": str(v.get("on_screen") or ""), "narration_summary": "", "cast": [], "source": "vision"})
    if missing:
        bp["scenes"].sort(key=lambda s: order.get(str(s.get("id")), len(order)))
    return len(missing)


def apply_cast(bp: dict) -> None:
    """Each scene's cast as the exact names in the character bible (case-insensitive match); unknown names dropped."""
    names = {c.get("name", "").strip().lower(): c.get("name", "") for c in bp.get("characters", []) if c.get("name")}
    for sc in bp.get("scenes", []):
        raw = sc.get("cast") if isinstance(sc.get("cast"), list) else []
        seen: list[str] = []
        for x in raw:
            key = str(x).strip().lower()
            hit = names.get(key) or next((v for k, v in names.items() if key and (key in k or k in key)), None)
            if hit and hit not in seen:
                seen.append(hit)
        sc["cast"] = seen


_HUES = [(15, "red"), (40, "orange"), (65, "yellow"), (90, "lime"), (150, "green"), (175, "teal"), (195, "turquoise"),
         (215, "sky blue"), (245, "blue"), (275, "violet"), (300, "purple"), (330, "magenta"), (350, "pink"), (360, "red")]


def _name(rgb: tuple[int, int, int]) -> str:
    """A plain colour name from hue, lightness and saturation ("dark grey", "pale sky blue", "deep purple")."""
    import colorsys
    h, l, sat = colorsys.rgb_to_hls(*(x / 255 for x in rgb))
    if sat < 0.12 or (l < 0.12) or (l > 0.94):
        return "black" if l < 0.12 else "white" if l > 0.94 else "dark grey" if l < 0.35 else "grey" if l < 0.65 else "light grey"
    hue = next(n for limit, n in _HUES if h * 360 <= limit)
    if hue in ("orange", "red") and l < 0.4 and sat < 0.6:
        hue = "brown"
    if hue in ("orange", "yellow") and l > 0.6 and sat < 0.5:
        return "cream" if l > 0.82 else "beige"
    tone = "deep " if l < 0.3 else "dark " if l < 0.42 else "pale " if l > 0.75 else "muted " if sat < 0.3 else ""
    return tone + hue


def measure_palette(shot_dir: Path, colours: int = 6) -> list[dict]:
    """The video's colours, measured from its keyframes (no model): hex, a plain name, the share of pixels and a role.
    "main" colours cover most of the frame; "accent" colours are the saturated ones a plain average drowns out (dark
    frames and title cards outweigh a film's purples and teals), so both are reported. Same-named colours are merged."""
    import colorsys
    from PIL import Image
    files = sorted(shot_dir.glob("*.jpg"))[:80] if shot_dir.exists() else []
    if not files:
        return []
    tiles = [Image.open(f).convert("RGB").resize((64, 36)) for f in files]
    sheet = Image.new("RGB", (64, 36 * len(tiles)))
    for i, t in enumerate(tiles):
        sheet.paste(t, (0, 36 * i))
    q = sheet.quantize(colors=32, method=Image.Quantize.MEDIANCUT)   # fine enough that small vivid areas keep their own colour
    pal, counts = q.getpalette() or [], sorted(q.getcolors() or [], reverse=True)
    total = sum(c for c, _ in counts) or 1
    merged: dict[str, dict] = {}
    for c, idx in counts:
        rgb = tuple(pal[idx * 3: idx * 3 + 3]); name = _name(rgb)
        _, sat, val = colorsys.rgb_to_hsv(*(x / 255 for x in rgb))
        if name in merged:
            merged[name]["share"] += c / total
        else:
            merged[name] = {"hex": "#%02x%02x%02x" % rgb, "name": name, "share": c / total, "vivid": sat >= 0.35 and val >= 0.3}
    ranked = sorted(merged.values(), key=lambda x: -x["share"])
    main = ranked[:max(1, colours - 2)]
    accents = [x for x in ranked if x["vivid"] and x not in main][:3]
    return [{"hex": x["hex"], "name": x["name"], "share": round(x["share"], 3), "role": role}
            for role, group in (("main", main), ("accent", accents)) for x in group]


ANALYSIS_W = 480  # rea-video measures motion on frames this wide (rea_video.features.ANALYSIS_W)


def camera_words(f: dict | None) -> dict | None:
    """The camera move of a shot in plain words, from rea-video's measured motion (not from a model looking at stills).
    Image content moving left means the camera moves right; content moving down means the camera moves up."""
    if not f or not f.get("motion_pairs"):
        return None
    kind = f.get("camera") or "unknown"
    zoom = float(f.get("zoom_per_s") or 0.0)
    speed = float(f.get("pan_px_per_s") or 0.0) / ANALYSIS_W               # share of the frame width per second
    ang = math.radians(float(f.get("pan_dir_deg") or 0.0))
    dx, dy = math.cos(ang) * speed, math.sin(ang) * speed
    subject = float(f.get("local_motion_ratio") or 0.0)
    parts = []
    if kind in ("static", "static_with_subject_motion") or (speed < 0.01 and abs(zoom) < 0.01):
        parts.append("static camera")
    else:
        pace = lambda v, a, b: "slow" if v < a else "steady" if v < b else "fast"
        if abs(dx) >= 0.01:
            parts.append(f"{pace(abs(dx), 0.05, 0.15)} {'track right' if dx < 0 else 'track left'}")
        if abs(dy) >= 0.01:
            parts.append(f"{pace(abs(dy), 0.05, 0.15)} {'crane up' if dy > 0 else 'crane down'}")
        if abs(zoom) >= 0.01:
            parts.append(f"{pace(abs(zoom), 0.04, 0.1)} {'push in' if zoom > 0 else 'pull back'}")
        if kind == "handheld_like":
            parts.append("handheld shake")
        if not parts:
            parts.append("subtle camera drift")
    text = " while ".join(parts) if len(parts) <= 2 else ", ".join(parts[:-1]) + " and " + parts[-1]
    return {"text": text, "kind": kind, "moving": parts[0] != "static camera", "subject_motion": round(subject, 3),
            "speed": round(max(abs(dx), abs(dy), abs(zoom)), 3)}


def action_views(shots: list[dict], plan: list[list[float]], budget_left: int) -> list[list[float]]:
    """Short shots where the subject clearly moves get a look at their start and end, so a change of action (a raised
    arm, a turn, starting to walk) is described instead of one frozen moment. Long shots already have parts."""
    out: list[list[float]] = [[] for _ in shots]
    for i, s in enumerate(shots):
        f, dur = s.get("features") or {}, float(s.get("duration") or 0)
        if plan[i] or dur < 1.5 or float(f.get("local_motion_ratio") or 0) < 0.06 or budget_left < 2:
            continue
        start = float(s.get("start") or 0)
        out[i] = [round(start + dur * 0.15, 2), round(start + dur * 0.85, 2)]
        budget_left -= 2
    return out


# Retake risk: what AI video models reliably get wrong, measured or flagged per scene, with a fix the creator can act on.
RISK_RULES = {
    "camera_move": ("medium", "Camera move ({cam})", "Models drift on camera moves. Kling 3 / Veo 3 follow them best; on open models, keep it slow or split into a static shot plus a push-in."),
    "fast_camera": ("high", "Fast camera move ({cam})", "Fast moves smear. Slow it down in the prompt, or cut it into two shorter shots."),
    "fast_action": ("high", "Fast subject motion", "Fast action warps bodies. Shorten the shot to 2-3 s, or use a model strong at motion (Kling 3, Seedance)."),
    "hands_props": ("medium", "Hands holding or using an object", "Generate the first frame with the object already in hand, and name the hand (left/right) in both prompts."),
    "many_characters": ("medium", "{n} characters in frame", "Attach one reference image per character in the cast; models swap faces when only one is given."),
    "small_figures": ("low", "Small figures in a wide shot", "Faces will not hold at this size; fine for silhouettes and walking figures."),
    "text_on_screen": ("medium", "On-screen text", "Video models garble text. Add titles and captions in the edit instead."),
    "lip_sync": ("high", "Speaking to camera (lip-sync)", "Video models do not sync lips reliably. Use a talking-head / lip-sync tool for this shot."),
    "shallow_focus": ("low", "Shallow-focus close-up", "Describe the subject plainly (it was read from a blurry frame); expect the background blur to vary."),
    "long_shot": ("medium", "{d:.0f} s shot", "Longer than most models generate in one go (5-10 s). Split it into shorter shots."),
}
_LEVEL = {"low": 1, "medium": 2, "high": 3}


def scene_risk(scene: dict, cam: dict | None, flags: list[str]) -> dict:
    """Retake risk for one scene: level, reasons and tips, from measured camera/motion and the vision pass's flags."""
    hit: list[tuple[str, dict]] = []
    # Calibrated to what today's models handle: slow moves are fine (no risk, the wording is still given), steady moves
    # sometimes drift, only genuinely fast ones (over ~1/3 of the frame per second) or handheld shake smear.
    if cam and cam.get("moving"):
        sp = cam.get("speed", 0)
        if sp >= 0.35 or cam.get("kind") == "handheld_like":
            hit.append(("fast_camera", {"cam": cam["text"]}))
        elif sp >= 0.05:
            hit.append(("camera_move", {"cam": cam["text"]}))
    if cam and cam.get("subject_motion", 0) >= 0.2:
        hit.append(("fast_action", {}))
    n = len(scene.get("cast") or [])
    if n >= 3:
        hit.append(("many_characters", {"n": n}))
    d = scene.get("duration")
    if isinstance(d, (int, float)) and d > 10:
        hit.append(("long_shot", {"d": d}))
    for fl in flags:
        if fl in RISK_RULES and fl not in {k for k, _ in hit} and not (fl == "fast_action" and any(k == "fast_action" for k, _ in hit)):
            hit.append((fl, {"n": n}))
    if not hit:
        return {"level": "low", "reasons": [], "tips": [], "tools": "Any model handles this shot."}
    level = max((RISK_RULES[k][0] for k, _ in hit), key=_LEVEL.get)
    tools = ("Best on Kling 3 or Veo 3 (stronger camera and motion control)." if any(k in ("camera_move", "fast_camera", "fast_action") for k, _ in hit)
             else "A lip-sync tool for the face, any model for the rest." if any(k == "lip_sync" for k, _ in hit) else "Any model, with the tips above.")
    return {"level": level, "reasons": [RISK_RULES[k][1].format(**kw) for k, kw in hit], "tips": [RISK_RULES[k][2] for k, _ in hit], "tools": tools}


# Clip lengths each tool offers (seconds). A scene is generated as the fewest clips that cover it, each at the shortest
# setting that fits: credits are charged by length, so a 3.4 s scene is never generated as a 10 s clip.
TOOL_LENGTHS = {"kling": (5, 10), "veo3": (4, 6, 8), "hailuo": (6, 10)}


def tool_plan(duration: float | None, lengths: tuple[int, ...]) -> list[int]:
    if not isinstance(duration, (int, float)) or duration <= 0:
        return [lengths[0]]
    longest = max(lengths)
    n = max(1, math.ceil(duration / longest - 1e-9))
    each = duration / n
    return [next((x for x in sorted(lengths) if x >= each - 1e-9), longest)] * n


# The measured move in each tool's own camera vocabulary (Hailuo's director model takes bracketed commands).
_CAM_VOCAB = {
    "track left": ("camera tracks left", "lateral tracking shot moving left (truck left)", "[Truck left]"),
    "track right": ("camera tracks right", "lateral tracking shot moving right (truck right)", "[Truck right]"),
    "crane up": ("camera cranes up", "crane shot rising (pedestal up)", "[Pedestal up]"),
    "crane down": ("camera cranes down", "crane shot descending (pedestal down)", "[Pedestal down]"),
    "push in": ("camera pushes in", "dolly in", "[Push in]"),
    "pull back": ("camera pulls back", "dolly out", "[Pull out]"),
    "handheld shake": ("handheld camera shake", "handheld camera", "[Shake]"),
    "static camera": ("static camera, locked off", "static locked-off shot", "[Static shot]"),
    "subtle camera drift": ("subtle slow camera drift", "subtle slow drift", "[Static shot]"),
}


def camera_for_tools(text: str | None) -> dict | None:
    """'steady crane down while pull back' -> {"kling": "steady camera cranes down while camera pulls back", "veo3": ..., "hailuo": "[Pedestal down] [Pull out]"}."""
    if not text:
        return None
    kling, veo, hailuo = [], [], []
    for part in re.split(r"\s+while\s+|,\s*|\s+and\s+", text):
        part = part.strip()
        speed = next((w for w in ("slow", "steady", "fast") if part.startswith(w + " ")), "")
        move = part[len(speed):].strip()
        if move not in _CAM_VOCAB:
            continue
        k, v, h = _CAM_VOCAB[move]
        kling.append(f"{speed} {k}".strip()); veo.append(f"{speed} {v}".strip()); hailuo.append(h)
    if not kling:
        return None
    return {"kling": " while ".join(kling), "veo3": ", ".join(veo), "hailuo": " ".join(dict.fromkeys(hailuo))}


def vision_flags(vision_scenes: list[dict]) -> dict[str, list[str]]:
    """Risk flags per scene id from the vision pass. A shot seen at its start and end can come back as two entries with
    the same id: their flags are combined, not overwritten. A character holding something counts as hands_props even
    when the model listed the prop but forgot the flag."""
    out: dict[str, list[str]] = {}
    for v in vision_scenes:
        k = str(v.get("id"))
        fl = [str(x) for x in (v.get("flags") or []) if isinstance(x, str)]
        if any(isinstance(x, str) and x.strip() for x in (v.get("held_props") or [])):
            fl.append("hands_props")
        out[k] = list(dict.fromkeys(out.get(k, []) + fl))
    return out


def apply_measured_camera(scenes: list[dict], shots: list[dict], vision_scenes: list[dict]) -> None:
    """Each scene gets its shot's measured camera move and a retake-risk rating (parts of a long shot share the shot's
    measurement); the vision pass's flags for that scene id feed the risk."""
    shots = shots[:120]
    by_index = {str(s.get("index", i + 1)): s for i, s in enumerate(shots)}
    flags = vision_flags(vision_scenes)
    for sc in scenes:
        m = _SHOT_ID.match(str(sc.get("id", "")).strip())
        cam = camera_words((by_index.get(m.group(1)) or {}).get("features")) if m else None
        if cam:
            sc["camera_measured"] = cam["text"]
            by_tool = camera_for_tools(cam["text"])
            if by_tool:
                sc["camera_by_tool"] = by_tool
        sc["tool_clips"] = {tool: tool_plan(sc.get("duration"), lengths) for tool, lengths in TOOL_LENGTHS.items()}
        sc["risk"] = scene_risk(sc, cam, flags.get(str(sc.get("id")), []))


def s2_vision(job: Job, s1: dict) -> dict:
    shots = (s1["breakdown"].get("shots") or [])[:120]
    frames: list[tuple[str, str, Path]] = []
    parts_dir = s1["dir"] / "parts"; parts_dir.mkdir(exist_ok=True)
    video = s1.get("video")
    plan = plan_parts(shots)
    actions = action_views(shots, plan, max(0, FRAME_BUDGET - sum(max(1, len(w)) for w in plan)))
    for i, (s, times) in enumerate(zip(shots, plan)):
        sid = str(s.get("index", i + 1))
        cam = camera_words(s.get("features"))
        note = f" (measured camera: {cam['text']}{'; the subject moves' if cam['subject_motion'] >= 0.06 else ''})" if cam else ""
        p = s1["dir"] / "shots" / f"{s.get('id') or f'shot_{i + 1:03d}'}.jpg"
        got = [(f"{sid}.{k + 1}", t, _part_frame(video, t, parts_dir / f"{sid}_{k + 1}.jpg")) for k, t in enumerate(times)] if times and video else []
        got = [(label, t, f) for label, t, f in got if f]
        acts = [(t, _part_frame(video, t, parts_dir / f"{sid}_act{k}.jpg")) for k, t in enumerate(actions[i])] if actions[i] and video else []
        acts = [(t, f) for t, f in acts if f]
        if got:
            n = len(got)
            frames += [(f"{sid}, part {k + 1} of {n} (id {label}){note}", mmss(t), f) for k, (label, t, f) in enumerate(got)]
        elif len(acts) == 2:
            frames += [(f"{sid} ({w} of the shot; one scene: describe what changes){note}", mmss(t), f) for w, (t, f) in zip(("start", "end"), acts)]
        elif p.exists():
            frames.append((f"{sid}{note}", mmss(s.get("start", 0)), p))
    body, version, _ = template("vision-scenes")
    batches = [frames[i:i + VISION_BATCH] for i in range(0, len(frames), VISION_BATCH)] or [[]]

    def one(batch: list[tuple[str, str, Path]]) -> dict:
        content: list[dict] = [{"type": "text", "text": "Offline structural analysis (context):\n" + s1["video_md"][:6000]}]
        for sid, at, p in batch:
            content += [{"type": "text", "text": f"Shot {sid} at {at}"}, {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{_frame_b64(p)}"}}]
        try:
            text, _ = chat(job.budget, "vision", "vision", [{"role": "system", "content": body}, {"role": "user", "content": content}],
                           json_mode=True, template="vision-scenes", version=version)
            return parse_json(text)
        except ModelError as e:
            if len(batch) > SPLIT_FRAMES:
                # Every model refused or failed the whole batch: a safety block set off by one frame, or a fallback
                # model's image limit (Qwen3-VL fails at 40 images, Llama 4 at 20). Smaller requests fit, and a refusal
                # then costs only its own few frames.
                LOG.warning("vision batch of %d refused for job %s (%s); retrying in parts of %d", len(batch), job.id, str(e)[:120], SPLIT_FRAMES)
                merged: dict = {"scenes": [], "hook_notes": ""}
                for k in range(0, len(batch), SPLIT_FRAMES):
                    part = one(batch[k:k + SPLIT_FRAMES])
                    merged["scenes"] += part.get("scenes") or []
                    merged["hook_notes"] = merged["hook_notes"] or part.get("hook_notes") or ""
                return merged
            LOG.warning("vision batch skipped for job %s: %s", job.id, str(e)[:200])  # the blueprint is written without it
            return {}
        except ValueError:
            LOG.warning("vision batch returned no JSON for job %s", job.id)
            return {}

    # Batches go out in parallel (network-bound); progress is written here, on the calling thread, as each returns.
    results: list[dict] = [{}] * len(batches)
    job.progress("S2", f"Taking it apart… scene 0 of {len(frames)}.", {"done": 0, "total": len(frames)})
    with ThreadPoolExecutor(max_workers=min(3, len(batches))) as pool:
        futures = {pool.submit(one, b): i for i, b in enumerate(batches)}
        done = 0
        for f in as_completed(futures):
            results[futures[f]] = f.result()
            done += len(batches[futures[f]])
            job.progress("S2", f"Taking it apart… scene {done} of {len(frames)}.", {"done": done, "total": len(frames)})
    scenes: list[dict] = []; hook = ""
    for out in results:
        scenes += out.get("scenes") or []
        hook = hook or out.get("hook_notes") or ""
    return {"scenes": scenes, "hook_notes": hook}


def s2_toon(job: Job, video: Path, s1: dict, announce: bool = True) -> dict | None:
    """Drama layer (characters, speakers, beats, emotion) with rea-toon. Consent-gated, stage-capped, never fatal.
    rea-toon reuses S1's rea-video breakdown (it skips its own survey/decompose when decomp/breakdown.json exists), so the
    video is decomposed once per job."""
    if not CONFIG.toon_enabled or not job.toon_route:
        return None
    if announce:  # off when it runs alongside the scene pass (another thread owns progress)
        job.progress("S2", "Reading the characters and the drama", None)
    base = job.toon_route(job.budget)
    work = job.work / "toon"
    shutil.copytree(s1["dir"], work / "decomp", dirs_exist_ok=True)
    # pipeline.toon_fast: rea-toon's perceive + breakdown without the passes a blueprint never reads and without its
    # report (profiled: 20.5 min -> 45 s on a 101 s video; the report step also failed on any non-drama video).
    try:
        r = run([sys.executable, "-m", "pipeline.toon_fast", str(work), "--source", str(video), "--lang", "en",
                 "--workers", str(max(3, CONFIG.workers)), "--title", job.title or "video"],
                timeout=CONFIG.toon_timeout_seconds, cwd=Path(__file__).resolve().parents[1],
                env={"REA_TOON_VLM_BASE_URL": base, "REA_TOON_VLM_API_KEY": "proxy", "REA_TOON_VLM_MODEL": "auto", "REA_TOON_BACKEND": "api",
                     "REA_VIDEO_BIN": shutil.which("rea-video") or "rea-video"})
    except subprocess.TimeoutExpired:
        LOG.warning("rea-toon exceeded %ss for job %s; delivering without the drama layer", CONFIG.toon_timeout_seconds, job.id)
        return None
    md = work / "VIDEO.md"
    if r.returncode != 0 or not md.is_file():
        LOG.warning("rea-toon skipped for job %s (exit %s): %s", job.id, r.returncode, " | ".join((r.stderr or "").strip().splitlines()[-2:])[:300])
        return None
    story = work / "story.json"
    return {"video_md": toon_layers(work), "story": json.loads(story.read_text(encoding="utf-8")) if story.is_file() else None}


TOON_LAYERS = ("video/content.md", "video/cast.md", "video/timeline.md", "video/scenes.md")


def toon_layers(work: Path, limit: int = 12000) -> str:
    """What the blueprint writer reads from the drama layer: the beats and story (content), the characters (cast),
    who says what per shot (timeline) and the scenes, in that order. VIDEO.md itself is only an index of these."""
    out = ""
    for name in TOON_LAYERS:
        p = work / name
        if p.is_file():
            out += f"\n\n<!-- rea-toon {name} -->\n" + p.read_text(encoding="utf-8")
    return (out or (work / "VIDEO.md").read_text(encoding="utf-8"))[:limit]


# ── S3 / S4 ──────────────────────────────────────────────────────────────────────────────────────────────────────────
def s3_synthesis(job: Job, s1: dict, vision: dict, transcript: dict, toon: dict | None, duration: int) -> dict:
    job.progress("S3", "Writing your blueprint", None)
    body, version, _ = template("retention-synthesis")
    palette = measure_palette(s1["dir"] / "shots")
    ctx = {"duration_sec": duration, "title_hint": job.title, "structural_breakdown": (s1["video_md"] + s1["layers"])[:30000], "measured_palette": palette,
           "scenes": vision.get("scenes", []), "hook_notes": vision.get("hook_notes", ""), "transcript": transcript,
           "drama_layer": (toon or {}).get("video_md", "")[:12000] if toon else ""}
    messages = [{"role": "system", "content": body}, {"role": "user", "content": json.dumps(ctx, ensure_ascii=False)}]
    text, data = chat(job.budget, "synthesis", "synthesis", messages, json_mode=True, template="retention-synthesis", version=version)
    if finish_reason(data) == "length":  # cut off at the output limit: the repair pass below asks for the whole object again
        LOG.warning("synthesis for job %s hit the output limit (%s chars)", job.id, len(text))
    try:
        bp = normalize_blueprint(parse_json(text))
        validate_blueprint(bp)
    except (ValueError, Exception) as e:  # one repair attempt, inside the same cost ceiling
        messages += [{"role": "assistant", "content": text[:20000]}, {"role": "user", "content": f"That was not valid ({str(e)[:200]}). Return the corrected JSON object only."}]
        text, _ = chat(job.budget, "synthesis", "synthesis", messages, json_mode=True, template="retention-synthesis", version=version)
        bp = normalize_blueprint(parse_json(text))
        validate_blueprint(bp)
    bp["meta"]["template_version"] = f"retention-synthesis {version} {PIPELINE}"
    merge_duplicate_scenes(bp)
    added = backfill_scenes(bp, vision.get("scenes") or [])
    if added:
        LOG.warning("job %s: %d scenes missing from the blueprint were added back from the vision pass", job.id, added)
    apply_cast(bp)
    timed = apply_exact_times(bp["scenes"], s1["breakdown"].get("shots") or [])
    apply_measured_camera(bp["scenes"], s1["breakdown"].get("shots") or [], vision.get("scenes") or [])
    card = bp.get("style") if isinstance(bp.get("style"), dict) else {}
    bp["style"] = {**{k: str(card.get(k) or "") for k in ("render", "proportions", "shading", "lighting", "lens", "motion_feel")}, "palette": palette}
    LOG.info("job %s: %d/%d scenes timed from measured cuts, palette %s", job.id, timed, len(bp["scenes"]), [c["name"] for c in palette])
    bp["meta"]["duration_sec"] = duration
    return bp


FORMAT_BATCH = 8  # scenes per S4 call: models stop early on long scene lists, and a short reply always fits the cap
SCENE_KEYS = ("veo3_json", "kling", "hailuo", "first_frame", "motion")


def _as_text(x: Any) -> str:
    if isinstance(x, str):
        return x
    if isinstance(x, dict):
        return str(x.get("prompt") or x.get("text") or json.dumps(x, ensure_ascii=False))
    return str(x)


def _fallback_scene(s: dict, chars: list[dict]) -> dict:
    """Prompts built straight from the blueprint, used for any scene the model left out."""
    look = "; ".join(c.get("consistency_prompt", "") for c in chars if c.get("consistency_prompt"))
    shot, motion, what = s.get("shot", ""), s.get("motion", ""), s.get("on_screen", "")
    line = ", ".join(x for x in (f"{shot}: {what}" if shot else what, motion, look) if x)
    dur = s.get("duration")
    return {"veo3_json": {"scene": str(s.get("id", "")), "prompt": {"subject": what, "action": s.get("narration_summary", ""), "setting": "", "camera": ", ".join(x for x in (shot, motion) if x),
                          "lighting": "", "style": look, "duration_sec": int(dur) if isinstance(dur, (int, float)) and 0 < dur <= 10 else 8, "audio": ""}},
            "kling": f"{line}, {int(dur) if isinstance(dur, (int, float)) and 0 < dur <= 10 else 5} s",
            "hailuo": ", ".join(x for x in (motion, what, look) if x),
            "first_frame": ", ".join(x for x in (f"{shot} still frame" if shot else "still frame", what, cast_look(s, chars)) if x),
            "motion": ", ".join(x for x in (s.get("camera_measured") or motion or "subtle camera movement", f"the action continues: {s.get('narration_summary', '')}" if s.get("narration_summary") else "") if x)}


def cast_look(s: dict, chars: list[dict]) -> str:
    """The fixed look of the characters in this scene (its cast), for prompts that must keep them consistent."""
    cast = set(s.get("cast") or [])
    return "; ".join(c.get("consistency_prompt", "") for c in chars if c.get("consistency_prompt") and (not cast or c.get("name") in cast))


def _fallback_global(bp: dict) -> dict:
    v = bp.get("voiceover_spec", {})
    pace = f" Pace: {int(v['pace_wpm'])} wpm." if isinstance(v.get("pace_wpm"), (int, float)) else ""
    return {"midjourney_char_refs": [f"{c.get('consistency_prompt') or c.get('look', '')}, character reference sheet, front and side view, plain background --ar 2:3" for c in bp.get("characters", [])],
            "capcut_checklist": list(bp.get("edit_notes", [])),
            "elevenlabs": f"Voice: {v.get('voice', '')}. Tone: {v.get('tone', '')}.{pace} " + " ".join(v.get("notes", []))}


def _format_call(job: Job, body: str, version: str, bp: dict, batch: list[dict], first: bool) -> dict:
    ask = {"characters": bp.get("characters", []), "style": bp.get("style", {}), "scenes": batch, "voiceover_spec": bp.get("voiceover_spec", {}),
           "note": f"Write exactly {len(batch)} prompts in each of veo3_json, kling, hailuo, first_frame and motion: one per scene above, in order."
                   + ("" if first else " Leave capcut_checklist, midjourney_char_refs and elevenlabs empty.")}
    try:
        text, _ = chat(job.budget, "formatting", "formatting", [{"role": "system", "content": body}, {"role": "user", "content": json.dumps(ask, ensure_ascii=False)}],
                       json_mode=True, template="platform-formatting", version=version)
        out = parse_json(text)
        return out.get("platform_prompts", out) if isinstance(out, dict) else {}
    except (ValueError, ModelError) as e:
        LOG.warning("S4 prompts for job %s: model reply unusable (%s); building those prompts from the blueprint", job.id, str(e)[:120])
        return {}
    except CostLimitExceeded:
        # The job reached its cost ceiling after the blueprint was written (a long video: drama layer + big synthesis).
        # The blueprint is paid for: deliver it with prompts built from its own scenes and characters, not a failure.
        LOG.warning("S4 prompts for job %s: cost ceiling reached; building the prompts from the blueprint", job.id)
        return {}


def enforce_tool_fields(scenes: list[dict], pp: dict) -> None:
    """Measured facts the model must not drop: Veo's camera field and clip length, Hailuo's bracketed camera commands,
    and Kling's length, written in by code after the model's prompts."""
    for i, sc in enumerate(scenes):
        cam, clips = sc.get("camera_by_tool") or {}, sc.get("tool_clips") or {}
        if i < len(pp.get("veo3_json", [])) and isinstance(pp["veo3_json"][i], dict):
            body = pp["veo3_json"][i].setdefault("prompt", {})
            if isinstance(body, dict):
                if cam.get("veo3"):
                    body["camera"] = cam["veo3"] + (f"; {body['camera']}" if body.get("camera") and cam["veo3"] not in str(body["camera"]) else "")
                if clips.get("veo3"):
                    body["duration_sec"] = clips["veo3"][0]
        if i < len(pp.get("hailuo", [])) and cam.get("hailuo") and not str(pp["hailuo"][i]).lstrip().startswith("["):
            pp["hailuo"][i] = f"{cam['hailuo']} {pp['hailuo'][i]}"
        if i < len(pp.get("kling", [])) and clips.get("kling"):
            k = re.sub(r"(Duration:\s*)?\b\d+(\.\d+)?\s*(s|sec|seconds)\.?\s*$", "", str(pp["kling"][i]).rstrip()).rstrip(" ,.")
            n, each = len(clips["kling"]), clips["kling"][0]
            d = sc.get("duration")
            trim = f", trim to {round(d / n, 1)} s" if isinstance(d, (int, float)) and each - d / n >= 0.5 else ""
            pp["kling"][i] = f"{k}. {each} s" + (f" (generate {n} clips of {each} s{trim})" if n > 1 else f" ({trim[2:]})" if trim else "")


def s4_formatting(job: Job, bp: dict) -> dict:
    """Per-platform prompts, in batches of scenes. Never empty: anything the model leaves out is built from the blueprint."""
    job.progress("S4", "Formatting prompts for your tools", None)
    body, version, _ = template("platform-formatting")
    scenes, chars = bp.get("scenes", []), bp.get("characters", [])
    pp: dict[str, Any] = {k: [] for k in SCENE_KEYS}
    batches = [scenes[i:i + FORMAT_BATCH] for i in range(0, len(scenes), FORMAT_BATCH)] or [[]]
    head: dict = {}
    for n, batch in enumerate(batches):
        got = _format_call(job, body, version, bp, batch, n == 0)
        if n == 0:
            head = got
        for k in SCENE_KEYS:
            items = [x for x in (got.get(k) or []) if x][:len(batch)] if isinstance(got.get(k), list) else []
            items = [x if k == "veo3_json" else _as_text(x) for x in items]
            items += [_fallback_scene(s, chars)[k] for s in batch[len(items):]]
            pp[k] += items
    enforce_tool_fields(scenes, pp)
    fb = _fallback_global(bp)
    mj = [_as_text(x) for x in (head.get("midjourney_char_refs") or []) if x] if isinstance(head.get("midjourney_char_refs"), list) else []
    pp["midjourney_char_refs"] = mj[:len(chars)] + fb["midjourney_char_refs"][len(mj):]
    cc = head.get("capcut_checklist")
    pp["capcut_checklist"] = [_as_text(x) for x in cc if x] if isinstance(cc, list) and cc else fb["capcut_checklist"]
    el = head.get("elevenlabs")
    pp["elevenlabs"] = (el if isinstance(el, str) else json.dumps(el, ensure_ascii=False) if el else "") or fb["elevenlabs"]
    bp["platform_prompts"] = strip_notes(pp)
    for c in chars:
        if isinstance(c.get("consistency_prompt"), str):
            c["consistency_prompt"] = strip_notes(c["consistency_prompt"])
    return normalize_blueprint(bp)


# ── S5 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
THUMB_COLS = 10


def _scene_time(sc: dict) -> float | None:
    """The middle of a scene, in seconds, from start_sec/duration (or a 'm:ss' start)."""
    st = sc.get("start_sec")
    if not isinstance(st, (int, float)):
        m = re.match(r"^(\d+):(\d{1,2})(?:\.(\d+))?$", str(sc.get("start") or "").strip())
        if not m:
            return None
        st = int(m.group(1)) * 60 + int(m.group(2))
    d = sc.get("duration") if isinstance(sc.get("duration"), (int, float)) else 0
    return float(st) + max(0.0, float(d)) / 2


def thumb_sheet(video: Path | None, scenes: list[dict], out: Path, duration: float | None = None) -> dict | None:
    """One small frame from the middle of every scene, tiled into a single JPEG (10 per row) so the blueprint page loads
    one image. Frames come from the creator's own upload and stay in their private package. Returns the layout, or None."""
    from PIL import Image
    if not video or not Path(video).exists() or not scenes:
        return None
    probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", str(video)],
                           capture_output=True, text=True, timeout=60).stdout.strip().split("x")
    try:
        vw, vh = int(probe[0]), int(probe[1])
    except (ValueError, IndexError):
        return None
    tw, th = (192, 108) if vw >= vh else (108, 192)
    scenes = scenes[:200]
    cols = min(THUMB_COLS, len(scenes)); rows = (len(scenes) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tw, rows * th), (11, 13, 12))
    tmp = out / "thumb_frame.jpg"; made = 0
    for i, sc in enumerate(scenes):
        t = _scene_time(sc)
        if t is None:
            continue
        if duration:
            t = min(t, max(0.0, duration - 0.1))
        r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t:.2f}", "-i", str(video), "-frames:v", "1",
                            "-vf", f"scale={tw}:{th}:force_original_aspect_ratio=decrease,pad={tw}:{th}:(ow-iw)/2:(oh-ih)/2:color=0x0b0d0c", str(tmp)],
                           capture_output=True, timeout=60)
        if r.returncode == 0 and tmp.exists():
            with Image.open(tmp) as im:
                sheet.paste(im.convert("RGB"), ((i % cols) * tw, (i // cols) * th)); made += 1
            tmp.unlink()
    if not made:
        return None
    sheet.save(out / "thumbs.jpg", quality=78, optimize=True)
    return {"cols": cols, "rows": rows, "w": tw, "h": th, "n": len(scenes)}


def link_failure_message(url: str, stderrs: list[str]) -> str:
    """What to tell the customer when a link can't be downloaded. A site that reports the video as unavailable (private,
    deleted, region-locked, or refused to our servers: TikTok's 'status code 10240') gets a message that says so."""
    text = " ".join(stderrs).lower()
    if "video not available" in text or "status code 10240" in text or "private video" in text or "not available in your country" in text:
        host = (re.sub(r"^https?://(www\.|m\.|vm\.|vt\.)?", "", url or "").split("/")[0].split(".")[0] or "The site")
        site = {"tiktok": "TikTok", "instagram": "Instagram", "facebook": "Facebook", "x": "X", "twitter": "X", "vimeo": "Vimeo"}.get(host.lower(), host.capitalize())
        return COPY["link_unavailable"].format(site=site)
    return COPY["link_failed"]


def s5_package(job: Job, payload: dict, s1: dict, kind: str, video: Path | None = None) -> dict:
    from .package import blueprint_markdown, render_pdf, prompts_files
    job.progress("S5", "Packaging your files", None)
    out = job.work / "package"; out.mkdir(exist_ok=True)
    base = f"{job.workspace_id}/{job.video_id}/{job.id}"
    files: dict[str, tuple[Path, str]] = {}
    try:
        layout = thumb_sheet(video, payload.get("scenes") or [], out, (payload.get("meta") or {}).get("duration_sec"))
    except Exception:  # noqa: BLE001  thumbnails are a nicety; never fail a delivery over them
        LOG.warning("scene thumbnails skipped", exc_info=True); layout = None
    if layout:
        payload["thumbs"] = layout
        files["thumbs"] = (out / "thumbs.jpg", "image/jpeg")
    (out / "blueprint.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    files["json"] = (out / "blueprint.json", "application/json")
    (out / "BLUEPRINT.md").write_text(blueprint_markdown(payload, kind), encoding="utf-8")
    files["md"] = (out / "BLUEPRINT.md", "text/markdown")
    render_pdf(payload, kind, out / "Blueprint.pdf")
    files["pdf"] = (out / "Blueprint.pdf", "application/pdf")
    if kind == "blueprint":
        with zipfile.ZipFile(out / "prompts.zip", "w", zipfile.ZIP_DEFLATED) as z:
            for name, content in prompts_files(payload).items():
                z.writestr(f"prompts/{name}", content)
        files["prompts"] = (out / "prompts.zip", "application/zip")
    if (s1["dir"] / "VIDEO.md").exists():
        files["video_md"] = (s1["dir"] / "VIDEO.md", "text/markdown")
    if (s1["dir"] / "report.html").exists():
        files["report"] = (s1["dir"] / "report.html", "text/html")
    names = {"json": "blueprint.json", "md": "BLUEPRINT.md", "pdf": "Blueprint.pdf", "prompts": "prompts.zip", "video_md": "VIDEO.md", "report": "report.html", "thumbs": "thumbs.jpg"}
    package = {}
    for key, (path, ctype) in files.items():
        package[key] = storage.upload(storage.PACKAGES, f"{base}/{names[key]}", path, ctype)
    return package


def job_cost_error(e: Exception) -> bool:
    return isinstance(e, CostLimitExceeded)


__all__ = ["Job", "JobRejected", "COPY", "s0_ingest", "s1_breakdown", "breakdown_payload", "s2_perception", "s2_vision", "s2_toon",
           "s3_synthesis", "s4_formatting", "s5_package", "template", "ModelError", "CostLimitExceeded", "LedgerProxy"]
