"""The brand spec: proposed by the writer model, validated against the design's rules, written to the vault."""
from __future__ import annotations

import json
import re
import shutil
from datetime import datetime, timezone
from pathlib import Path

from .. import llm
from ..cli import command
from ..config import Config
from ..ledger import Ledger
from ..vault import write_frontmatter

PROMPTS = Path(__file__).resolve().parent / "prompts"
# SIL Open Font Licence fonts on Google Fonts.
FONTS = {"heading": ["Baloo 2", "Fredoka", "Nunito", "Poppins", "Lexend", "Outfit"],
         "body": ["Nunito", "Inter", "Lexend", "Atkinson Hyperlegible", "Source Sans 3"]}
ROLES = {"background", "primary", "accent", "text"}
HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")
SLUG = re.compile(r"^[a-z][a-z0-9-]{1,23}$")
KIDS = re.compile(r"\b(kids|children)\b", re.I)


def validate_spec(spec: dict) -> list[str]:
    e: list[str] = []
    pal = spec.get("palette") or []
    if not 6 <= len(pal) <= 8:
        e.append(f"palette must have 6 to 8 colours (has {len(pal)})")
    for c in pal:
        if not HEX.match(str(c.get("hex", ""))):
            e.append(f"colour {c.get('name')!r}: hex must look like #RRGGBB")
    missing = ROLES - {c.get("role") for c in pal}
    if missing:
        e.append(f"palette is missing roles: {', '.join(sorted(missing))}")
    fonts = spec.get("fonts") or {}
    for kind in ("heading", "body"):
        if fonts.get(kind) not in FONTS[kind]:
            e.append(f"{kind} font must be one of {FONTS[kind]} (got {fonts.get(kind)!r})")
    lw = spec.get("line_weight_px")
    if not isinstance(lw, (int, float)) or not 2 <= lw <= 8:
        e.append("line_weight_px must be between 2 and 8")
    if spec.get("corner_style") not in {"rounded", "soft", "sharp"}:
        e.append("corner_style must be rounded, soft or sharp")
    if KIDS.search(str(spec.get("tone", ""))):
        e.append("tone: the audience is teens and adults, not kids or children")
    cast = spec.get("cast") or []
    if len(cast) != 4:
        e.append(f"cast must have exactly 4 characters (has {len(cast)})")
    if sum(1 for c in cast if c.get("mascot") is True) != 1:
        e.append("cast must have exactly one mascot")
    ids = [c.get("id", "") for c in cast]
    for c in cast:
        if not SLUG.match(str(c.get("id", ""))):
            e.append(f"character id {c.get('id')!r} must be a lowercase slug")
        for k in ("name", "role", "personality", "look"):
            if not str(c.get(k, "")).strip():
                e.append(f"character {c.get('id')!r} needs a {k}")
    if len(set(ids)) != len(ids):
        e.append("character ids must be unique")
    return e


def summary(spec: dict) -> str:
    lines = ["Links: [[Channel]] · [[style-guide]] · [[review]]", "", f"**Tone:** {spec['tone']}", "", "## Palette"]
    lines += [f"- **{c['name']}** `{c['hex']}`: {c['role']}" for c in spec["palette"]]
    lines += ["", f"## Fonts", f"- Headings: {spec['fonts']['heading']}", f"- Body: {spec['fonts']['body']}",
              "", f"Line weight {spec['line_weight_px']} px, {spec['corner_style']} corners.", "", "## Cast"]
    lines += [f"- **{c['name']}**{' (mascot)' if c.get('mascot') else ''}: {c['role'].rstrip('. ')}. {c['personality'].rstrip('. ')}. Looks: {c['look']}" for c in spec["cast"]]
    return "\n".join(lines) + "\n"


START, END = "<!-- studio:brand:start -->", "<!-- studio:brand:end -->"


def _write_brand_note(note: Path, spec: dict) -> None:
    """Rewrite only the generated block; whatever the owner wrote around it stays."""
    block = f"{START}\n{summary(spec)}{END}"
    text = note.read_text() if note.exists() else "# Brand\n"
    if START in text and END in text:
        text = text.split(START, 1)[0] + block + text.split(END, 1)[1]
    else:
        text = text.rstrip("\n") + "\n\n" + block + "\n"
    note.write_text(text)


def _archive_assets(vault: Path) -> None:
    """A revised brand makes old style refs and character images stale: move them aside, never delete them."""
    assets = vault / "brand/assets"
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    for name in ("style", "cast"):
        src = assets / name
        if src.exists() and any(src.iterdir()):
            dest = assets / "archive" / stamp / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(src), str(dest))


def propose_brand(cfg: Config, ledger: Ledger, vault: Path, *, feedback: str = "", chat=llm.chat) -> dict:
    vault = Path(vault)
    out = vault / "brand/spec.json"
    if out.exists() and not feedback:
        return json.loads(out.read_text())
    fb = ""
    if feedback:
        prev = out.read_text() if out.exists() else "{}"
        fb = f"## Revise this earlier proposal\n{prev}\n\nOwner feedback: {feedback}"
    prompt = (PROMPTS / "propose.md").read_text().format(
        channel=(vault / "Channel.md").read_text(), heading_fonts=", ".join(FONTS["heading"]),
        body_fonts=", ".join(FONTS["body"]), feedback=fb)
    messages = [{"role": "user", "content": prompt}]
    errors: list[str] = []
    for _ in range(3):
        r = chat(cfg, ledger, role="writer", stage="brand_propose", messages=messages, json_mode=True, estimate_usd=0.10)
        try:
            spec = llm.parse_json(r.text)
            errors = validate_spec(spec)
        except ValueError as ex:
            spec, errors = None, [f"not valid JSON: {ex}"]
        if not errors:
            if feedback:
                _archive_assets(vault)
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(json.dumps(spec, indent=2, ensure_ascii=False) + "\n")
            note = vault / "brand/Brand.md"
            _write_brand_note(note, spec)
            write_frontmatter(note, {"status": "proposed", "refs": ""})
            return spec
        messages = messages + [{"role": "assistant", "content": r.text},
                               {"role": "user", "content": "Fix these problems and answer with the full JSON again:\n- " + "\n- ".join(errors)}]
    raise ValueError("no valid brand spec after 3 attempts: " + "; ".join(errors))


def run_ledger(cfg: Config, name: str = "brand-kit") -> Ledger:
    return Ledger(cfg.runs_path / name, cfg.run_limit_usd, cfg.stage_caps)


@command("brand", "propose", lambda p: p.add_argument("--feedback", default=""))
def _cli(args, cfg) -> None:
    cfg.require("openrouter_key", "vault_path")
    spec = propose_brand(cfg, run_ledger(cfg), cfg.vault_path, feedback=args.feedback)
    print(f"brand proposed: {len(spec['palette'])} colours, {spec['fonts']['heading']}/{spec['fonts']['body']}, cast: "
          + ", ".join(c["name"] for c in spec["cast"]) + f". Review {cfg.vault_path / 'brand/Brand.md'}")
