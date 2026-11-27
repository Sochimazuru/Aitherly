"""Narrator candidates are made on one rented GPU that is always closed; the owner's pick is frozen and protected."""
import json
from contextlib import contextmanager

import pytest

from aitherly_studio.ledger import Ledger
from aitherly_studio.vault import init_vault, read_frontmatter, write_frontmatter
from aitherly_studio.voice.candidates import CANDIDATES, SAMPLE, freeze_voice, make_candidates
from helpers import cfg


class FakeMachine:
    def __init__(self):
        self.opened = self.closed = 0
        self.commands = []

    @contextmanager
    def __call__(self, cfg, ledger, *, kind, stage, name, **kw):
        self.opened += 1
        try:
            yield object()
        finally:
            self.closed += 1

    def ssh(self, pod, cmd, timeout=3600):
        self.commands.append(cmd)
        return ""

    def put(self, pod, local, remote):
        pass

    def get(self, pod, remote, local):
        local.parent.mkdir(parents=True, exist_ok=True)
        local.write_bytes(b"RIFF fake wav " + remote.encode())


def made(tmp_path):
    v = tmp_path / "v"
    init_vault(v)
    fm = FakeMachine()
    paths = make_candidates(cfg(), Ledger(tmp_path / "run", 10, {}), v, machine=fm, ssh=fm.ssh, put=fm.put, get=fm.get)
    return v, fm, paths


def test_candidates_written_and_pod_closed(tmp_path):
    v, fm, paths = made(tmp_path)
    assert [p.name for p in paths] == ["candidate-A.wav", "candidate-B.wav", "candidate-C.wav"]
    assert fm.opened == fm.closed == 1
    assert read_frontmatter(v / "brand/voice/Voice.md")["narrator"] == ""
    assert any("am_michael" in c for c in fm.commands) and any("moss_say.py" in c for c in fm.commands)
    assert "satellites" in SAMPLE and len(CANDIDATES) == 3


def test_existing_candidates_skip_machine(tmp_path):
    v, _, _ = made(tmp_path)
    fm = FakeMachine()
    make_candidates(cfg(), Ledger(tmp_path / "run", 10, {}), v, machine=fm, ssh=fm.ssh, put=fm.put, get=fm.get)
    assert fm.opened == 0


def test_freeze_requires_choice(tmp_path):
    v, _, _ = made(tmp_path)
    with pytest.raises(ValueError, match="narrator"):
        freeze_voice(v)
    write_frontmatter(v / "brand/voice/Voice.md", {"narrator": "Z"})
    with pytest.raises(ValueError, match="narrator"):
        freeze_voice(v)


def test_freeze_writes_lock_and_refuses_overwrite(tmp_path):
    v, _, _ = made(tmp_path)
    write_frontmatter(v / "brand/voice/Voice.md", {"narrator": "B"})
    lock = json.loads(freeze_voice(v).read_text())
    assert lock["engine"] == "kokoro" and lock["voice"] == "bf_emma" and len(lock["sample_sha256"]) == 64
    write_frontmatter(v / "brand/voice/Voice.md", {"narrator": "A"})
    with pytest.raises(FileExistsError):
        freeze_voice(v)
    assert json.loads(freeze_voice(v, force=True).read_text())["voice"] == "am_michael"
