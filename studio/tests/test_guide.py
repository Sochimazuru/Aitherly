"""The style guide every maker reads, and the brand's approval status."""
import json

from aitherly_studio.brand.guide import brand_status, write_style_guide
from aitherly_studio.vault import init_vault, write_frontmatter
from helpers import GOOD_SPEC


def kit_done(tmp_path, failed=()):
    v = tmp_path / "v"
    init_vault(v)
    (v / "brand/spec.json").write_text(json.dumps(GOOD_SPEC))
    write_frontmatter(v / "brand/Brand.md", {"status": "proposed", "refs": "approved"})
    status = {f"{c['id']}/front": {"status": "ok", "check": None} for c in GOOD_SPEC["cast"]}
    status.update({k: {"status": "failed", "check": None} for k in failed})
    (v / "brand/assets/cast").mkdir(parents=True, exist_ok=True)
    (v / "brand/assets/cast/status.json").write_text(json.dumps(status))
    return v


def test_guide_lists_every_cast_member(tmp_path):
    t = write_style_guide(kit_done(tmp_path)).read_text()
    assert all(c["name"] in t for c in GOOD_SPEC["cast"])
    assert GOOD_SPEC["palette"][0]["hex"] in t and "Baloo 2" in t and "Nunito" in t
    assert "64" in t and "40 px" in t and "32 characters" in t and "5%" in t and "4 words" in t
    assert "[[style-guide]]" in (tmp_path / "v/brand/Brand.md").read_text()


def test_status_progression(tmp_path):
    v = kit_done(tmp_path)
    write_frontmatter(v / "brand/Brand.md", {"status": "proposed", "refs": ""})
    assert brand_status(v) == "proposed"
    write_frontmatter(v / "brand/Brand.md", {"status": "proposed", "refs": "approved"})
    assert brand_status(v) == "refs-approved"
    write_frontmatter(v / "brand/Brand.md", {"status": "approved", "refs": "approved"})
    assert brand_status(v) == "approved"


def test_status_not_approved_with_failures(tmp_path):
    v = kit_done(tmp_path, failed=["pip/back"])
    write_frontmatter(v / "brand/Brand.md", {"status": "approved", "refs": "approved"})
    assert brand_status(v) != "approved"
