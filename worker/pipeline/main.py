"""Worker loop: claim one queued job at a time (FOR UPDATE SKIP LOCKED), heartbeat, run the stage machine, deliver or fail.

Failure handling: user-facing rejections (bad file, too long, link failed) fail at once; other errors re-queue the job
until it has been attempted 3 times; a job past its cost ceiling stops with a half refund. Every failure refunds the
credit automatically (credits back to the ledger; allowance and seat usage released).
"""
from __future__ import annotations

import json
import os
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
from .autoscale import BUSY, Presence
from .stages import COPY, PIPELINE, clean_title, Job, JobRejected, breakdown_payload, s0_ingest, s1_breakdown, s2_perception, s2_toon, s2_vision, s3_synthesis, s4_formatting, s5_package, template

LOG = logging.getLogger("blueprint.worker")
STOP = threading.Event()
CURRENT: dict = {}  # the job this instance is running: {"id", "workspace_id"}


def hand_back(job_id: str, workspace_id: str) -> bool:
    """Put a running job back in the queue for another instance, without counting the attempt. Only while this
    instance still holds it (claimed_by), so a job another instance already took over is never touched."""
    c = connect()
    try:
        with tenant(c, workspace_id) as cur:
            cur.execute("""UPDATE blueprint.job SET status = 'queued', claimed_by = NULL, attempts = greatest(attempts - 1, 0),
                             progress = %s WHERE id = %s AND status = 'running' AND claimed_by = %s""",
                        (json.dumps({"label": "Restarting on a fresh worker"}), job_id, CONFIG.worker_id))
            return cur.rowcount == 1
    finally:
        c.close()


def on_stop(*_) -> None:
    """SIGTERM/SIGINT. Idle: finish the loop. Mid-job (a deploy or a scale-down replacing this instance): hand the job
    back at once and exit, instead of being killed and leaving it for the stale-job sweep (minutes of nothing)."""
    STOP.set()
    job = dict(CURRENT)
    if not job:
        return
    try:
        ok = hand_back(job["id"], job["workspace_id"])
        LOG.info("stopping mid-job: job %s %s", job["id"][:8], "handed back to the queue" if ok else "was no longer ours")
    except Exception as e:  # noqa: BLE001  the sweep still re-queues it
        LOG.warning("stopping mid-job: could not hand job %s back (%s)", job["id"][:8], type(e).__name__)
    logging.shutdown()
    os._exit(0)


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

    timing = {"stage": None, "at": time.monotonic(), "start": time.monotonic()}

    def progress(stage: str, label: str, extra: dict | None) -> None:
        if stage != timing["stage"]:
            if timing["stage"]:
                LOG.info("job %s %s took %.0fs", job_id[:8], timing["stage"], time.monotonic() - timing["at"])
            timing.update(stage=stage, at=time.monotonic())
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


def set_preview(conn, job: Job, data: dict) -> None:
    """Early results for the job page (merged into job.preview). Never fatal."""
    try:
        with tenant(conn, job.workspace_id) as cur:
            cur.execute("UPDATE blueprint.job SET preview = preview || %s::jsonb WHERE id = %s", (json.dumps(data), job.id))
    except Exception as e:  # noqa: BLE001
        LOG.warning("preview for %s not saved: %s", job.id, type(e).__name__)


def notify(cur, job: Job, title: str, body: str, link: str) -> None:
    """In-app notification for the person who started the job (the bell in the dashboard)."""
    cur.execute("INSERT INTO core.notification(workspace_id, user_id, kind, title, body, link) VALUES (%s, %s, %s, %s, %s, %s)",
                (job.workspace_id, job.user_id, "blueprint.ready" if link.startswith("/dashboard/blueprints/") else "blueprint.failed", title, body, link))


def run_stages(conn, job: Job) -> None:
    s0 = s0_ingest(job)
    with tenant(conn, job.workspace_id) as cur:
        # The upload is kept until the job is finished (delivered or failed for good), so a retry after a crash or a
        # redeploy can start again from S0. Only the package is stored long term (Supabase Free: 1 GB in total).
        cur.execute("""UPDATE blueprint.video SET sha256 = %s, duration_sec = %s, size_bytes = %s,
                       source_deleted = (source_kind = 'link') WHERE id = %s""", (s0["sha256"], s0["duration"], s0["size"], job.video_id))
    if not job.title and job.source_title:
        job.title = job.source_title  # breakdown reports and the PDF carry the post's title instead of "Breakdown"
    if deliver_from_cache(conn, job, s0["sha256"]):
        return
    s1 = s1_breakdown(job, s0["path"])
    with tenant(conn, job.workspace_id) as cur:
        cur.execute("INSERT INTO blueprint.analysis(workspace_id, video_id, job_id, kind, video_md, scene_json) VALUES (%s,%s,%s,'tools_only',%s,%s)",
                    (job.workspace_id, job.video_id, job.id, s1["video_md"][:200000], json.dumps({"shots": len(s1["breakdown"].get("shots") or [])})))
    shots = s1["breakdown"].get("shots") or []
    dur = float(s0["duration"] or 0)
    set_preview(conn, job, {"shots": len(shots), "duration_sec": int(dur), "cuts_per_minute": round(len(shots) / (dur / 60), 1) if dur else None,
                            "avg_shot_sec": round(dur / len(shots), 1) if shots else None,
                            "speech_lines": len(((s1["breakdown"].get("speech") or {}).get("lines")) or [])})
    if job.mode == "breakdown":
        payload, kind, version = breakdown_payload(job, s1, s0["duration"]), "breakdown", "tools-only"
    else:
        transcript = s2_perception(job, s1)
        # The drama layer (rea-toon, up to TOON_TIMEOUT_SECONDS) runs alongside the scene pass instead of after it.
        # Only the main thread writes progress (one database connection).
        box: dict = {}

        def drama() -> None:
            try:
                box["toon"] = s2_toon(job, s0["path"], s1, announce=False)
            except CostLimitExceeded as e:
                box["cost"] = e
            except Exception as e:  # noqa: BLE001  the drama layer is optional
                LOG.warning("rea-toon layer skipped for %s: %s", job.id, type(e).__name__)
        side = threading.Thread(target=drama, daemon=True, name="rea-toon")
        side.start()
        vision = s2_vision(job, s1)
        set_preview(conn, job, {"scenes": [{"at": sc.get("start", ""), "what": sc.get("on_screen") or sc.get("shot") or ""}
                                           for sc in (vision.get("scenes") or [])[:4] if isinstance(sc, dict)]})
        if side.is_alive():
            job.progress("S2", "Reading the characters and the drama", None)
        side.join()
        toon = box.get("toon")
        if "cost" in box and job.budget.spent_usd >= job.budget.limit_usd:
            raise box["cost"]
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
    package = s5_package(job, payload, s1, kind, s0["path"])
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
        # Name an untitled video (link jobs have none): the blueprint's own title from the analysis, else the post's
        # title. A name the person gave (upload file name, rename) is never replaced.
        auto = clean_title(payload["meta"].get("title") or "") if kind == "blueprint" else ""
        auto = auto or job.source_title or clean_title(payload["meta"].get("title") or "")
        if auto:
            cur.execute("UPDATE blueprint.video SET title = %s WHERE id = %s AND coalesce(btrim(title), '') = ''", (auto[:200], job.video_id))
            cur.execute("UPDATE blueprint.blueprint SET title = %s WHERE id = %s AND coalesce(btrim(title), '') IN ('', 'Blueprint', 'Breakdown')", (auto[:200], bp_id))
        name = auto or payload["meta"].get("title") or job.title or "your video"
        notify(cur, job, "Your blueprint is ready" if kind == "blueprint" else "Your breakdown is ready", f"{name}: open it to see the full plan.",
               f"/dashboard/blueprints/{bp_id}")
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
    if job.mode == "blueprint" and PIPELINE not in (hit.get("version") or ""):
        return False  # made by an older analysis: analyse again rather than hand out the weaker blueprint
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
        notify(cur, job, "That one didn't make it", f"{message} Any credit it used has been refunded.", "/dashboard")
        refund(cur, job.id, job.charge_source, job.credits_charged, keep=keep)
        drop_upload(cur, job)


STALE_MINUTES = 3


def sweep(conn) -> None:
    """Re-queue jobs whose worker died; jobs that died 3 times fail and are refunded.
    A running job heartbeats every 30 s from its own thread (also during long stages), so 3 silent minutes means the
    instance is gone (a deploy, a scale-down or a crash): another instance picks the job up within minutes, not 10."""
    with system(conn) as cur:
        cur.execute("SELECT * FROM blueprint.requeue_stale(%s)", (STALE_MINUTES,))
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
        signal.signal(sig, on_stop)
    conn = connect()
    register_templates(conn)
    proxy = LedgerProxy()
    LOG.info("[blueprint-worker] %s ready (storage %s, cost limit $%.2f, rea-toon %s)", CONFIG.worker_id, CONFIG.storage, CONFIG.job_cost_limit_usd,
             "on" if CONFIG.toon_enabled else "off")
    Presence(STOP).start()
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
            BUSY.set(); started = time.monotonic()
            CURRENT.update(id=str(claimed["job_id"]), workspace_id=str(claimed["workspace_id"]))
            try:
                process(conn, str(claimed["job_id"]), str(claimed["workspace_id"]), proxy)
            finally:
                CURRENT.clear()
                BUSY.clear()
                LOG.info("job %s finished in %.0fs", str(claimed["job_id"])[:8], time.monotonic() - started)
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
