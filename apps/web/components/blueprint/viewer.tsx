"use client";
/**
 * Blueprint viewer, rendered straight from blueprint.json.
 *
 * First glance: a one-screen summary (title, length, scenes, characters), a timeline with one block per scene coloured by
 * retake risk, a tool switch (Kling / Veo 3 / Hailuo) and a three-step "start here". Shots are cards that carry their own
 * prompts for the chosen tool, so nothing has to be matched across tabs. Older blueprints without risk, clip plans or
 * first-frame prompts render the same layout with those parts left out.
 */
import { useEffect, useState } from "react";
import { CopyIcon, CheckIcon, DownloadIcon } from "lucide-react";
import { cx } from "@/components/ui";
import { HOW_TO } from "@/lib/blueprint-howto";

type P = any; // blueprint.json (validated on the worker against the schema in worker/pipeline/schema.py)
const TABS = [["overview", "Overview"], ["shots", "Shots"], ["characters", "Characters"], ["story", "Story & pacing"],
  ["voice", "Voice & edit"], ["prompts", "All prompts"], ["howto", "How to use"]] as const;
const FILES: [string, string][] = [["pdf", "PDF"], ["md", "Markdown"], ["json", "JSON"], ["prompts", "Prompts (.zip)"], ["report", "Shot report (.html)"], ["video_md", "VIDEO.md"]];
const TOOLS = [["kling", "Kling"], ["veo3", "Veo 3"], ["hailuo", "Hailuo"]] as const;
type Tool = (typeof TOOLS)[number][0];
const RISK: Record<string, { dot: string; text: string; bar: string; label: string }> = {
  low: { dot: "bg-spruce", text: "text-spruce-ink", bar: "bg-spruce/70", label: "should work first take" },
  medium: { dot: "bg-amber-500", text: "text-amber-600", bar: "bg-amber-500/80", label: "may need a retry" },
  high: { dot: "bg-red-500", text: "text-red-500", bar: "bg-red-500/80", label: "hard for today's models" },
};

function Copy({ text, label, children }: { text: string; label: string; children?: React.ReactNode }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" aria-label={`Copy ${label}`} onClick={() => navigator.clipboard?.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); })}
      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-line px-2 text-[12px] text-muted transition-colors hover:text-ink">
      {ok ? <CheckIcon className="size-3.5 text-spruce" aria-hidden /> : <CopyIcon className="size-3.5" aria-hidden />}{ok ? "Copied" : children ?? "Copy"}
    </button>
  );
}
function Block({ title, copy, children }: { title: string; copy: string; children: React.ReactNode }) {
  return <section className="card flex flex-col gap-3 p-4"><div className="flex items-center justify-between gap-3"><h3 className="title-card">{title}</h3><Copy text={copy} label={title} /></div>{children}</section>;
}
const list = (xs: unknown[]) => (xs ?? []).map((x) => `- ${typeof x === "string" ? x : JSON.stringify(x)}`).join("\n");
const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`;
const COUNT = ["", "One", "Two", "Three", "Four", "Five", "Six"];

/** "One 5 s clip, trim to 3.2 s" / "Two 10 s clips" from the worker's per-tool clip plan. */
function clipPlan(clips: number[] | undefined, dur: number | undefined) {
  if (!clips?.length) return null;
  const n = clips.length, total = clips.reduce((a, c) => a + c, 0), same = clips.every((c) => c === clips[0]);
  const what = same ? `${COUNT[n] ?? n} ${clips[0]} s clip${n > 1 ? "s" : ""}` : clips.map((c) => `${c} s`).join(" + ");
  return typeof dur === "number" && total - dur > 0.3 ? `${what}, trim to ${dur} s` : what;
}
/** One scene's frame from the package's contact sheet (thumbs.jpg, `cols` frames per row), drawn as a background slice. */
function Thumb({ src, layout, i, label }: { src?: string; layout?: { cols: number; rows: number; w: number; h: number; n: number }; i: number; label: string }) {
  if (!src || !layout || i >= layout.n) return null;
  const col = i % layout.cols, row = Math.floor(i / layout.cols);
  return <div role="img" aria-label={label} className="w-full shrink-0 overflow-hidden rounded-lg border border-line bg-surface-2 sm:w-44"
    style={{ aspectRatio: `${layout.w} / ${layout.h}`, backgroundImage: `url(${src})`, backgroundSize: `${layout.cols * 100}% ${layout.rows * 100}%`,
      backgroundPosition: `${layout.cols > 1 ? (col / (layout.cols - 1)) * 100 : 0}% ${layout.rows > 1 ? (row / (layout.rows - 1)) * 100 : 0}%` }} />;
}
/** The prompt to paste for one scene in the chosen tool. */
function toolPrompt(pp: P, tool: Tool, i: number): string {
  if (tool === "veo3") { const j = pp.veo3_json?.[i]; return j ? (typeof j === "string" ? j : JSON.stringify(j, null, 2)) : ""; }
  return pp[tool]?.[i] || pp.motion?.[i] || "";
}

export function BlueprintViewer({ payload: b, kind, links }: { payload: P; kind: "breakdown" | "blueprint"; links: Record<string, string> }) {
  const full = kind === "blueprint";
  const tabs = full ? TABS : TABS.filter(([k]) => k === "overview" || k === "shots");
  const [tab, setTab] = useState<string>("overview");
  const [tool, setToolState] = useState<Tool>("kling");
  useEffect(() => { try { const t = localStorage.getItem("bp-tool"); if (t === "kling" || t === "veo3" || t === "hailuo") setToolState(t); } catch { /* storage unavailable */ } }, []);
  const setTool = (t: Tool) => { setToolState(t); try { localStorage.setItem("bp-tool", t); } catch { /* storage unavailable */ } };
  const r = b.retention ?? {}; const pp = b.platform_prompts ?? {}; const v = b.voiceover_spec ?? {};
  const scenes = (b.scenes ?? []) as P[];
  const chars = (b.characters ?? []) as P[];
  const hasRisk = full && scenes.some((s) => s.risk);
  const counts = { low: 0, medium: 0, high: 0 } as Record<string, number>;
  scenes.forEach((s) => { if (s.risk?.level) counts[s.risk.level] = (counts[s.risk.level] ?? 0) + 1; });
  const totalDur = scenes.reduce((a, s) => a + (typeof s.duration === "number" && s.duration > 0 ? s.duration : 0), 0);
  const goShot = (id: string) => { setTab("shots"); setTimeout(() => document.getElementById(`scene-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); };
  const toolName = TOOLS.find(([k]) => k === tool)?.[1] ?? "Kling";

  return (
    <div className="flex flex-col gap-5" data-testid="blueprint-viewer">
      {/* ── at a glance ─────────────────────────────────────────────────────────────────────────────────────────── */}
      <section className="card flex flex-col gap-4 p-4 sm:p-5" data-testid="at-a-glance" aria-label="Blueprint at a glance">
        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-lg font-semibold leading-snug text-ink sm:text-xl">{b.meta?.title || "Your blueprint"}</h2>
          <p className="text-[13px] text-muted">
            {[b.meta?.duration_sec ? mmss(b.meta.duration_sec) : null, `${scenes.length} scene${scenes.length === 1 ? "" : "s"}`,
              full && chars.length ? `${chars.length} character${chars.length === 1 ? "" : "s"}` : null, r.pacing?.cuts_per_minute ? `${r.pacing.cuts_per_minute} cuts a minute` : null].filter(Boolean).join(" · ")}
          </p>
        </div>
        {scenes.length > 0 && <div className="flex flex-col gap-2">
          <div className="flex h-9 w-full gap-[2px] overflow-hidden rounded-lg" role="list" aria-label="Scenes on a timeline">
            {scenes.map((s) => {
              const w = totalDur > 0 && typeof s.duration === "number" && s.duration > 0 ? s.duration : totalDur > 0 ? 0.5 : 1;
              const lv = s.risk?.level as string | undefined;
              return <div key={s.id} role="listitem" className="min-w-[6px]" style={{ flexGrow: w, flexBasis: 0 }}>
                <button type="button" onClick={() => goShot(String(s.id))}
                  aria-label={`Scene ${s.id}${s.start ? ` at ${s.start}` : ""}${lv ? `, retake risk ${lv}` : ""}`} title={`${s.id} · ${s.start ?? ""}${typeof s.duration === "number" ? ` · ${s.duration} s` : ""}${lv ? ` · ${lv} risk` : ""}`}
                  className={cx("flex h-full w-full items-center justify-center overflow-hidden text-[11px] font-medium text-ink/80 transition-opacity hover:opacity-80", lv ? RISK[lv]?.bar : "bg-spruce/25 hover:bg-spruce/40")}>
                  <span className="mono truncate px-0.5" aria-hidden>{s.id}</span></button></div>;
            })}
          </div>
          {hasRisk
            ? <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2" data-testid="risk-summary">
                {(["low", "medium", "high"] as const).map((l) => <span key={l} className="inline-flex items-center gap-1.5"><span className={cx("size-2 rounded-full", RISK[l].dot)} aria-hidden /><b className="font-semibold text-ink">{counts[l] ?? 0}</b> {RISK[l].label}</span>)}
              </p>
            : <p className="caption">Each block is a scene, sized by its length. Select one to open it.</p>}
        </div>}
        {full && <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2" role="radiogroup" aria-label="I generate with">
            <span className="text-[13px] text-muted">I generate with</span>
            <div className="inline-flex rounded-lg border border-line p-0.5">
              {TOOLS.map(([k, label]) => <button key={k} type="button" role="radio" aria-checked={tool === k} onClick={() => setTool(k)} data-testid={`tool-${k}`}
                className={cx("rounded-md px-2.5 py-1 text-[13px] font-medium transition-colors", tool === k ? "bg-spruce/15 text-spruce-ink" : "text-muted hover:text-ink")}>{label}</button>)}
            </div>
          </div>
          <ol className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]" aria-label="Start here">
            <li className="text-muted">Start here:</li>
            {([["characters", "1 Make the characters"], ["shots", "2 Make each shot"], ["voice", "3 Voice & edit"]] as const).map(([k, label]) =>
              <li key={k}><button type="button" onClick={() => setTab(k)} className="font-medium text-spruce-ink underline-offset-4 hover:underline">{label}</button></li>)}
          </ol>
        </div>}
      </section>

      <div className="flex flex-wrap items-center gap-2" aria-label="Downloads">
        {FILES.filter(([k]) => links[k]).map(([k, label]) => (
          <a key={k} href={links[k]} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 text-[13px] text-ink transition-colors hover:bg-surface-2" data-testid={`download-${k}`}>
            <DownloadIcon className="size-3.5" aria-hidden />{label}</a>
        ))}
      </div>

      <div role="tablist" aria-label="Blueprint sections" className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto overscroll-x-contain border-b border-line px-1">
        {tabs.map(([k, label]) => (
          <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={(e) => { setTab(k); e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" }); }} data-testid={`tab-${k}`}
            className={cx("relative shrink-0 px-3 pb-2.5 pt-1 text-[13.5px] font-medium transition-colors", tab === k ? "text-ink" : "text-muted hover:text-ink")}>
            {label}{tab === k && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-spruce" />}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="flex flex-col gap-4">
        {tab === "overview" && <>
          <Block title="Summary" copy={b.meta?.summary ?? ""}><p className="text-sm text-ink-2">{b.meta?.summary}</p>
            <dl className="grid grid-cols-2 gap-3 text-[13px] sm:grid-cols-4">
              <div><dt className="caption">Niche</dt><dd>{b.meta?.niche || "—"}</dd></div>
              <div><dt className="caption">Length</dt><dd>{b.meta?.duration_sec ? mmss(b.meta.duration_sec) : "—"}</dd></div>
              <div><dt className="caption">Scenes</dt><dd>{scenes.length}</dd></div>
              <div><dt className="caption">Cuts per minute</dt><dd>{r.pacing?.cuts_per_minute ?? "—"}</dd></div>
            </dl></Block>
          {hasRisk && (counts.medium ?? 0) + (counts.high ?? 0) > 0 && (() => { const flagged = scenes.filter((s) => s.risk && s.risk.level !== "low");
            return <Block title="Scenes to watch" copy={flagged.map((s) => `${s.id} [${s.risk.level}] ${(s.risk.reasons ?? []).join(", ")}: ${(s.risk.tips ?? []).join(" ")}`).join("\n")}>
              <ul className="flex flex-col gap-2 text-[13px]">{flagged.map((s) => <li key={s.id}>
                <button type="button" onClick={() => goShot(String(s.id))} className="mono text-spruce-ink underline-offset-4 hover:underline">{s.id}</button>{" "}
                <span className={RISK[s.risk.level]?.text}>{s.risk.level}</span> · {(s.risk.reasons ?? []).join(", ")}<span className="caption block">{(s.risk.tips ?? [])[0]}</span></li>)}</ul></Block>; })()}
          {full && ["render", "proportions", "shading", "lighting", "lens", "motion_feel"].some((k) => b.style?.[k]) && <Block title="Style card"
            copy={["render", "proportions", "shading", "lighting", "lens", "motion_feel"].filter((k) => b.style?.[k]).map((k) => `${k.replace("_", " ")}: ${b.style[k]}`).join("\n")}>
            <dl className="grid grid-cols-1 gap-2 text-[13px] sm:grid-cols-2">{(["render", "proportions", "shading", "lighting", "lens", "motion_feel"] as const).filter((k) => b.style?.[k]).map((k) =>
              <div key={k}><dt className="caption capitalize">{k.replace("_", " ")}</dt><dd className="text-ink-2">{b.style[k]}</dd></div>)}</dl></Block>}
          {full && (b.style?.palette ?? []).length > 0 && <Block title="Colour palette" copy={(b.style.palette as P[]).map((c: P) => `${c.name} ${c.hex} ${Math.round((c.share ?? 0) * 100)}%`).join("\n")}>
            <p className="caption">Measured from the video&apos;s frames.</p>
            <ul className="flex flex-wrap gap-3">{(b.style.palette as P[]).map((c: P, i: number) => <li key={i} className="flex items-center gap-2 text-[13px]"><span className="size-6 rounded-md border border-line" style={{ background: c.hex }} aria-hidden /><span>{c.name}{c.role === "accent" ? <span className="caption"> · accent</span> : null}</span><span className="mono text-faint">{c.hex} · {Math.round((c.share ?? 0) * 100)}%</span></li>)}</ul></Block>}
          {full && (b.regeneration_checklist ?? []).length > 0 && <Block title="Regeneration checklist" copy={list(b.regeneration_checklist)}><ul className="list-disc pl-5 text-[13px] text-ink-2">{b.regeneration_checklist.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></Block>}
        </>}

        {tab === "shots" && <div className="flex flex-col gap-3" data-testid="shot-cards">
          <div className="flex items-center justify-between gap-3">
            <p className="caption">{full ? `Prompts shown for ${toolName}. Change the tool at the top.` : "Every scene, with its timing."}</p>
            <Copy label="all scenes" text={scenes.map((s: P) => `${s.id}. [${s.start}${s.duration ? `, ${s.duration} s` : ""}] ${s.shot ?? ""} · ${s.camera_measured || s.motion || ""} · ${s.on_screen ?? ""}`).join("\n")}>Copy shot list</Copy>
          </div>
          {scenes.map((s: P, i: number) => {
            const lv = s.risk?.level as string | undefined;
            const cam = s.camera_by_tool?.[tool] || s.camera_measured || s.motion;
            const plan = clipPlan(s.tool_clips?.[tool], typeof s.duration === "number" ? s.duration : undefined);
            const ff = pp.first_frame?.[i]; const tp = full ? toolPrompt(pp, tool, i) : "";
            const thumb = <Thumb src={links.thumbs} layout={b.thumbs} i={i} label={`Frame from scene ${s.id}`} />;
            return <article key={s.id} id={`scene-${s.id}`} className="card flex scroll-mt-24 flex-col gap-3 p-4 sm:flex-row" data-testid="shot-card">
              {thumb}
              <div className="flex min-w-0 flex-1 flex-col gap-2.5">
              <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="mono text-[13px] font-semibold text-ink">{s.id}</span>
                <span className="mono text-[12.5px] text-muted">{s.start}{typeof s.duration === "number" ? ` · ${s.duration} s` : ""}</span>
                {s.shot && <span className="text-[12.5px] text-muted">{s.shot}</span>}
                {lv && <span className={cx("ml-auto inline-flex items-center gap-1.5 text-[12.5px] font-medium", RISK[lv]?.text)}><span className={cx("size-2 rounded-full", RISK[lv]?.dot)} aria-hidden />
                  {lv === "low" ? "Low risk" : `${lv[0].toUpperCase()}${lv.slice(1)} risk${(s.risk.reasons ?? [])[0] ? ` · ${s.risk.reasons[0]}` : ""}`}</span>}
              </header>
              <p className="text-[14px] leading-relaxed text-ink">{s.on_screen}</p>
              {(cam || (s.cast ?? []).length > 0 || plan) && <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                {cam && <span className="rounded-md bg-surface-2 px-2 py-0.5 text-ink-2"><span className="text-faint">Camera</span> {cam}</span>}
                {(s.cast ?? []).map((n: string) => <span key={n} className="rounded-md bg-spruce/10 px-2 py-0.5 text-spruce-ink">{n}</span>)}
                {full && plan && <span className="rounded-md bg-surface-2 px-2 py-0.5 text-ink-2"><span className="text-faint">{toolName}</span> {plan}</span>}
              </div>}
              {full && (ff || tp) && <div className={cx("grid grid-cols-1 gap-2", ff && tp && "lg:grid-cols-2")}>
                {ff && <div className="flex flex-col gap-1.5 rounded-lg bg-surface-2 p-3"><div className="flex items-center justify-between gap-2"><span className="caption">1 · First frame (image)</span><Copy text={ff} label={`first frame ${s.id}`} /></div>
                  <p className="mono whitespace-pre-wrap text-[12px] text-ink-2">{ff}</p></div>}
                {tp && <div className="flex flex-col gap-1.5 rounded-lg bg-surface-2 p-3"><div className="flex items-center justify-between gap-2"><span className="caption">{ff ? "2 · " : ""}Motion for {toolName}</span><Copy text={tp} label={`${toolName} prompt ${s.id}`} /></div>
                  <p className="mono max-h-56 overflow-auto whitespace-pre-wrap text-[12px] text-ink-2">{tp}</p></div>}
              </div>}
              {lv && lv !== "low" && (s.risk.tips ?? []).length > 0 && <details className="text-[12.5px]"><summary className="cursor-pointer font-medium text-ink-2">How to avoid a retake</summary>
                <ul className="mt-1 list-disc pl-4 text-ink-2">{(s.risk.tips ?? []).map((t: string, j: number) => <li key={j}>{t}</li>)}</ul>{s.risk.tools && <p className="caption mt-1">{s.risk.tools}</p>}</details>}
              {s.narration_summary && <p className="caption">Narration: {s.narration_summary}</p>}
              </div>
            </article>;
          })}
        </div>}

        {tab === "characters" && (chars.length ? chars.map((c: P, i: number) => <Block key={i} title={`${c.name}${c.role ? ` · ${c.role}` : ""}`} copy={c.consistency_prompt ?? ""}>
          <p className="text-[13px] text-ink-2">Look: {c.look}<br />Wardrobe: {c.wardrobe}<br />Voice: {c.voice}</p>
          {c.consistency_prompt && <><p className="caption">Make this character first, then reuse the image in every shot it appears in.</p><pre className="mono whitespace-pre-wrap rounded-lg bg-surface-2 p-3 text-[12px] text-ink-2">{c.consistency_prompt}</pre></>}</Block>)
          : <p className="caption">This video has no recurring characters.</p>)}

        {tab === "story" && <>
          <Block title="Hook" copy={r.hook_pattern ?? ""}><p className="text-sm text-ink-2">{r.hook_pattern}</p></Block>
          {(b.script_skeleton ?? []).length > 0 && <Block title="Script skeleton" copy={(b.script_skeleton ?? []).map((s: P) => `${s.section}\n${s.purpose ?? ""}\n${list(s.beats)}`).join("\n\n")}>
            <ol className="flex flex-col gap-3">{b.script_skeleton.map((s: P, i: number) => <li key={i}><p className="text-[13.5px] font-medium text-ink">{s.section}</p><p className="caption">{s.purpose}</p>
              <ul className="mt-1 list-disc pl-5 text-[13px] text-ink-2">{(s.beats ?? []).map((x: string, j: number) => <li key={j}>{x}</li>)}</ul></li>)}</ol></Block>}
          <Block title="Open loops" copy={(r.open_loops ?? []).map((o: P) => `${o.at}: ${o.setup} → ${o.payoff}`).join("\n")}>
            <ul className="flex flex-col gap-2 text-[13px]">{(r.open_loops ?? []).map((o: P, i: number) => <li key={i}><span className="mono text-faint">{o.at}</span> {o.setup} <span className="text-faint">→</span> {o.payoff}</li>)}</ul></Block>
          <Block title="Pacing map" copy={(r.pacing?.map ?? []).map((m: P) => `${m.at} ${m.beat} (${m.energy})`).join("\n")}>
            <p className="caption">Average shot {r.pacing?.avg_shot_sec ?? "—"} s · {r.pacing?.cuts_per_minute ?? "—"} cuts per minute</p>
            <ul className="flex flex-col gap-1.5 text-[13px]">{(r.pacing?.map ?? []).map((m: P, i: number) => <li key={i} className="flex gap-3"><span className="mono w-12 shrink-0 text-faint">{m.at}</span><span className="flex-1">{m.beat}</span><span className="caption">{m.energy}</span></li>)}</ul></Block>
        </>}

        {tab === "voice" && <>
          <Block title="Voiceover" copy={`Voice: ${v.voice}\nTone: ${v.tone}\nPace: ${v.pace_wpm ?? ""} wpm\n${list(v.notes)}`}>
            <dl className="grid grid-cols-1 gap-2 text-[13px] sm:grid-cols-3"><div><dt className="caption">Voice</dt><dd>{v.voice}</dd></div><div><dt className="caption">Tone</dt><dd>{v.tone}</dd></div><div><dt className="caption">Pace</dt><dd>{v.pace_wpm ? `${v.pace_wpm} wpm` : "—"}</dd></div></dl>
            <ul className="list-disc pl-5 text-[13px] text-ink-2">{(v.notes ?? []).map((n: string, i: number) => <li key={i}>{n}</li>)}</ul></Block>
          {pp.elevenlabs && <Block title="ElevenLabs voiceover" copy={pp.elevenlabs}><pre className="mono whitespace-pre-wrap rounded-lg bg-surface-2 p-3 text-[12px] text-ink-2">{pp.elevenlabs}</pre></Block>}
          <Block title="Edit notes" copy={list(b.edit_notes)}><ul className="list-disc pl-5 text-[13px] text-ink-2">{(b.edit_notes ?? []).map((n: string, i: number) => <li key={i}>{n}</li>)}</ul></Block>
          {(pp.capcut_checklist ?? []).length > 0 && <Block title="CapCut checklist" copy={list(pp.capcut_checklist)}><ul className="list-disc pl-5 text-[13px] text-ink-2">{(pp.capcut_checklist as string[]).map((x, i) => <li key={i}>{x}</li>)}</ul></Block>}
        </>}

        {tab === "prompts" && <>
          <p className="caption">Every prompt in one place, for copying in bulk. The Shots tab shows the same prompts next to each scene.</p>
          {(["first_frame", "motion", "kling", "hailuo", "midjourney_char_refs"] as const).filter((k) => (pp[k] ?? []).length).map((k) => <Block key={k} title={{ first_frame: "First frame (image prompt, one per scene)", motion: "Motion (image-to-video, one per scene)", kling: "Kling", hailuo: "Hailuo", midjourney_char_refs: "Character references (Midjourney / Flux)" }[k]} copy={(pp[k] as string[]).join("\n\n")}>
            <ol className="flex flex-col gap-2">{(pp[k] as string[]).map((x, i) => <li key={i} className="flex items-start justify-between gap-3"><span className="mono w-10 shrink-0 pt-3 text-[12px] text-faint">{k === "midjourney_char_refs" ? i + 1 : scenes[i]?.id ?? i + 1}</span><pre className="mono flex-1 whitespace-pre-wrap rounded-lg bg-surface-2 p-3 text-[12px] text-ink-2">{x}</pre><Copy text={x} label={`${k} ${i + 1}`} /></li>)}</ol></Block>)}
          {(pp.veo3_json ?? []).length > 0 && <Block title="Veo 3 (JSON)" copy={JSON.stringify(pp.veo3_json, null, 2)}><pre className="mono max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-surface-2 p-3 text-[12px] text-ink-2">{JSON.stringify(pp.veo3_json, null, 2)}</pre></Block>}
        </>}

        {tab === "howto" && <Block title="How to use this blueprint" copy={HOW_TO.map((x, i) => `${i + 1}. ${x}`).join("\n")}>
          <ol className="list-decimal pl-5 text-[13px] text-ink-2" data-testid="how-to-use">{HOW_TO.map((x) => <li key={x} className="py-0.5">{x}</li>)}</ol></Block>}
      </div>
    </div>
  );
}
