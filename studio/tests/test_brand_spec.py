"""The brand proposal: validated against the spec's rules, retried with the validator's errors, written to the vault."""
import copy
import json

import pytest

from aitherly_studio.brand.spec import FONTS, propose_brand, validate_spec
from aitherly_studio.ledger import Ledger
from aitherly_studio.vault import init_vault, read_frontmatter
from helpers import GOOD_SPEC, FakeChat, cfg


def test_valid_spec_passes():
    assert validate_spec(GOOD_SPEC) == []
    assert "Baloo 2" in FONTS["heading"] and "Nunito" in FONTS["body"]


def _drop_colours(s):
    del s["palette"][4:]


@pytest.mark.parametrize("mutate, msg", [
    (_drop_colours, "6"),
    (lambda s: s["fonts"].update(heading="Comic Sans MS"), "font"),
    (lambda s: s["cast"].append(dict(s["cast"][1], id="extra")), "4"),
    (lambda s: [c.update(mascot=False) for c in s["cast"]], "mascot"),
    (lambda s: s["palette"][0].update(hex="red"), "hex"),
    (lambda s: s["palette"][3].update(role="support"), "text"),
    (lambda s: s.update(line_weight_px=20), "line"),
    (lambda s: s.update(corner_style="wobbly"), "corner"),
    (lambda s: s.update(tone="Made for kids aged 5 to 8"), "kids"),
    (lambda s: s["cast"][1].update(id="Nova Star"), "id"),
])
def test_rejects_bad_spec(mutate, msg):
    s = copy.deepcopy(GOOD_SPEC)
    mutate(s)
    errors = validate_spec(s)
    assert errors and any(msg in e for e in errors), errors


def test_propose_retries_with_errors(tmp_path):
    vault = tmp_path / "v"
    init_vault(vault)
    bad = copy.deepcopy(GOOD_SPEC)
    del bad["palette"][4:]
    fake = FakeChat([json.dumps(bad), json.dumps(GOOD_SPEC)])
    spec = propose_brand(cfg(), Ledger(tmp_path / "run", 10, {}), vault, chat=fake)
    assert spec == GOOD_SPEC and "palette" in fake.prompts[1]
    assert json.loads((vault / "brand/spec.json").read_text()) == GOOD_SPEC
    assert read_frontmatter(vault / "brand/Brand.md")["status"] == "proposed"
    assert "Pip" in (vault / "brand/Brand.md").read_text()


def test_propose_skips_when_spec_exists(tmp_path):
    vault = tmp_path / "v"
    init_vault(vault)
    propose_brand(cfg(), Ledger(tmp_path / "run", 10, {}), vault, chat=FakeChat([json.dumps(GOOD_SPEC)]))
    fake = FakeChat([json.dumps(GOOD_SPEC)])
    propose_brand(cfg(), Ledger(tmp_path / "run", 10, {}), vault, chat=fake)
    assert fake.prompts == []


def test_feedback_revises(tmp_path):
    vault = tmp_path / "v"
    init_vault(vault)
    propose_brand(cfg(), Ledger(tmp_path / "run", 10, {}), vault, chat=FakeChat([json.dumps(GOOD_SPEC)]))
    revised = copy.deepcopy(GOOD_SPEC)
    revised["palette"][1]["hex"] = "#FF5500"
    fake = FakeChat([json.dumps(revised)])
    assert propose_brand(cfg(), Ledger(tmp_path / "run", 10, {}), vault, feedback="warmer orange", chat=fake) == revised
    assert "warmer orange" in fake.prompts[0] and "#FF7A1F" in fake.prompts[0]


def test_gives_up_after_three_bad_answers(tmp_path):
    vault = tmp_path / "v"
    init_vault(vault)
    with pytest.raises(ValueError, match="brand spec"):
        propose_brand(cfg(), Ledger(tmp_path / "run", 10, {}), vault, chat=FakeChat(["not json at all"]))
    assert not (vault / "brand/spec.json").exists()


def test_revision_keeps_owner_notes_and_archives_images(tmp_path):
    vault = tmp_path / "v"
    init_vault(vault)
    propose_brand(cfg(), Ledger(tmp_path / "run", 10, {}), vault, chat=FakeChat([json.dumps(GOOD_SPEC)]))
    note = vault / "brand/Brand.md"
    note.write_text(note.read_text() + "\nOwner: I love the orange.\n")
    (vault / "brand/assets/style").mkdir(parents=True, exist_ok=True)
    (vault / "brand/assets/style/ref-1.webp").write_bytes(b"x")
    (vault / "brand/assets/cast/pip").mkdir(parents=True)
    (vault / "brand/assets/cast/pip/front.png").write_bytes(b"x")
    revised = copy.deepcopy(GOOD_SPEC)
    revised["palette"][1]["hex"] = "#FF5500"
    propose_brand(cfg(), Ledger(tmp_path / "run", 10, {}), vault, feedback="warmer", chat=FakeChat([json.dumps(revised)]))
    text = note.read_text()
    assert "Owner: I love the orange." in text and "#FF5500" in text and "#FF7A1F" not in text
    assert not (vault / "brand/assets/style/ref-1.webp").exists() and not (vault / "brand/assets/cast/pip/front.png").exists()
    assert list((vault / "brand/assets/archive").rglob("ref-1.webp")) and list((vault / "brand/assets/archive").rglob("front.png"))


def test_summary_has_no_double_full_stops():
    from aitherly_studio.brand.spec import summary
    s = copy.deepcopy(GOOD_SPEC)
    s["cast"][0].update(role="Guide.", personality="Curious.")
    assert ".." not in summary(s)
