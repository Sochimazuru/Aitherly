"""Brand images: style refs gate the cast; each character's front view anchors its other images; every image is
checked, retried, flagged when it never passes; a budget stop keeps what was made; a re-run resumes."""
import json

import pytest

from aitherly_studio.brand.kit import SHEET, make_cast, make_style_refs, write_review
from aitherly_studio.ledger import BudgetExceeded, Ledger
from aitherly_studio.llm import NoImage, Result
from aitherly_studio.vault import init_vault, write_frontmatter
from helpers import GOOD_SPEC, FakeChat, cfg, png

PASS = json.dumps({"same_character": True, "style_match": 5, "defects": []})
FAIL = json.dumps({"same_character": False, "style_match": 2, "defects": ["extra arm"]})
ITEMS = len(SHEET["views"]) + len(SHEET["poses"]) + len(SHEET["expressions"])


class FakeImage:
    def __init__(self, cost=0.01, no_image_when=None):
        self.calls, self.log, self.cost = 0, [], cost
        self.no_image_when = no_image_when or (lambda prompt: False)

    def __call__(self, cfg, ledger, *, stage, prompt, refs=(), estimate_usd=0.05, http=None):
        ledger.check(stage, estimate_usd)
        self.calls += 1
        self.log.append((prompt, list(refs)))
        if self.no_image_when(prompt):
            raise NoImage("refused")
        ledger.record(stage, "image", self.cost, model="fake")
        return Result(text="", model="fake", cost_usd=self.cost, images=[png((64, 64))])


def kit_vault(tmp_path, refs_approved=True):
    v = tmp_path / "v"
    init_vault(v)
    (v / "brand/spec.json").write_text(json.dumps(GOOD_SPEC))
    write_frontmatter(v / "brand/Brand.md", {"status": "proposed", "refs": "approved" if refs_approved else ""})
    style = v / "brand/assets/style"
    style.mkdir(parents=True, exist_ok=True)
    for i in (1, 2, 3):
        (style / f"ref-{i}.webp").write_bytes(png())
    return v


def ident(img):  # background removal stand-in: keeps the image as is
    return img


def go(tmp_path, v, image, chat, ledger=None):
    return make_cast(cfg(), ledger or Ledger(tmp_path / "run", 10, {}), v, image=image, chat=chat, cutout=ident)


def section(path, title):
    text = path.read_text()
    return text.split(f"## {title}", 1)[1].split("\n## ", 1)[0] if f"## {title}" in text else ""


def test_style_refs_made_once(tmp_path):
    v = tmp_path / "v"
    init_vault(v)
    (v / "brand/spec.json").write_text(json.dumps(GOOD_SPEC))
    fake = FakeImage()
    paths = make_style_refs(cfg(), Ledger(tmp_path / "run", 10, {}), v, image=fake)
    assert [p.name for p in paths] == ["ref-1.webp", "ref-2.webp", "ref-3.webp"] and fake.calls == 3
    make_style_refs(cfg(), Ledger(tmp_path / "run", 10, {}), v, image=fake)
    assert fake.calls == 3
    assert "#FF7A1F" in fake.log[0][0] and "no text" in fake.log[0][0].lower()


def test_cast_needs_refs_approved(tmp_path):
    v = kit_vault(tmp_path, refs_approved=False)
    with pytest.raises(PermissionError, match="refs: approved"):
        go(tmp_path, v, FakeImage(), FakeChat([PASS]))


def test_resume_skips_done(tmp_path):
    v = kit_vault(tmp_path)
    fake = FakeImage()
    go(tmp_path, v, fake, FakeChat([PASS]))
    assert fake.calls == 4 * ITEMS
    go(tmp_path, v, fake, FakeChat([PASS]))
    assert fake.calls == 4 * ITEMS
    assert len(list((v / "brand/assets/cast").rglob("*.png"))) == 4 * ITEMS
    assert (v / "brand/assets/cast/pip/front.webp").exists()


def test_front_attached_to_other_views(tmp_path):
    v = kit_vault(tmp_path)
    fake = FakeImage()
    go(tmp_path, v, fake, FakeChat([PASS]))
    front_prompt, front_refs = next(c for c in fake.log if "Pip" in c[0] and "front view" in c[0])
    side_prompt, side_refs = next(c for c in fake.log if "Pip" in c[0] and "side view" in c[0])
    assert not any(p.name == "front.png" for p in front_refs)
    assert any(p.parent.name == "pip" and p.name == "front.png" for p in side_refs)
    assert sum(1 for p in side_refs if p.parent.name == "style") == 3


def test_retries_then_flags_low_score(tmp_path):
    v = kit_vault(tmp_path)
    fake = FakeImage()
    go(tmp_path, v, fake, FakeChat([FAIL, FAIL, FAIL, PASS]))
    assert fake.calls == 4 * ITEMS + 2
    write_review(v)
    assert "pip/front" in section(v / "brand/review.md", "Needs a look")
    assert (v / "brand/assets/cast/pip/front.png").exists()


def test_failed_image_flagged(tmp_path):
    v = kit_vault(tmp_path)
    go(tmp_path, v, FakeImage(no_image_when=lambda p: "Pip" in p and "back view" in p), FakeChat([PASS]))
    write_review(v)
    assert "pip/back" in section(v / "brand/review.md", "Failed")
    assert not (v / "brand/assets/cast/pip/back.png").exists()
    fake = FakeImage()
    go(tmp_path, v, fake, FakeChat([PASS]))
    assert fake.calls == 1  # the re-run retries only the failed image
    write_review(v)
    assert "pip/back" not in section(v / "brand/review.md", "Failed")


def test_budget_stop_keeps_done(tmp_path):
    v = kit_vault(tmp_path)
    led = Ledger(tmp_path / "run", 10, {"brand_cast": 0.20})
    with pytest.raises(BudgetExceeded):
        go(tmp_path, v, FakeImage(cost=0.05), FakeChat([PASS]), ledger=led)
    assert len(list((v / "brand/assets/cast").rglob("*.png"))) == 4


def test_review_embeds_everything(tmp_path):
    v = kit_vault(tmp_path)
    go(tmp_path, v, FakeImage(), FakeChat([PASS]))
    text = write_review(v).read_text()
    assert "![[ref-1.webp]]" in text and "![[pip/front.webp]]" in text and "#14162B" in text and "Baloo 2" in text


def test_budget_mid_item_keeps_paid_image(tmp_path):
    v = kit_vault(tmp_path)
    led = Ledger(tmp_path / "run", 10, {"brand_cast": 0.05})  # one image only
    with pytest.raises(BudgetExceeded):
        go(tmp_path, v, FakeImage(cost=0.05), FakeChat([FAIL]), ledger=led)
    assert (v / "brand/assets/cast/pip/front.png").exists()
    assert not list((v / "brand/assets/cast/pip").glob(".candidate-*"))
    write_review(v)
    assert "pip/front" in section(v / "brand/review.md", "Needs a look")


def test_checker_odd_answers_do_not_crash(tmp_path):
    v = kit_vault(tmp_path)
    odd = json.dumps({"same_character": True, "style_match": "4/5", "defects": []})
    go(tmp_path, v, FakeImage(), FakeChat([odd]))
    assert (v / "brand/assets/cast/ada/expr-proud.png").exists()


def test_checker_error_does_not_crash(tmp_path):
    from aitherly_studio.llm import ModelError

    def broken_chat(*a, **k):
        raise ModelError("checker down")
    v = kit_vault(tmp_path)
    go(tmp_path, v, FakeImage(), broken_chat)
    write_review(v)
    assert "pip/front" in section(v / "brand/review.md", "Needs a look")


def test_broken_image_counts_as_failed_try(tmp_path):
    v = kit_vault(tmp_path)

    class Junk(FakeImage):
        def __call__(self, *a, **k):
            r = super().__call__(*a, **k)
            return Result(text="", model="fake", cost_usd=r.cost_usd, images=[b"junk"]) if self.calls <= 3 else r
    go(tmp_path, v, Junk(), FakeChat([PASS]))
    write_review(v)
    assert "pip/front" in section(v / "brand/review.md", "Failed")


def test_character_skipped_when_front_failed(tmp_path):
    v = kit_vault(tmp_path)
    fake = FakeImage(no_image_when=lambda p: "Pip" in p and "front view, neutral" in p)
    go(tmp_path, v, fake, FakeChat([PASS]))
    assert not list((v / "brand/assets/cast/pip").glob("*.png"))
    assert fake.calls == 3 + 3 * ITEMS


def test_background_removal_uses_commercial_safe_model(monkeypatch):
    """rembg's default model (BRIA RMBG-2.0) is non-commercial and 1 GB: the studio must pin u2net (Apache-2.0)."""
    import sys
    import types

    from aitherly_studio.brand import kit
    asked = {}
    fake = types.ModuleType("rembg")
    fake.new_session = lambda name: asked.setdefault("model", name) or name
    fake.remove = lambda img, session=None: asked.setdefault("session", session) or img
    monkeypatch.setitem(sys.modules, "rembg", fake)
    kit._SESSION.clear()
    kit._rembg(object())
    assert asked["model"] == "u2net" and asked["session"] == "u2net"


def test_minor_details_do_not_force_a_retry(tmp_path):
    """Only major problems (wrong character, extra limbs, text, wrong shot) cost a retry; small details are just noted."""
    v = kit_vault(tmp_path)
    minor_only = json.dumps({"same_character": True, "style_match": 4, "major": [], "minor": ["star patch on the other arm"]})
    fake = FakeImage()
    go(tmp_path, v, fake, FakeChat([minor_only]))
    assert fake.calls == 4 * ITEMS
    status = json.loads((v / "brand/assets/cast/status.json").read_text())
    assert status["pip/front"]["status"] == "ok" and status["pip/front"]["check"]["minor"] == ["star patch on the other arm"]


def test_major_problem_still_retries(tmp_path):
    v = kit_vault(tmp_path)
    major = json.dumps({"same_character": True, "style_match": 5, "major": ["extra limbs"], "minor": []})
    fake = FakeImage()
    go(tmp_path, v, fake, FakeChat([major, major, major, PASS]))
    assert fake.calls == 4 * ITEMS + 2
