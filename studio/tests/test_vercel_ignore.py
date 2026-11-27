"""Vercel's ignore step skips the web build only when a push changes nothing but the studio (exit 0 = skip)."""
import os
import shutil
import subprocess
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "vercel-ignore-studio.sh"


def git(repo, *args):
    subprocess.run(["git", "-C", str(repo), *args], check=True, capture_output=True,
                   env={**os.environ, "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@t", "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@t"})


def repo_with_change(tmp_path, changed):
    repo = tmp_path / "repo"
    (repo / "apps/web").mkdir(parents=True)
    (repo / "apps/web/keep.txt").write_text("x")
    git(repo.parent, "init", "-q", str(repo))
    git(repo, "add", "-A"); git(repo, "commit", "-qm", "base")
    base = subprocess.run(["git", "-C", str(repo), "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip()
    for p in changed:
        (repo / p).parent.mkdir(parents=True, exist_ok=True)
        (repo / p).write_text("changed")
    git(repo, "add", "-A"); git(repo, "commit", "-qm", "change")
    return repo, base


def run(repo, prev):
    env = {**os.environ}
    env.pop("VERCEL_GIT_PREVIOUS_SHA", None)
    if prev is not None:
        env["VERCEL_GIT_PREVIOUS_SHA"] = prev
    return subprocess.run(["bash", str(SCRIPT)], cwd=repo / "apps/web", env=env, capture_output=True).returncode


@pytest.mark.parametrize("changed, code", [
    (["studio/x.py"], 0),
    (["studio/x.py", "docs/superpowers/specs/a.md"], 0),
    (["apps/web/page.tsx"], 1),
    (["studio/x.py", "modules/blueprint/a.ts"], 1),
])
def test_skip_only_studio_changes(tmp_path, changed, code):
    repo, base = repo_with_change(tmp_path, changed)
    assert run(repo, base) == code


def test_unknown_previous_sha_builds(tmp_path):
    repo, _ = repo_with_change(tmp_path, ["studio/x.py"])
    assert run(repo, None) == 1
    assert run(repo, "0" * 40) == 1


def test_move_out_of_web_builds(tmp_path):
    repo = tmp_path / "repo"
    (repo / "apps/web").mkdir(parents=True)
    (repo / "apps/web/lib.ts").write_text("export const a = 1\n" * 20)
    git(repo.parent, "init", "-q", str(repo))
    git(repo, "add", "-A"); git(repo, "commit", "-qm", "base")
    base = subprocess.run(["git", "-C", str(repo), "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip()
    (repo / "studio").mkdir()
    git(repo, "mv", "apps/web/lib.ts", "studio/lib.ts"); git(repo, "commit", "-qm", "move")
    assert run(repo, base) == 1
