"""Postgres access. The worker logs in as app_login and works inside one tenant per job:
SET LOCAL ROLE app_blueprint + app.workspace_id, exactly like the web app (forced row-level security applies)."""
from __future__ import annotations
import contextlib
import os
import tempfile
from typing import Any, Iterator

import psycopg
from psycopg.rows import dict_row

from .config import CONFIG

_ca_file: str | None = None


def _conninfo() -> dict[str, Any]:
    global _ca_file
    extra: dict[str, Any] = {"prepare_threshold": None, "row_factory": dict_row, "autocommit": False}
    if CONFIG.database_ssl_ca:
        if not _ca_file:
            fd, _ca_file = tempfile.mkstemp(suffix=".crt"); os.write(fd, CONFIG.database_ssl_ca.encode()); os.close(fd)
        extra.update(sslmode="verify-full", sslrootcert=_ca_file)
    return extra


def connect() -> psycopg.Connection:
    return psycopg.connect(CONFIG.database_url, **_conninfo())


@contextlib.contextmanager
def tenant(conn: psycopg.Connection, workspace_id: str) -> Iterator[psycopg.Cursor]:
    """One transaction as app_blueprint inside one workspace."""
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute("SET LOCAL ROLE app_blueprint")
            cur.execute("SELECT set_config('app.workspace_id', %s, true)", (workspace_id,))
            yield cur


@contextlib.contextmanager
def system(conn: psycopg.Connection) -> Iterator[psycopg.Cursor]:
    """A transaction as app_blueprint without a tenant: only the SECURITY DEFINER functions are usable."""
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute("SET LOCAL ROLE app_blueprint")
            yield cur
