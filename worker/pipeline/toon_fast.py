"""rea-toon's drama layer for a blueprint, without the passes a blueprint never reads.

`rea-toon analyze` runs perceive -> breakdown -> report. Profiled on a 101 s video (12 shots, 4 CPUs) it took 20.5
minutes, of which the model calls were 57 s; the rest was local CPU work:
  * on-screen text timing (breakdown.screen_text): 943 s (77 %). For every caption it seeks through the shot every
    0.2 s and OCRs the crop, to know when the caption shows and its colour so a remake can redraw it there;
  * its own burned-in subtitle OCR (subtitles.extract), every 0.2 s of video: 148 s (12 %). rea-video's speech
    transcript, which rea-toon already reads, carries the words;
  * freeze frames and motion style (breakdown.motion): 91 s (8 %).
And its last step, the "viral analysis" report, refuses to run unless every shot got one of eight short-drama
emotions (爽 憋 虐 甜 笑 悬 惊 燃); on anything that is not a drama the model answers other labels and the whole run
exits with an error, after VIDEO.md is written.

Here: the same rea-toon functions (ingest, perceive, breakdown: cast, who says what, scenes, looks, staging, beats),
with those passes switched off for this process, and no report. rea-toon's own files are not changed.

    python -m pipeline.toon_fast <work dir> --source <video> --lang en --workers 3 --title <title>
"""
from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

SKIPPED = "skipped (not used by the blueprint)"


def _patch() -> None:
    import rea_toon.subtitles as subtitles
    from rea_toon.breakdown import motion, screen_text

    subtitles.extract = lambda video, step=0.2, band=None: []           # perceive: no burned-in subtitle OCR
    screen_text.screen_text = lambda *a, **k: 0                           # breakdown: no on-screen text timing
    motion.freezes = lambda *a, **k: SKIPPED                              # breakdown: no freeze-frame pass
    motion.motions = lambda *a, **k: SKIPPED                              # breakdown: no motion-style pass


def run(work: Path, source: Path, title: str, lang_code: str, workers: int) -> Path:
    """Perceive and break down `source` into `work` (which may already hold rea-video's decomp/). Returns VIDEO.md."""
    _patch()
    from rea_toon import lang, layout, pipeline
    from rea_toon.ingest import ingest

    ingest(str(source), work, title=title or None)
    lang.keep(work, lang_code)
    lang.activate(lang.of(work))
    pipeline.perceive(work, use_vlm=True, workers=workers)
    pipeline.breakdown(work, workers=workers)
    return work / "VIDEO.md"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="toon_fast")
    ap.add_argument("work"); ap.add_argument("--source", required=True); ap.add_argument("--title", default="")
    ap.add_argument("--lang", default="en"); ap.add_argument("--workers", type=int, default=3)
    a = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", datefmt="%H:%M:%S")
    for noisy in ("urllib3", "httpx", "PIL"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
    md = run(Path(a.work).expanduser().resolve(), Path(a.source), a.title, a.lang, a.workers)
    return 0 if md.is_file() else 1


if __name__ == "__main__":
    sys.exit(main())
