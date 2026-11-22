"""Package projections of blueprint.json: Markdown, the branded PDF (WeasyPrint, Aitherly tokens + Geist) and prompt files."""
from __future__ import annotations

import html
import json
from pathlib import Path

from .config import ASSETS

# Mirrors apps/web/styles/tokens.ts (the CSS variables in globals.css are the source of truth).
T = {"paper": "#050505", "surface": "#0a0a0a", "surface2": "#141414", "line": "#1f1f1f", "ink": "#f5f5f5", "ink2": "#d4d4d8",
     "muted": "#a1a1aa", "faint": "#71717a", "spruce": "#6fb59a", "spruceSoft": "#10221b", "amber": "#e2b866"}
FOOTER = ("Aitherly Blueprint studies video structure for learning and remaking with your own materials. "
          "It does not host, copy or redistribute third-party content.")


def blueprint_markdown(b: dict, kind: str = "blueprint") -> str:
    m, r = b.get("meta", {}), b.get("retention", {})
    L = [f"# {m.get('title') or ('Breakdown' if kind == 'breakdown' else 'Blueprint')}", "", m.get("summary", ""), ""]
    if kind == "breakdown":
        p = r.get("pacing", {})
        L += ["## Shot-by-shot breakdown (tools only)", "", f"Average shot: {p.get('avg_shot_sec')} s · Cuts per minute: {p.get('cuts_per_minute')}", "",
              "| # | Start | Length (s) | Made with |", "|---|---|---|---|"]
        L += [f"| {s.get('id')} | {s.get('start')} | {s.get('duration')} | {s.get('on_screen')} |" for s in b.get("scenes", [])]
        L += ["", "Upgrade to a full blueprint for the script skeleton, character bible, prompts, voiceover spec and edit notes.", "", f"_{FOOTER}_"]
        return "\n".join(L)
    L += ["## Retention anatomy", "", f"**Hook:** {r.get('hook_pattern', '')}", ""]
    L += [f"- **{o.get('at', '')}** opens: {o.get('setup', '')} → pays off: {o.get('payoff', '')}" for o in r.get("open_loops", [])]
    L += ["", "## Script skeleton", ""]
    for s in b.get("script_skeleton", []):
        L += [f"### {s.get('section', '')}", s.get("purpose", ""), *[f"- {x}" for x in s.get("beats", [])], ""]
    L += ["## Character bible", ""]
    for c in b.get("characters", []):
        L += [f"### {c.get('name')} ({c.get('role', '')})", f"- Look: {c.get('look', '')}", f"- Wardrobe: {c.get('wardrobe', '')}", f"- Voice: {c.get('voice', '')}",
              "", "```", c.get("consistency_prompt", ""), "```", ""]
    st = b.get("style") or {}
    card = [(k.replace("_", " ").capitalize(), st.get(k)) for k in ("render", "proportions", "shading", "lighting", "lens", "motion_feel") if st.get(k)]
    if card:
        L += ["## Style card", "", *[f"- **{k}:** {x}" for k, x in card], ""]
    pal = st.get("palette") or []
    if pal:
        L += ["## Colour palette (measured from the video)", "", *[f"- {c.get('name')} `{c.get('hex')}` · {round(100 * (c.get('share') or 0))}%{' (accent)' if c.get('role') == 'accent' else ''}" for c in pal], ""]
    risky = [s for s in b.get("scenes", []) if (s.get("risk") or {}).get("level") in ("medium", "high")]
    if any(s.get("risk") for s in b.get("scenes", [])):
        L += ["## Retake risk", "", f"{len(b.get('scenes', [])) - len(risky)} of {len(b.get('scenes', []))} scenes should work on the first take.", ""]
        L += [f"- **{s.get('id')}** ({s['risk']['level']}): {', '.join(s['risk'].get('reasons', []))}. {' '.join(s['risk'].get('tips', []))} {s['risk'].get('tools', '')}" for s in risky]
        L += [""]
    L += ["## Scenes and shot list", "", "| # | Start | Length | Shot | Camera (measured) | On screen | Cast | Retake risk | Narration |", "|---|---|---|---|---|---|---|---|---|"]
    L += [f"| {s.get('id')} | {s.get('start', '')} | {s.get('duration') or ''} | {s.get('shot', '')} | {s.get('camera_measured') or s.get('motion', '')} | {s.get('on_screen', '')} | {', '.join(s.get('cast') or [])} | {(s.get('risk') or {}).get('level', '')} | {s.get('narration_summary', '')} |".replace("\n", " ")
          for s in b.get("scenes", [])]
    v = b.get("voiceover_spec", {})
    L += ["", "## Voiceover spec", "", f"- Voice: {v.get('voice', '')}", f"- Tone: {v.get('tone', '')}", f"- Pace: {v.get('pace_wpm') or '—'} wpm",
          *[f"- {n}" for n in v.get("notes", [])], "", "## Edit notes", "", *[f"- {n}" for n in b.get("edit_notes", [])],
          "", "## How to use this blueprint", "", *[f"{i}. {x}" for i, x in enumerate(HOW_TO, 1)],
          "", "## Regeneration checklist", "", *[f"- [ ] {n}" for n in b.get("regeneration_checklist", [])], "",
          "## Platform prompts", "", "See the prompts folder in this package (one file per tool).", "", f"_{FOOTER}_"]
    return "\n".join(L)


# Same steps as HOW_TO in apps/web/lib/blueprint-howto.ts (keep the two in sync).
HOW_TO = [
    'Pick a reference: a video in your niche that performs well. Run a blueprint on it.',
    'Make one reference image per character, using the character prompts.',
    'Fill in the script skeleton with your own topic.',
    "For each scene, make its first frame from the first-frame prompt, using the reference image of every character in that scene's cast. Then animate it in Veo, Kling or Hailuo with the motion prompt (or use the full scene prompt for text-to-video).",
    'Generate the voiceover in ElevenLabs, following the voiceover spec.',
    'Cut it together in CapCut using the edit notes.',
]


def prompts_files(b: dict) -> dict[str, str]:
    pp = b.get("platform_prompts", {})
    return {
        "veo3.json": json.dumps(pp.get("veo3_json", []), ensure_ascii=False, indent=2),
        "kling.txt": "\n\n".join(f"Scene {i + 1}: {p}" for i, p in enumerate(pp.get("kling", []))),
        "hailuo.txt": "\n\n".join(f"Scene {i + 1}: {p}" for i, p in enumerate(pp.get("hailuo", []))),
        "first-frames.txt": "\n\n".join(f"Scene {i + 1}: {p}" for i, p in enumerate(pp.get("first_frame", []))),
        "motion.txt": "\n\n".join(f"Scene {i + 1}: {p}" for i, p in enumerate(pp.get("motion", []))),
        "capcut-checklist.md": "\n".join(f"- [ ] {x}" for x in pp.get("capcut_checklist", [])),
        "midjourney-characters.txt": "\n\n".join(pp.get("midjourney_char_refs", [])),
        "elevenlabs-voiceover.txt": str(pp.get("elevenlabs", "")),
    }


def _e(x: object) -> str:
    return html.escape(str(x or ""))


def _css() -> str:
    fonts = ASSETS / "fonts"
    faces = "".join(f"@font-face{{font-family:'Geist';src:url('{(fonts / f'Geist-{w}.woff2').as_uri()}') format('woff2');font-weight:{n}}}"
                    for w, n in (("Regular", 400), ("Medium", 500), ("SemiBold", 600), ("Bold", 700)))
    faces += f"@font-face{{font-family:'Geist Mono';src:url('{(fonts / 'GeistMono-Regular.woff2').as_uri()}') format('woff2')}}"
    return faces + f"""
@page {{ size: A4; margin: 18mm 16mm 20mm; background: {T['paper']};
  @bottom-center {{ content: "Aitherly Blueprint · " counter(page); font: 8pt 'Geist'; color: {T['faint']}; }} }}
body {{ font-family: 'Geist', sans-serif; color: {T['ink2']}; font-size: 9.5pt; line-height: 1.5; }}
h1 {{ font-size: 26pt; color: {T['ink']}; margin: 0 0 6pt; letter-spacing: -0.02em; }}
h2 {{ font-size: 14pt; color: {T['ink']}; border-bottom: 1px solid {T['line']}; padding-bottom: 4pt; margin-top: 18pt; page-break-after: avoid; }}
h3 {{ font-size: 10.5pt; color: {T['spruce']}; margin: 10pt 0 2pt; }}
.cover {{ page-break-after: always; padding-top: 60mm; }}
.eyebrow {{ font-size: 8pt; text-transform: uppercase; letter-spacing: 0.12em; color: {T['spruce']}; }}
.lede {{ font-size: 12pt; color: {T['ink2']}; max-width: 150mm; }}
.chip {{ display: inline-block; border: 1px solid {T['line']}; border-radius: 99px; padding: 2pt 8pt; margin: 2pt 4pt 0 0; color: {T['muted']}; font-size: 8pt; }}
table {{ width: 100%; border-collapse: collapse; font-size: 8.5pt; }}
th {{ text-align: left; color: {T['muted']}; font-weight: 500; border-bottom: 1px solid {T['line']}; padding: 4pt; }}
td {{ border-bottom: 1px solid {T['line']}; padding: 4pt; vertical-align: top; }}
pre, code {{ font-family: 'Geist Mono', monospace; font-size: 8pt; white-space: pre-wrap; background: {T['surface2']}; color: {T['ink2']}; padding: 6pt; border-radius: 6pt; display: block; }}
.card {{ background: {T['surface']}; border: 1px solid {T['line']}; border-radius: 8pt; padding: 8pt 10pt; margin: 6pt 0; page-break-inside: avoid; }}
.foot {{ color: {T['faint']}; font-size: 8pt; margin-top: 24pt; }}
"""


def render_html(b: dict, kind: str) -> str:
    m, r = b.get("meta", {}), b.get("retention", {})
    p = r.get("pacing", {})
    title = m.get("title") or ("Breakdown" if kind == "breakdown" else "Blueprint")
    h = [f"<html><head><meta charset='utf-8'><style>{_css()}</style></head><body>",
         f"<section class='cover'><div class='eyebrow'>Aitherly {'Breakdown' if kind == 'breakdown' else 'Blueprint'}</div><h1>{_e(title)}</h1>",
         f"<p class='lede'>{_e(m.get('summary'))}</p>",
         f"<span class='chip'>{_e(m.get('niche') or 'video')}</span><span class='chip'>{_e(round((m.get('duration_sec') or 0) / 60, 1))} min</span>",
         f"<span class='chip'>{len(b.get('scenes', []))} scenes</span><span class='chip'>{_e(p.get('cuts_per_minute'))} cuts/min</span></section>"]
    if kind != "breakdown":
        h += [f"<h2>Retention anatomy</h2><div class='card'><h3>Hook</h3><p>{_e(r.get('hook_pattern'))}</p></div>"]
        if r.get("open_loops"):
            h += ["<table><tr><th>At</th><th>Opens</th><th>Pays off</th></tr>", *[f"<tr><td>{_e(o.get('at'))}</td><td>{_e(o.get('setup'))}</td><td>{_e(o.get('payoff'))}</td></tr>" for o in r["open_loops"]], "</table>"]
        if p.get("map"):
            h += ["<h3>Pacing map</h3><table><tr><th>At</th><th>Beat</th><th>Energy</th></tr>", *[f"<tr><td>{_e(x.get('at'))}</td><td>{_e(x.get('beat'))}</td><td>{_e(x.get('energy'))}</td></tr>" for x in p["map"]], "</table>"]
        h += ["<h2>Script skeleton</h2>", *[f"<div class='card'><h3>{_e(s.get('section'))}</h3><p>{_e(s.get('purpose'))}</p><ul>{''.join(f'<li>{_e(x)}</li>' for x in s.get('beats', []))}</ul></div>" for s in b.get("script_skeleton", [])]]
        h += ["<h2>Character bible</h2>", *[f"<div class='card'><h3>{_e(c.get('name'))} · {_e(c.get('role'))}</h3><p>Look: {_e(c.get('look'))}<br>Wardrobe: {_e(c.get('wardrobe'))}<br>Voice: {_e(c.get('voice'))}</p><pre>{_e(c.get('consistency_prompt'))}</pre></div>" for c in b.get("characters", [])]]
    cols = ("<tr><th>#</th><th>Start</th><th>Length</th><th>Made with</th></tr>" if kind == "breakdown" else "<tr><th>#</th><th>Start</th><th>Shot</th><th>Motion</th><th>On screen</th><th>Narration</th></tr>")
    rows = [f"<tr><td>{_e(s.get('id'))}</td><td>{_e(s.get('start'))}</td><td>{_e(s.get('duration'))} s</td><td>{_e(s.get('on_screen'))}</td></tr>" if kind == "breakdown" else
            f"<tr><td>{_e(s.get('id'))}</td><td>{_e(s.get('start'))}</td><td>{_e(s.get('shot'))}</td><td>{_e(s.get('camera_measured') or s.get('motion'))}</td><td>{_e(s.get('on_screen'))}{('<br><small>Cast: ' + _e(', '.join(s['cast'])) + '</small>') if s.get('cast') else ''}{('<br><small>Retake risk ' + _e(s['risk']['level']) + ': ' + _e(', '.join(s['risk'].get('reasons', []))) + '</small>') if (s.get('risk') or {}).get('level') in ('medium', 'high') else ''}</td><td>{_e(s.get('narration_summary'))}</td></tr>" for s in b.get("scenes", [])]
    h += [f"<h2>{'Shot-by-shot breakdown' if kind == 'breakdown' else 'Scenes and shot list'}</h2><table>{cols}{''.join(rows)}</table>"]
    if kind != "breakdown":
        pp, v = b.get("platform_prompts", {}), b.get("voiceover_spec", {})
        h += ["<h2>Platform prompts</h2>"]
        for label, key in (("First frame (image prompt)", "first_frame"), ("Motion (image-to-video)", "motion"), ("Kling", "kling"), ("Hailuo", "hailuo")):
            if pp.get(key):
                h += [f"<h3>{label}</h3>", *[f"<pre>Scene {i + 1}: {_e(x)}</pre>" for i, x in enumerate(pp[key])]]
        if pp.get("veo3_json"):
            h += ["<h3>Veo 3 (JSON)</h3>", f"<pre>{_e(json.dumps(pp['veo3_json'][:6], ensure_ascii=False, indent=1))}</pre>"]
        if pp.get("capcut_checklist"):
            h += ["<h3>CapCut checklist</h3><ul>", *[f"<li>{_e(x)}</li>" for x in pp["capcut_checklist"]], "</ul>"]
        h += [f"<h2>Voiceover spec</h2><div class='card'><p>Voice: {_e(v.get('voice'))} · Tone: {_e(v.get('tone'))} · Pace: {_e(v.get('pace_wpm') or '—')} wpm</p>",
              f"<ul>{''.join(f'<li>{_e(n)}</li>' for n in v.get('notes', []))}</ul><pre>{_e(pp.get('elevenlabs'))}</pre></div>",
              "<h2>Edit notes</h2><ul>", *[f"<li>{_e(n)}</li>" for n in b.get("edit_notes", [])], "</ul>",
              "<h2>How to use this blueprint</h2><ol>", *[f"<li>{_e(x)}</li>" for x in HOW_TO], "</ol>",
              "<h2>Regeneration checklist</h2><ul>", *[f"<li>{_e(n)}</li>" for n in b.get("regeneration_checklist", [])], "</ul>"]
    else:
        h += ["<p class='lede'>Upgrade to a full blueprint for the script skeleton, character bible, platform prompts, voiceover spec and edit notes.</p>"]
    h += [f"<p class='foot'>{_e(FOOTER)}<br>Analysis engine built on open-source rea-video (Apache-2.0) and rea-toon (by permission).</p></body></html>"]
    return "".join(h)


def render_pdf(b: dict, kind: str, dest: Path) -> Path:
    from weasyprint import HTML  # imported lazily: system libraries only exist in the worker image
    HTML(string=render_html(b, kind), base_url=str(ASSETS)).write_pdf(str(dest))
    return dest
