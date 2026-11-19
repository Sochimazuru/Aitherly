"""Golden-video regression (tech spec §12): one job through the whole pipeline against a real database and OpenRouter.

Runs only with GOLDEN=1 and: DATABASE_URL (app_login), DATABASE_OWNER_URL (to seed), OPENROUTER_API_KEY, BLUEPRINT_STORAGE=local.
GOLDEN_SECONDS sets the fixture length (default 480 = 8 minutes). Asserts: delivered, schema-valid blueprint, cost <= $0.40,
every call in blueprint.llm_call, a branded PDF, and that the breakdown mode makes zero model calls.
"""
import json
import os
import subprocess
import sys
import uuid
from pathlib import Path

import psycopg
import pytest
from psycopg.rows import dict_row

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
pytestmark = pytest.mark.skipif(os.getenv("GOLDEN") != "1", reason="GOLDEN=1 runs the full pipeline (real model calls)")
HERE = Path(__file__).resolve().parent


@pytest.fixture(scope="module")
def fixture_video():
    secs = os.getenv("GOLDEN_SECONDS", "480")
    out = HERE / "fixtures" / f"golden-{secs}.mp4"
    if not out.exists():
        subprocess.run([str(HERE / "make_fixture.sh"), secs, str(out)], check=True)
    return out


def seed(mode: str, video: Path):
    from pipeline.config import CONFIG
    owner = psycopg.connect(os.environ["DATABASE_OWNER_URL"], row_factory=dict_row, autocommit=True)
    ws = owner.execute("SELECT w.id, m.user_id FROM core.workspace w JOIN core.membership m ON m.workspace_id = w.id ORDER BY w.created_at LIMIT 1").fetchone()
    vid, job = str(uuid.uuid4()), str(uuid.uuid4())
    path = f"{ws['id']}/{vid}/upload.mp4"
    dest = Path(CONFIG.local_storage_dir).resolve() / "videos-inbox" / path
    dest.parent.mkdir(parents=True, exist_ok=True); dest.write_bytes(video.read_bytes())
    owner.execute("INSERT INTO blueprint.video(id, workspace_id, user_id, title, upload_path, size_bytes) VALUES (%s,%s,%s,'Golden folktale',%s,%s)",
                  (vid, ws["id"], ws["user_id"], path, video.stat().st_size))
    charged = 1 if mode == "blueprint" else 0
    owner.execute("""INSERT INTO blueprint.job(id, workspace_id, video_id, user_id, mode, credits_charged, charge_source, status, attempts, claimed_by, heartbeat_at)
                     VALUES (%s,%s,%s,%s,%s,%s,%s,'running',1,'golden',now())""", (job, ws["id"], vid, ws["user_id"], mode, charged, "allowance" if charged else "free"))
    return owner, str(ws["id"]), job


@pytest.mark.parametrize("mode", ["breakdown", "blueprint"])
def test_golden(mode, fixture_video):
    from pipeline.clients import LedgerProxy
    from pipeline.db import connect
    from pipeline.main import process
    from pipeline.schema import validate_blueprint
    owner, ws, job = seed(mode, fixture_video)
    proxy = LedgerProxy(); conn = connect()
    try:
        process(conn, job, ws, proxy)
    finally:
        proxy.close(); conn.close()
    j = owner.execute("SELECT * FROM blueprint.job WHERE id = %s", (job,)).fetchone()
    assert j["status"] == "delivered", j["error"]
    b = owner.execute("SELECT * FROM blueprint.blueprint WHERE job_id = %s", (job,)).fetchone()
    calls = owner.execute("SELECT stage, model, status, cost_usd FROM blueprint.llm_call WHERE job_id = %s", (job,)).fetchall()
    cost = sum(float(c["cost_usd"] or 0) for c in calls)
    print(json.dumps({"mode": mode, "calls": len(calls), "cost_usd": round(cost, 4), "job_cost": float(j["cost_usd"]),
                      "by_stage": {c["stage"]: c["model"] for c in calls}, "package": list(b["package"].keys())}))
    from pipeline.config import CONFIG
    pdf = Path(CONFIG.local_storage_dir).resolve() / "packages" / b["package"]["pdf"]
    assert pdf.exists() and pdf.stat().st_size > (10_000 if mode == "breakdown" else 40_000)
    if mode == "breakdown":
        assert calls == [], "free breakdowns must make zero model calls"
    else:
        validate_blueprint(b["payload"])
        assert cost <= 0.40 and abs(cost - float(j["cost_usd"])) < 1e-6
        assert {"synthesis", "formatting", "vision"} <= {c["stage"] for c in calls}
        assert set(b["package"]) >= {"pdf", "md", "json", "prompts"}
