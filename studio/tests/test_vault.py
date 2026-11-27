"""The vault: hub notes, never overwriting the owner's edits, append-before-create, daily notes with an index."""
from datetime import datetime

from aitherly_studio.vault import HUBS, append, daily, init_vault, read_frontmatter, write_frontmatter


def test_init_creates_hubs(tmp_path):
    created = init_vault(tmp_path)
    assert set(HUBS) <= set(created)
    assert (tmp_path / "brand/Brand.md").exists() and (tmp_path / ".git").exists()
    assert (tmp_path / "topics/inbox").is_dir() and (tmp_path / "brand/assets").is_dir()
    channel = (tmp_path / "Channel.md").read_text()
    assert "[[Brand]]" in channel and "Like You're 5" in channel and "teens and adults" in channel


def test_init_never_overwrites(tmp_path):
    init_vault(tmp_path)
    (tmp_path / "Channel.md").write_text("owner edit")
    assert init_vault(tmp_path) == []
    assert (tmp_path / "Channel.md").read_text() == "owner edit"


def test_append_links_new_note_once(tmp_path):
    init_vault(tmp_path)
    append(tmp_path, "lessons/hooks.md", "a", hub="lessons/Lessons.md")
    append(tmp_path, "lessons/hooks.md", "b", hub="lessons/Lessons.md")
    assert (tmp_path / "lessons/Lessons.md").read_text().count("[[hooks]]") == 1
    assert (tmp_path / "lessons/hooks.md").read_text().splitlines()[-1] == "b"


def test_daily_index_on_top(tmp_path):
    init_vault(tmp_path)
    d = datetime(2026, 11, 28, 9, 5)
    daily(tmp_path, d, "Brand refs made", "three refs")
    daily(tmp_path, d.replace(hour=10, minute=0), "Cast made", "56 images")
    t = (tmp_path / "daily/2026-11-28.md").read_text()
    assert t.index("- 09:05 Brand refs made") < t.index("- 10:00 Cast made") < t.index("### 09:05")
    assert "[[2026-11-28]]" in (tmp_path / "daily/Daily.md").read_text()


def test_frontmatter_round_trip(tmp_path):
    init_vault(tmp_path)
    note = tmp_path / "brand/Brand.md"
    write_frontmatter(note, {"status": "proposed", "refs": ""})
    body = note.read_text().split("---", 2)[2]
    write_frontmatter(note, {**read_frontmatter(note), "status": "approved"})
    assert read_frontmatter(note) == {"status": "approved", "refs": ""}
    assert note.read_text().split("---", 2)[2] == body
