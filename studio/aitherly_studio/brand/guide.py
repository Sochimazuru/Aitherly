"""The style guide (brand/style-guide.md): the rulebook every future maker reads. And the brand's approval status."""
from __future__ import annotations

from pathlib import Path

from ..cli import command
from ..vault import read_frontmatter
from .kit import _load_status, _spec


def write_style_guide(vault: Path) -> Path:
    vault = Path(vault)
    spec = _spec(vault)
    role = {c["role"]: c for c in spec["palette"]}
    text_c, bg_c = role["text"]["hex"], role["background"]["hex"]
    h, b = spec["fonts"]["heading"], spec["fonts"]["body"]
    lines = [
        "# Style guide", "", "Every stage reads this before it makes anything. Links: [[Brand]] · [[review]]", "",
        f"**Tone:** {spec['tone']}", "", "## Palette",
        *[f"- **{c['name']}** `{c['hex']}`: {c['role']}" for c in spec["palette"]],
        "", "## Type",
        f"- Headings: {h}, 64 / 48 / 36 px (title / section / label), bold.",
        f"- Body text on screen: {b}, 28 px.",
        f"- Captions: {b} 40 px bold, `{text_c}` with a 6 px outline in `{bg_c}`; at most 2 lines and 32 characters per line.",
        "", "## Shapes",
        f"- Outlines {spec['line_weight_px']} px, {spec['corner_style']} corners, flat vector shapes.",
        "- Safe margins: keep text and faces 5% in from every edge.",
        "", "## Lower third",
        f"- Bottom-left, {h} 36 px on a `{role['primary']['hex']}` bar, {spec['corner_style']} corners, slides in over 0.3 s, holds 3 s.",
        "", "## Thumbnails",
        f"- At most 4 words, in {h}; one character from the cast, large and expressive; one bright accent colour (`{role['accent']['hex']}`).",
        "- No small text, no AI-generated lettering: words are always set in the brand font.",
        "", "## Cast", "", "| | Name | Role | Personality | Sheet |", "|---|---|---|---|---|",
        *[f"| {'★' if c.get('mascot') else ''} | {c['name']} | {c['role']} | {c['personality']} | ![[{c['id']}/front.webp\\|80]] |"
          for c in spec["cast"]],
        "", "Characters act and react; they never speak. One narrator voices every video.",
    ]
    target = vault / "brand/style-guide.md"
    target.write_text("\n".join(lines) + "\n")
    brand = vault / "brand/Brand.md"
    if "[[style-guide]]" not in brand.read_text():
        brand.write_text(brand.read_text().rstrip("\n") + "\n- [[style-guide]]\n")
    return target


def brand_status(vault: Path) -> str:
    vault = Path(vault)
    fm = read_frontmatter(vault / "brand/Brand.md")
    if fm.get("refs") != "approved":
        return "proposed"
    failed = [k for k, v in _load_status(vault).items() if v.get("status") == "failed"]
    if fm.get("status") == "approved" and not failed:
        return "approved"
    return "refs-approved"


@command("brand", "guide")
def _cli_guide(args, cfg) -> None:
    cfg.require("vault_path")
    print(write_style_guide(cfg.vault_path))


@command("brand", "status")
def _cli_status(args, cfg) -> None:
    cfg.require("vault_path")
    print(brand_status(cfg.vault_path))
