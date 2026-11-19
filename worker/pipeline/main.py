"""Worker loop: claim one queued job at a time (FOR UPDATE SKIP LOCKED), heartbeat, run the stage machine, deliver or fail.

Failure handling: user-facing rejections (bad file, too long, link failed) fail at once; other errors re-queue the job
until it has been attempted 3 times; a job past its cost ceiling stops with a half refund. Every failure refunds the
credit automatically (credits back to the ledger; allowance and seat usage released).
"""
from __future__ import annotations

import json
import logging
import shutil
import signal
import tempfile
import threading
import time
from pathlib import Path

from . import storage
from .clients import CostLimitExceeded, JobBudget, LedgerProxy, ModelError
from .config import CONFIG, PROMPTS
from .db import connect, system, tenant
from .stages import COPY, Job, JobRejected, breakdown_payload, s0_ingest, s1_breakdown, s2_perception, s2_toon, s2_vision, s3_synthesis, s4_formatting, s5_package, template

LOG = logging.getLogger("blueprint.worker")
STOP = threading.Event()


def register_templates(conn) -> None:
    with system(conn) as cur:
        for f in sorted(PROMPTS.glob("*.md")):
            name = f.name.split(".")[0]
            body, version, sha = template(name)
            cur.execute("INSERT INTO blueprint.prompt_template(name, version, content, sha256) VALUES (%s, %s, %s, %s) ON CONFLICT (name, version) DO NOTHING",
                        (name, version, f.read_text(encoding="utf-8"), sha))


def make_recorder(workspace_id: str):
    lock = threading.Lock(); conn = connect()

    def record(row: dict) -> None:
        with lock, tenant(conn, workspace_id) as cur:
            cur.execute("""INSERT INTO blueprint.llm_call(workspace_id, job_id, stage, model, provider, prompt_template, prompt_template_version, tokens_in, tokens_out,
                             cost_usd, latency_ms, status, error) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                        (workspace_id, row["job_id"], row["stage"], row["model"], row.get("provider"), row.get("prompt_template"), row.get("prompt_template_version"), row.get("tokens_in"),
                         row.get("tokens_out"), row.get("cost_usd"), row.get("latency_ms"), row["status"], (row.get("error") or None) and str(row["error"])[:500]))
            cur.execute("UPDATE blueprint.job SET cost_usd = cost_usd + %s WHERE id = %s", (row.get("cost_usd") or 0, row["job_id"]))
    record.close = conn.close  # type: ignore[attr-defined]
    return record


def refund(cur, job_id: str, source: str | None, charged: float, keep: float = 0.0) -> None:
    """Return (charged - keep) credits: to the ledger for credit-paid jobs; allowance and seat usage is simply reduced."""
    back = round(charged - keep, 1)
    if back <= 0:
        return
    if source == "credits":
        cur.execute("""INSERT INTO blueprint.credit_ledger(workspace_id, delta, reason, ref) VALUES (current_setting('app.workspace_id')::uuid, %s, 'refund', %s)
                       ON CONFLICT DO NOTHING""", (back, f"job:{job_id}:refund"))
    cur.execute("UPDATE blueprint.job SET credits_charged = %s WHERE id = %s", (keep, job_id))


def process(conn, job_id: str, workspace_id: str, proxy: LedgerProxy) -> None:
    with tenant(conn, workspace_id) as cur:
        cur.execute("""SELECT j.*, v.title, v.source_kind, v.source_url, v.upload_path, v.storage_path FROM blueprint.job j
                       JOIN blueprint.video v ON v.id = j.video_id WHERE j.id = %s""", (job_id,))
        row = cur.fetchone()
    work = Path(tempfile.mkdtemp(prefix=f"bp-{job_id[:8]}-"))
    recorder = make_recorder(workspace_id)
    budget = JobBudget(job_id=job_id, workspace_id=workspace_id, recorder=recorder, stage_caps={"toon": CONFIG.toon_cost_limit_usd})
    budget.spent_usd = float(row["cost_usd"] or 0)  # a retried job keeps what it already spent

    def progress(stage: str, label: str, extra: dict | None) -> None:
        with tenant(conn, workspace_id) as c:
            c.execute("UPDATE blueprint.job SET stage = %s, progress = %s, heartbeat_at = now() WHERE id = %s", (stage, json.dumps({"label": label, **(extra or {})}), job_id))

    routes: list[str] = []

    def toon_route(b: JobBudget) -> str:
        url = proxy.route(b, "toon", "toon"); routes.append(url); return url

    job = Job(id=job_id, workspace_id=workspace_id, video_id=str(row["video_id"]), user_id=str(row["user_id"]), mode=row["mode"], title=row["title"] or "",
              source_kind=row["source_kind"], source_url=row["source_url"], upload_path=row["upload_path"], storage_path=row["storage_path"],
              charge_source=row["charge_source"], credits_charged=float(row["credits_charged"] or 0), work=work, budget=budget, progress=progress, toon_route=toon_route)
    beat_stop = threading.Event()

    def heartbeat() -> None:
        hb = connect()
        try:
            while not beat_stop.wait(30):
                with tenant(hb, workspace_id) as c:
                    c.execute("UPDATE blueprint.job SET heartbeat_at = now() WHERE id = %s AND status = 'running'", (job_id,))
        finally:
            hb.close()
    threading.Thread(target=heartbeat, daemon=True).start()
    try:
        run_stages(conn, job)
    except JobRejected as e:
        fail(conn, job, str(e), retry=False)
    except CostLimitExceeded:
        fail(conn, job, COPY["cost"], retry=False, keep=0.5)
    except Exception as e:  # noqa: BLE001
        LOG.exception("job %s failed: %s", job_id, type(e).__name__)
        fail(conn, job, COPY["error"], retry=True, detail=f"{type(e).__name__}: {str(e)[:300]}")
    finally:
        beat_stop.set()
        for r in routes:
            proxy.drop(r)
        recorder.close()  # type: ignore[attr-defined]
        shutil.rmtree(work, ignore_errors=True)  # link sources, frames and temporary files never outlive the job


def run_stages(conn, job: Job) -> None:
    s0 = s0_ingest(job)
    with tenant(conn, job.workspace_id) as cur:
        # The upload is kept until the job is finished (delivered or failed for good), so a retry after a crash or a
        # redeploy can start again from S0. Only the package is stored long term (Supabase Free: 1 GB in total).
        cur.execute("""UPDATE blueprint.video SET sha256 = %s, duration_sec = %s, size_bytes = %s,
                       source_deleted = (source_kind = 'link') WHERE id = %s""", (s0["sha256"], s0["duration"], s0["size"], job.video_id))
    if deliver_from_cache(conn, job, s0["sha256"]):
        return
    s1 = s1_breakdown(job, s0["path"])
    with tenant(conn, job.workspace_id) as cur:
        cur.execute("INSERT INTO blueprint.analysis(workspace_id, video_id, job_id, kind, video_md, scene_json) VALUES (%s,%s,%s,'tools_only',%s,%s)",
                    (job.workspace_id, job.video_id, job.id, s1["video_md"][:200000], json.dumps({"shots": len(s1["breakdown"].get("shots") or [])})))
    if job.mode == "breakdown":
        payload, kind, version = breakdown_payload(job, s1, s0["duration"]), "breakdown", "tools-only"
    else:
        transcript = s2_perception(job, s1)
        vision = s2_vision(job, s1)
        toon = None
        try:
            toon = s2_toon(job, s0["path"], s1)
        except CostLimitExceeded:
            if job.budget.spent_usd >= job.budget.limit_usd:
                raise
        except Exception as e:  # noqa: BLE001  the drama layer is optional
            LOG.warning("rea-toon layer skipped for %s: %s", job.id, type(e).__name__)
        with tenant(conn, job.workspace_id) as cur:
            cur.execute("INSERT INTO blueprint.analysis(workspace_id, video_id, job_id, kind, scene_json) VALUES (%s,%s,%s,'vision',%s)",
                        (job.workspace_id, job.video_id, job.id, json.dumps({"vision": vision, "transcript": transcript})))
            if toon:
                cur.execute("INSERT INTO blueprint.analysis(workspace_id, video_id, job_id, kind, video_md, scene_json) VALUES (%s,%s,%s,'toon',%s,%s)",
                            (job.workspace_id, job.video_id, job.id, toon["video_md"], json.dumps(toon.get("story"))))
        bp = s3_synthesis(job, s1, vision, transcript, toon, s0["duration"])
        payload, kind = s4_formatting(job, bp), "blueprint"
        version = payload["meta"].get("template_version", "retention-synthesis v1")
    if not payload["meta"].get("title"):
        payload["meta"]["title"] = job.title or "Blueprint"
    package = s5_package(job, payload, s1, kind)
    deliver(conn, job, payload, package, kind, version, s0, status="delivered")


def drop_upload(cur, job: Job) -> None:
    """The job is finished: delete the raw upload (storage budget) and forget its path."""
    if job.source_kind == "upload" and job.upload_path:
        try:
            storage.remove(storage.INBOX, [job.upload_path])
        except Exception as e:  # noqa: BLE001  a leftover file is not a reason to fail the job
            LOG.warning("could not delete upload for job %s: %s", job.id, type(e).__name__)
    cur.execute("UPDATE blueprint.video SET upload_path = NULL WHERE id = %s", (job.video_id,))


def deliver(conn, job: Job, payload: dict, package: dict, kind: str, version: str, s0: dict, status: str) -> None:
    job.progress("S6", "Your blueprint is ready. Let's make it happen." if kind == "blueprint" else "Your breakdown is ready.", None)
    with tenant(conn, job.workspace_id) as cur:
        cur.execute("""INSERT INTO blueprint.blueprint(workspace_id, video_id, job_id, kind, title, payload, package, version)
                       VALUES (%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
                    (job.workspace_id, job.video_id, job.id, kind, payload["meta"].get("title") or job.title, json.dumps(payload), json.dumps(package), version))
        bp_id = cur.fetchone()["id"]
        cur.execute("""UPDATE blueprint.job SET status = %s, stage = 'S6', blueprint_id = %s, delivered_at = now(), error = NULL, claimed_by = NULL WHERE id = %s""",
                    (status, bp_id, job.id))
        drop_upload(cur, job)
        if status == "delivered":
            cur.execute("SELECT blueprint.cache_put(%s, %s, %s, %s, %s, %s, %s)",
                        (s0["sha256"], kind, payload["meta"].get("title") or "", json.dumps(payload), json.dumps(package), version, s0["duration"]))


def deliver_from_cache(conn, job: Job, sha: str) -> bool:
    """Someone blazed this trail: copy the cached package into this job's folder; a blueprint costs half a credit."""
    with tenant(conn, job.workspace_id) as cur:
        cur.execute("SELECT * FROM blueprint.cached(%s, %s)", (sha, job.mode))
        hit = cur.fetchone()
    if not hit or not hit.get("payload"):
        return False
    base = f"{job.workspace_id}/{job.video_id}/{job.id}"
    package = {}
    try:
        for key, src in (hit["package"] or {}).items():
            package[key] = storage.copy(storage.PACKAGES, src, f"{base}/{src.rsplit('/', 1)[-1]}")
    except Exception:  # noqa: BLE001  the original was deleted meanwhile: analyse from scratch
        storage.remove(storage.PACKAGES, list(package.values()))
        return False
    deliver(conn, job, hit["payload"], package, job.mode, hit["version"], {"sha256": sha, "duration": hit.get("duration_sec")}, status="cached")
    if job.mode == "blueprint":
        with tenant(conn, job.workspace_id) as cur:
            refund(cur, job.id, job.charge_source, job.credits_charged, keep=0.5)
    job.progress("S6", "Someone blazed this trail. Half credit, full blueprint." if job.mode == "blueprint" else "Your breakdown is ready.", None)
    return True


def fail(conn, job: Job, message: str, *, retry: bool, keep: float = 0.0, detail: str | None = None) -> None:
    with tenant(conn, job.workspace_id) as cur:
        cur.execute("SELECT attempts FROM blueprint.job WHERE id = %s", (job.id,))
        attempts = cur.fetchone()["attempts"]
        if retry and attempts < 3:
            cur.execute("UPDATE blueprint.job SET status = 'queued', claimed_by = NULL, error = %s, progress = %s WHERE id = %s",
                        (detail, json.dumps({"label": "Retrying shortly"}), job.id))
            return
        cur.execute("UPDATE blueprint.job SET status = 'failed', error = %s, claimed_by = NULL, progress = %s WHERE id = %s",
                    (message, json.dumps({"label": message}), job.id))
        refund(cur, job.id, job.charge_source, job.credits_charged, keep=keep)
        drop_upload(cur, job)


def sweep(conn) -> None:
    """Re-queue jobs whose worker died; jobs that died 3 times fail and are refunded."""
    with system(conn) as cur:
        cur.execute("SELECT * FROM blueprint.requeue_stale(10)")
        rows = cur.fetchall()
    for r in rows:
        if r["new_status"] == "failed":
            with tenant(conn, str(r["workspace_id"])) as cur:
                cur.execute("SELECT charge_source, credits_charged FROM blueprint.job WHERE id = %s", (r["job_id"],))
                j = cur.fetchone()
                refund(cur, str(r["job_id"]), j["charge_source"], float(j["credits_charged"] or 0))
                cur.execute("SELECT v.id, v.upload_path FROM blueprint.video v JOIN blueprint.job j ON j.video_id = v.id WHERE j.id = %s", (r["job_id"],))
                v = cur.fetchone()
                if v and v["upload_path"]:
                    try:
                        storage.remove(storage.INBOX, [v["upload_path"]])
                    except Exception:  # noqa: BLE001
                        pass
                    cur.execute("UPDATE blueprint.video SET upload_path = NULL WHERE id = %s", (v["id"],))


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    for sig in (signal.SIGTERM, signal.SIGINT):
        signal.signal(sig, lambda *_: STOP.set())
    conn = connect()
    register_templates(conn)
    proxy = LedgerProxy()
    LOG.info("[blueprint-worker] %s ready (storage %s, cost limit $%.2f, rea-toon %s)", CONFIG.worker_id, CONFIG.storage, CONFIG.job_cost_limit_usd,
             "on" if CONFIG.toon_enabled else "off")
    last_sweep = 0.0
    while not STOP.is_set():
        try:
            if time.monotonic() - last_sweep > 60:
                sweep(conn); last_sweep = time.monotonic()
            with system(conn) as cur:
                cur.execute("SELECT * FROM blueprint.claim_job(%s)", (CONFIG.worker_id,))
                claimed = cur.fetchone()
            if not claimed:
                STOP.wait(CONFIG.poll_seconds); continue
            LOG.info("claimed job %s", claimed["job_id"])
            process(conn, str(claimed["job_id"]), str(claimed["workspace_id"]), proxy)
        except Exception as e:  # noqa: BLE001  keep the loop alive; reconnect on connection loss
            LOG.error("worker loop error: %s", type(e).__name__)
            try:
                conn.close()
            except Exception:  # noqa: BLE001
                pass
            STOP.wait(5)
            conn = connect()
    proxy.close()


if __name__ == "__main__":
    main()
