"""Private storage: Supabase Storage REST with the service role (worker only), or a local directory in development."""
from __future__ import annotations
from pathlib import Path

import requests

from .config import CONFIG

INBOX, PACKAGES = "videos-inbox", "packages"


def _local(bucket: str, path: str) -> Path:
    root = Path(CONFIG.local_storage_dir).resolve()
    p = (root / bucket / path).resolve()
    if root not in p.parents:
        raise ValueError("unsafe storage path")
    return p


def _h(extra: dict | None = None) -> dict:
    k = CONFIG.supabase_service_role
    return {"authorization": f"Bearer {k}", "apikey": k, **(extra or {})}


def download(bucket: str, path: str, dest: Path) -> Path:
    if CONFIG.storage == "local":
        dest.write_bytes(_local(bucket, path).read_bytes()); return dest
    with requests.get(f"{CONFIG.supabase_url}/storage/v1/object/{bucket}/{path}", headers=_h(), stream=True, timeout=600) as r:
        r.raise_for_status()
        with open(dest, "wb") as f:
            for chunk in r.iter_content(1 << 20):
                f.write(chunk)
    return dest


def upload(bucket: str, path: str, src: Path, content_type: str) -> str:
    if CONFIG.storage == "local":
        t = _local(bucket, path); t.parent.mkdir(parents=True, exist_ok=True); t.write_bytes(src.read_bytes()); return path
    with open(src, "rb") as f:
        r = requests.post(f"{CONFIG.supabase_url}/storage/v1/object/{bucket}/{path}", headers=_h({"content-type": content_type, "x-upsert": "true"}), data=f, timeout=600)
    r.raise_for_status()
    return path


def copy(bucket: str, src: str, dst: str) -> str:
    if CONFIG.storage == "local":
        t = _local(bucket, dst); t.parent.mkdir(parents=True, exist_ok=True); t.write_bytes(_local(bucket, src).read_bytes()); return dst
    r = requests.post(f"{CONFIG.supabase_url}/storage/v1/object/copy", headers=_h({"content-type": "application/json"}),
                      json={"bucketId": bucket, "sourceKey": src, "destinationKey": dst}, timeout=120)
    r.raise_for_status()
    return dst


def remove(bucket: str, paths: list[str]) -> None:
    paths = [p for p in paths if p]
    if not paths:
        return
    if CONFIG.storage == "local":
        for p in paths:
            _local(bucket, p).unlink(missing_ok=True)
        return
    requests.delete(f"{CONFIG.supabase_url}/storage/v1/object/{bucket}", headers=_h({"content-type": "application/json"}), json={"prefixes": paths}, timeout=120).raise_for_status()
