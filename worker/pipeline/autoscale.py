"""Queue-driven instance scaling for the analysis worker on Render, plus worker presence.

Every instance runs one Presence thread with its own database connection:
* every 30 s it checks in (blueprint.worker_beat: alive, busy or idle), which also feeds the job page's time estimate;
* every 60 s the LEADER (the alive instance with the smallest id) compares the queue with the instance count and
  calls Render's scale endpoint. One instance runs one job, so the target is one instance per queued or running job,
  between AUTOSCALE_MIN and AUTOSCALE_MAX.
* Scale-down happens only when nothing is queued or running for AUTOSCALE_IDLE_MINUTES, so Render never removes an
  instance in the middle of a job. (A job on an instance that dies anyway is re-queued by the stale-job sweep.)
"""
from __future__ import annotations

import logging
import threading
import time

import requests

from .config import CONFIG
from .db import connect, system

LOG = logging.getLogger("blueprint.autoscale")
RENDER = "https://api.render.com/v1"
BUSY = threading.Event()   # set by the main loop while this instance runs a job


def decide(queued: int, running: int, current: int, idle_minutes: float, lo: int, hi: int, idle_limit: float) -> int:
    """Instances wanted. Up as soon as jobs outnumber instances; down to the minimum only after a fully idle spell."""
    need = queued + running
    if need > current:
        return max(lo, min(hi, need))
    if need == 0 and current > lo and idle_minutes >= idle_limit:
        return lo
    return current


def enabled() -> bool:
    return CONFIG.autoscale_max > CONFIG.autoscale_min and bool(CONFIG.render_api_key) and bool(CONFIG.render_service_id)


class Presence(threading.Thread):
    def __init__(self, stop: threading.Event) -> None:
        super().__init__(daemon=True, name="presence")
        self.stop = stop
        self.idle_since: float | None = None
        self.last_scale = 0.0

    def _headers(self) -> dict:
        return {"Authorization": f"Bearer {CONFIG.render_api_key}", "Accept": "application/json", "Content-Type": "application/json"}

    def _instances(self) -> int:
        r = requests.get(f"{RENDER}/services/{CONFIG.render_service_id}", headers=self._headers(), timeout=20)
        r.raise_for_status()
        return int((r.json().get("serviceDetails") or {}).get("numInstances") or 1)

    def _scale(self, n: int) -> None:
        r = requests.post(f"{RENDER}/services/{CONFIG.render_service_id}/scale", headers=self._headers(), json={"numInstances": n}, timeout=20)
        r.raise_for_status()

    def tick_scale(self, conn) -> None:
        with system(conn) as cur:
            cur.execute("SELECT * FROM blueprint.queue_depth()")
            d = cur.fetchone()
        need = d["queued"] + d["running"]
        self.idle_since = (self.idle_since or time.monotonic()) if need == 0 else None
        if d["leader"] != CONFIG.worker_id:
            return
        current = self._instances()
        idle_min = (time.monotonic() - self.idle_since) / 60 if self.idle_since else 0.0
        want = decide(d["queued"], d["running"], current, idle_min, CONFIG.autoscale_min, CONFIG.autoscale_max, CONFIG.autoscale_idle_minutes)
        if want != current:
            LOG.info("autoscale: %s queued, %s running, %s instance(s) → %s", d["queued"], d["running"], current, want)
            self._scale(want)

    def run(self) -> None:
        conn = None
        last_beat = last_scale = 0.0
        while not self.stop.is_set():
            try:
                conn = conn or connect()
                now = time.monotonic()
                if now - last_beat >= 30:
                    with system(conn) as cur:
                        cur.execute("SELECT blueprint.worker_beat(%s, %s)", (CONFIG.worker_id, BUSY.is_set()))
                    last_beat = now
                if enabled() and now - last_scale >= 60:
                    last_scale = now
                    self.tick_scale(conn)
            except Exception as e:  # noqa: BLE001  presence and scaling must never take the worker down
                LOG.warning("presence/autoscale: %s", type(e).__name__)
                try:
                    conn and conn.close()
                except Exception:  # noqa: BLE001
                    pass
                conn = None
            self.stop.wait(5)
        try:
            conn = conn or connect()
            with system(conn) as cur:
                cur.execute("SELECT blueprint.worker_beat(%s, false, true)", (CONFIG.worker_id,))
            conn.close()
        except Exception:  # noqa: BLE001
            pass
