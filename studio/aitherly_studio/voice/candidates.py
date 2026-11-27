"""Narrator candidates. One rented GPU speaks the same sample paragraph in three voices; the owner listens, writes the
choice in brand/voice/Voice.md (`narrator: A|B|C`), and `voice freeze` locks it for every future video."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

from .. import runpod
from ..cli import command
from ..config import Config
from ..ledger import Ledger
from ..vault import read_frontmatter, write_frontmatter

REMOTE = Path(__file__).resolve().parent / "remote"
MOSS_COMMIT = "934d6826b084c46a0d033402174d5f8ac4ed2519"
SAMPLE = ("Right now, about thirty satellites are flying over your head, and every one of them is shouting the time. "
          "Your phone is quietly listening. By comparing those tiny time differences, it works out exactly where you are, "
          "to within a few metres. Here's how that actually works, like you're five.")
CANDIDATES = [
    {"id": "A", "engine": "kokoro", "voice": "am_michael", "speed": 1.0},
    {"id": "B", "engine": "kokoro", "voice": "bf_emma", "speed": 1.0},
    {"id": "C", "engine": "moss-voicegenerator", "seed": 21, "commit": MOSS_COMMIT,
     "instruction": ("Warm, friendly narrator in their late twenties with a smile in the voice, clear standard American "
                     "English, relaxed medium pace, playful curiosity, like explaining something amazing to a good friend. "
                     "Never childish, never over the top.")},
]


def _dir(vault: Path) -> Path:
    return Path(vault) / "brand/voice"


def _note(vault: Path) -> Path:
    return _dir(vault) / "Voice.md"


def _write_note(vault: Path) -> None:
    note = _note(vault)
    if note.exists():
        return
    lines = ["# Narrator", "", "Links: [[Brand]]", "", "Listen to the three candidates, then write the letter of your choice in",
             "`narrator:` above and run `voice freeze`.", "", f"> {SAMPLE}", ""]
    for c in CANDIDATES:
        how = f"Kokoro preset `{c['voice']}`" if c["engine"] == "kokoro" else f"designed voice: {c['instruction']}"
        lines += [f"## {c['id']}", how, f"![[candidate-{c['id']}.wav]]", ""]
    note.write_text("\n".join(lines))
    write_frontmatter(note, {"narrator": ""})


def make_candidates(cfg: Config, ledger: Ledger, vault: Path, *, machine=runpod.machine, ssh=runpod.ssh, put=runpod.put,
                    get=runpod.get) -> list[Path]:
    out = _dir(vault)
    out.mkdir(parents=True, exist_ok=True)
    paths = [out / f"candidate-{c['id']}.wav" for c in CANDIDATES]
    todo = [(c, p) for c, p in zip(CANDIDATES, paths) if not p.exists()]
    if todo:
        with machine(cfg, ledger, kind="gpu", stage="voice", name="studio-voice") as pod:
            put(pod, REMOTE, "/root/remote")
            ssh(pod, "bash /root/remote/setup.sh", timeout=3600)
            ssh(pod, f"cat > /root/sample.txt <<'EOS'\n{SAMPLE}\nEOS")
            for c, p in todo:
                raw, wav = f"/root/raw-{c['id']}.wav", f"/root/candidate-{c['id']}.wav"
                if c["engine"] == "kokoro":
                    run = f"python /root/remote/kokoro_say.py /root/sample.txt {c['voice']} {c['speed']} {raw}"
                else:
                    ssh(pod, f"cat > /root/instr-{c['id']}.txt <<'EOS'\n{c['instruction']}\nEOS")
                    run = f"python /root/remote/moss_say.py /root/sample.txt /root/instr-{c['id']}.txt {c['seed']} {raw}"
                ssh(pod, f". /root/venv/bin/activate && {run} && ffmpeg -loglevel error -y -i {raw} -ac 1 -ar 24000 {wav}", timeout=1800)
                get(pod, wav, p)
    _write_note(vault)
    return paths


def freeze_voice(vault: Path, *, force: bool = False) -> Path:
    choice = str(read_frontmatter(_note(vault)).get("narrator") or "").strip().upper()
    cand = next((c for c in CANDIDATES if c["id"] == choice), None)
    if not cand:
        raise ValueError("set `narrator: A`, `B` or `C` in brand/voice/Voice.md first")
    lock = _dir(vault) / "voice.lock.json"
    if lock.exists() and not force:
        raise FileExistsError("the narrator is already frozen; changing it is deliberate: use `voice freeze --force`")
    sample = _dir(vault) / f"candidate-{choice}.wav"
    data = {**cand, "sample": sample.name, "sample_sha256": hashlib.sha256(sample.read_bytes()).hexdigest(), "text": SAMPLE}
    lock.write_text(json.dumps(data, indent=2) + "\n")
    return lock


@command("voice", "candidates")
def _cli_candidates(args, cfg) -> None:
    cfg.require("runpod_key", "vault_path")
    led = Ledger(cfg.runs_path / "brand-kit", cfg.run_limit_usd, cfg.stage_caps)
    paths = make_candidates(cfg, led, cfg.vault_path)
    print("candidates: " + ", ".join(p.name for p in paths) + f". Pick one in {_note(cfg.vault_path)}, then `voice freeze`.")


@command("voice", "freeze", lambda p: p.add_argument("--force", action="store_true"))
def _cli_freeze(args, cfg) -> None:
    cfg.require("vault_path")
    print(freeze_voice(cfg.vault_path, force=args.force))
