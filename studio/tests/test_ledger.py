"""Every cent is logged, and a call that would break a cap is refused before it is made."""
import json

import pytest

from aitherly_studio.ledger import BudgetExceeded, Ledger


def test_records_and_totals(tmp_path):
    l = Ledger(tmp_path, 10.0, {"brand_cast": 6.0})
    l.record("brand_cast", "image", 0.04, model="m", item="mascot/front")
    assert l.spent() == pytest.approx(0.04) and l.stage_spent("brand_cast") == pytest.approx(0.04)
    row = json.loads((tmp_path / "ledger.jsonl").read_text().splitlines()[0])
    assert row["stage"] == "brand_cast" and row["kind"] == "image" and row["meta"]["item"] == "mascot/front" and row["ts"]


def test_refuses_before_spending(tmp_path):
    l = Ledger(tmp_path, 1.0, {"brand_cast": 0.10})
    l.record("brand_cast", "image", 0.08)
    with pytest.raises(BudgetExceeded, match="brand_cast"):
        l.check("brand_cast", 0.04)
    l.check("brand_cast", 0.02)  # exactly at the cap is allowed
    with pytest.raises(BudgetExceeded, match="run"):
        Ledger(tmp_path / "other", 0.09, {}).check("other", 0.10)


def test_resume_rebuilds_totals(tmp_path):
    Ledger(tmp_path, 10.0, {}).record("voice", "pod_minutes", 0.25)
    l = Ledger(tmp_path, 10.0, {})
    assert l.spent() == pytest.approx(0.25) and l.stage_spent("voice") == pytest.approx(0.25)
