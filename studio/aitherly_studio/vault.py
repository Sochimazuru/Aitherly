"""The vault: a folder of Markdown notes (opens in Obsidian), kept in its own private Git repo.

Rules (design §8): one hub note per area; every note linked from its hub; append before creating; never overwrite what
the owner wrote; no secrets."""
from __future__ import annotations

import subprocess
from datetime import datetime
from pathlib import Path

import yaml

from .cli import command

TEMPLATES = Path(__file__).resolve().parent / "vault_templates"
HUBS = ["Channel.md", "brand/Brand.md", "jobs/Jobs.md", "topics/Topics.md", "videos/Videos.md", "lessons/Lessons.md", "daily/Daily.md"]
DIRS = ["topics/inbox", "topics/done", "brand/assets"]


def init_vault(path: Path) -> list[str]:
    path = Path(path)
    created: list[str] = []
    for d in DIRS:
        (path / d).mkdir(parents=True, exist_ok=True)
    for hub in HUBS:
        target = path / hub
        if target.exists():
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text((TEMPLATES / hub).read_text())
        created.append(hub)
    if not (path / ".git").exists():
        subprocess.run(["git", "init", "-q", str(path)], check=True, capture_output=True)
    return created


def _link(hub: Path, note: str) -> None:
    link = f"[[{Path(note).stem}]]"
    text = hub.read_text() if hub.exists() else ""
    if link not in text:
        hub.write_text(text.rstrip("\n") + f"\n- {link}\n")


def append(path: Path, note: str, text: str, *, hub: str | None = None) -> Path:
    target = Path(path) / note
    new = not target.exists()
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("a") as f:
        if not new:
            f.write("\n")
        f.write(text.rstrip("\n") + "\n")
    if new and hub:
        _link(Path(path) / hub, note)
    return target


def daily(path: Path, when: datetime, title: str, body: str) -> Path:
    day = when.strftime("%Y-%m-%d")
    target = Path(path) / "daily" / f"{day}.md"
    stamp = when.strftime("%H:%M")
    if target.exists():
        head, _, entries = target.read_text().partition("\n## Entries\n")
    else:
        head, entries = f"# {day}\n\n## Index\n", ""
        _link(Path(path) / "daily/Daily.md", target.name)
    head = head.rstrip("\n") + f"\n- {stamp} {title}\n"
    entries = entries.rstrip("\n") + f"\n\n### {stamp} {title}\n\n{body.rstrip()}\n"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(head + "\n## Entries\n" + entries.lstrip("\n"))
    return target


def read_frontmatter(note: Path) -> dict:
    text = Path(note).read_text() if Path(note).exists() else ""
    if not text.startswith("---\n"):
        return {}
    block = text[4:].split("\n---", 1)[0]
    return yaml.safe_load(block) or {}


def write_frontmatter(note: Path, data: dict) -> None:
    note = Path(note)
    text = note.read_text() if note.exists() else ""
    body = text
    if text.startswith("---\n") and "\n---" in text[4:]:
        body = text[4:].split("\n---", 1)[1]
        body = body[1:] if body.startswith("\n") else body
    note.write_text("---\n" + yaml.safe_dump(data, sort_keys=False, allow_unicode=True) + "---\n" + body)


@command("vault", "init")
def _cli_init(args, cfg) -> None:
    cfg.require("vault_path")
    created = init_vault(cfg.vault_path)
    print(f"vault at {cfg.vault_path}: " + (f"created {', '.join(created)}" if created else "already set up, nothing changed"))
