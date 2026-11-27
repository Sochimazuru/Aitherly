"""Brand images: 3 style references, then 14 images per character, each checked for "same character, on style".

Order: the owner approves the style references first (`refs: approved` in brand/Brand.md). Each character's front view
is made first and attached to every later image of that character. Every image gets up to 3 generations; the first
that passes the check is kept; otherwise the best one is kept and listed under "Needs a look". An image no model would
make is listed under "Failed" and retried on the next run. Finished images are never regenerated, so a run stopped by
its budget resumes where it stopped."""
from __future__ import annotations

import io
import json
import re
from pathlib import Path

from PIL import Image

from .. import llm
from ..cli import command
from ..config import Config
from ..ledger import Ledger
from ..vault import read_frontmatter
from .spec import run_ledger

PROMPTS = Path(__file__).resolve().parent / "prompts"
STYLE_SCENES = ["a tech scene: a friendly computer chip character next to a server rack",
                "a space scene: a small planet, a ringed gas giant and stars",
                "an everyday scene: a phone, a city street and a satellite overhead"]
SHEET = {"views": ["front", "side", "back"],
         "poses": ["idle", "pointing", "walking", "thinking", "surprised-jump", "presenting"],
         "expressions": ["happy", "curious", "surprised", "worried", "proud"]}
TRIES = 3


def _items() -> list[tuple[str, str]]:
    """(file stem, shot description), front view first."""
    out = [(v, f"{v} view, neutral standing pose") for v in SHEET["views"]]
    out += [(f"pose-{p}", f"front view, pose: {p.replace('-', ' ')}") for p in SHEET["poses"]]
    out += [(f"expr-{e}", f"front view, upper body close-up, expression: {e}") for e in SHEET["expressions"]]
    return out


def _spec(vault: Path) -> dict:
    return json.loads((Path(vault) / "brand/spec.json").read_text())


def _style_vars(spec: dict) -> dict:
    return {"palette": ", ".join(f"{c['name']} {c['hex']} ({c['role']})" for c in spec["palette"]),
            "line_weight": spec["line_weight_px"], "corner_style": spec["corner_style"], "tone": spec["tone"]}


def _save(data: bytes, png_path: Path, cutout=None) -> None:
    png_path.parent.mkdir(parents=True, exist_ok=True)
    img = Image.open(io.BytesIO(data)).convert("RGBA")
    if cutout:
        img = cutout(img)
    img.save(png_path, "PNG")
    prev = img.copy()
    prev.thumbnail((512, 512))
    prev.save(png_path.with_suffix(".webp"), "WEBP", quality=85)


def _style_refs(vault: Path) -> list[Path]:
    return sorted((Path(vault) / "brand/assets/style").glob("ref-*.webp"))


def make_style_refs(cfg: Config, ledger: Ledger, vault: Path, *, image=llm.image) -> list[Path]:
    vault = Path(vault)
    spec, out_dir = _spec(vault), vault / "brand/assets/style"
    tmpl = (PROMPTS / "style_ref.md").read_text()
    paths = []
    for i, scene in enumerate(STYLE_SCENES, 1):
        target = out_dir / f"ref-{i}.webp"
        if not target.exists():
            for attempt in range(TRIES):
                try:
                    r = image(cfg, ledger, stage="brand_refs", prompt=tmpl.format(scene=scene, **_style_vars(spec)), estimate_usd=0.06)
                    break
                except llm.NoImage:
                    if attempt == TRIES - 1:
                        raise
            out_dir.mkdir(parents=True, exist_ok=True)
            Image.open(io.BytesIO(r.images[0])).convert("RGB").save(target, "WEBP", quality=90)
        paths.append(target)
    return paths


def check_image(cfg: Config, ledger: Ledger, img: Path, refs: list[Path], expect: str, *, chat=llm.chat) -> dict:
    front = any(p.name == "front.png" for p in refs)
    prompt = (PROMPTS / "check.md").read_text().format(expect=expect, front_note=" and the character's front view (last)" if front else "")
    try:
        r = chat(cfg, ledger, role="vision", stage="brand_check", messages=[{"role": "user", "content": prompt}],
                 images=[img, *refs], json_mode=True, estimate_usd=0.01)
    except llm.ModelError as e:
        return {"same_character": False, "style_match": 1, "defects": [f"checker unavailable: {e}"[:160]]}
    try:
        c = llm.parse_json(r.text)
    except ValueError:
        return {"same_character": False, "style_match": 1, "defects": ["checker gave no readable answer"]}
    m = re.match(r"\s*(\d)", str(c.get("style_match", "")))
    major = c.get("major") if "major" in c else c.get("defects")  # older answers used one "defects" list
    return {"same_character": c.get("same_character") is True, "style_match": max(1, min(5, int(m.group(1)))) if m else 1,
            "defects": [str(d) for d in (major or [])], "minor": [str(d) for d in (c.get("minor") or [])]}


def passes(c: dict) -> bool:
    return c["same_character"] and c["style_match"] >= 4 and not c["defects"]


def _score(c: dict) -> float:
    return c["style_match"] + (3 if c["same_character"] else 0) - len(c["defects"])


def _status_path(vault: Path) -> Path:
    return Path(vault) / "brand/assets/cast/status.json"


def _load_status(vault: Path) -> dict:
    p = _status_path(vault)
    return json.loads(p.read_text()) if p.exists() else {}


def _save_status(vault: Path, status: dict) -> None:
    p = _status_path(vault)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(status, indent=1, sort_keys=True) + "\n")


REMBG_MODEL = "u2net"  # Apache-2.0, 176 MB. rembg's default (BRIA RMBG-2.0) is non-commercial and 1 GB: never use it.
_SESSION: dict = {}


def _rembg(img: Image.Image) -> Image.Image:
    from rembg import new_session, remove  # imported lazily: it loads a model on first use
    if "s" not in _SESSION:
        _SESSION["s"] = new_session(REMBG_MODEL)
    return remove(img, session=_SESSION["s"])


def make_cast(cfg: Config, ledger: Ledger, vault: Path, *, image=llm.image, chat=llm.chat, cutout=_rembg) -> dict[str, list[Path]]:
    vault = Path(vault)
    if read_frontmatter(vault / "brand/Brand.md").get("refs") != "approved":
        raise PermissionError("the style references must be approved first: set `refs: approved` in brand/Brand.md")
    spec, styles = _spec(vault), _style_refs(vault)
    tmpl = (PROMPTS / "character.md").read_text()
    status = _load_status(vault)
    out: dict[str, list[Path]] = {}
    for ch in spec["cast"]:
        cdir = vault / "brand/assets/cast" / ch["id"]
        front = cdir / "front.png"
        out[ch["id"]] = []
        for stem, shot in _items():
            key, target = f"{ch['id']}/{stem}", cdir / f"{stem}.png"
            out[ch["id"]].append(target)
            if target.exists():
                continue
            refs = styles + ([front] if stem != "front" and front.exists() else [])
            prompt = tmpl.format(name=ch["name"], role=ch["role"], personality=ch["personality"], look=ch["look"], shot=shot,
                                 front_note=" and the attached front view of this character" if stem != "front" else "",
                                 **_style_vars(spec))
            expect = f"{ch['name']} ({ch['look']}), {shot}"
            best, best_check = None, None
            cand = cdir / f".candidate-{stem}.png"
            try:
                for _ in range(TRIES):
                    try:
                        r = image(cfg, ledger, stage="brand_cast", prompt=prompt, refs=refs, estimate_usd=0.05)
                        _save(r.images[0], cand)
                    except (llm.NoImage, OSError):  # refused, or an image that won't open: a failed try
                        continue
                    c = check_image(cfg, ledger, cand, refs, expect, chat=chat)
                    if best_check is None or _score(c) > _score(best_check):
                        best, best_check = r.images[0], c
                    if passes(c):
                        break
            finally:  # a budget stop mid-item still keeps the image already paid for
                cand.unlink(missing_ok=True)
                cand.with_suffix(".webp").unlink(missing_ok=True)
                if best is None:
                    status[key] = {"status": "failed", "check": None}
                else:
                    _save(best, target, cutout)
                    status[key] = {"status": "ok" if passes(best_check) else "needs_look", "check": best_check}
                _save_status(vault, status)
            if stem == "front" and not front.exists():
                break  # without a front view the rest can't be matched to the character; retried next run
    return out


def write_review(vault: Path) -> Path:
    vault = Path(vault)
    spec, status = _spec(vault), _load_status(vault)
    lines = ["# Brand review", "", "Links: [[Brand]] · [[style-guide]]", "", "## Palette"]
    lines += [f"- {c['name']} `{c['hex']}` ({c['role']})" for c in spec["palette"]]
    lines += ["", f"Fonts: {spec['fonts']['heading']} (headings), {spec['fonts']['body']} (body)", "", "## Style references"]
    lines += [f"![[{p.name}]]" for p in _style_refs(vault)]
    for ch in spec["cast"]:
        lines += ["", f"## {ch['name']}{' (mascot)' if ch.get('mascot') else ''}"]
        lines += [f"![[{ch['id']}/{stem}.webp]]" for stem, _ in _items() if (vault / f"brand/assets/cast/{ch['id']}/{stem}.png").exists()]
    look = [k for k, v in sorted(status.items()) if v["status"] == "needs_look"]
    failed = [k for k, v in sorted(status.items()) if v["status"] == "failed"]
    lines += ["", "## Needs a look", *([f"- {k}: {'; '.join(status[k]['check']['defects']) or 'style ' + str(status[k]['check']['style_match']) + '/5'}" for k in look] or ["- none"])]
    lines += ["", "## Failed", *([f"- {k}: no model produced it; re-run `brand cast`" for k in failed] or ["- none"])]
    target = vault / "brand/review.md"
    target.write_text("\n".join(lines) + "\n")
    return target


@command("brand", "refs")
def _cli_refs(args, cfg) -> None:
    cfg.require("openrouter_key", "vault_path")
    paths = make_style_refs(cfg, run_ledger(cfg), cfg.vault_path)
    print(f"{len(paths)} style references in {paths[0].parent}. When happy, set `refs: approved` in brand/Brand.md")


@command("brand", "cast")
def _cli_cast(args, cfg) -> None:
    cfg.require("openrouter_key", "vault_path")
    led = run_ledger(cfg)
    try:
        out = make_cast(cfg, led, cfg.vault_path)
        print(f"cast: {sum(len(v) for v in out.values())} images; spent so far ${led.spent():.2f}. Review brand/review.md")
    finally:
        write_review(cfg.vault_path)


@command("brand", "review")
def _cli_review(args, cfg) -> None:
    cfg.require("vault_path")
    print(write_review(cfg.vault_path))
