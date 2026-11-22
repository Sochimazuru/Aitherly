"use client";
/** Blueprint viewer: tabs rendered straight from blueprint.json, a copy button on every section, package downloads. */
import { useState } from "react";
import { CopyIcon, CheckIcon, DownloadIcon } from "lucide-react";
import { cx } from "@/components/ui";
import { HOW_TO } from "@/lib/blueprint-howto";

type P = any; // blueprint.json (validated on the worker against the schema in worker/pipeline/schema.py)
const TABS = [["overview", "Overview"], ["retention", "Retention Anatomy"], ["scenes", "Scenes & Shot List"], ["characters", "Character Bible"],
  ["prompts", "Platform Prompts"], ["voiceover", "Voiceover Spec"], ["edit", "Edit Notes"], ["howto", "How to use"]] as const;
const FILES: [string, string][] = [["pdf", "PDF"], ["md", "Markdown"], ["json", "JSON"], ["prompts", "Prompts (.zip)"], ["report", "Shot report (.html)"], ["video_md", "VIDEO.md"]];

function Copy({ text, label }: { text: string; label: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" aria-label={`Copy ${label}`} onClick={() => navigator.clipboard?.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); })}
      className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2 text-[12px] text-muted transition-colors hover:text-ink">
      {ok ? <CheckIcon className="size-3.5 text-spruce" aria-hidden /> : <CopyIcon className="size-3.5" aria-hidden />}{ok ? "Copied" : "Copy"}
    </button>
  );
}
function Block({ title, copy, children }: { title: string; copy: string; children: React.ReactNode }) {
  return <section className="card flex flex-col gap-3 p-4"><div className="flex items-center justify-between gap-3"><h3 className="title-card">{title}</h3><Copy text={copy} label={title} /></div>{children}</section>;
}
const list = (xs: unknown[]) => (xs ?? []).map((x) => `- ${typeof x === "string" ? x : JSON.stringify(x)}`).join("\n");

export function BlueprintViewer({ payload: b, kind, links }: { payload: P; kind: "breakdown" | "blueprint"; links: Record<string, string> }) {
  const tabs = kind === "breakdown" ? TABS.filter(([k]) => k === "overview" || k === "scenes") : TABS;
  const [tab, setTab] = useState<string>("overview");
  const r = b.retention ?? {}; const pp = b.platform_prompts ?? {}; const v = b.voiceover_spec ?? {};
  return (
    <div className="flex flex-col gap-5" data-testid="blueprint-viewer">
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
              <div><dt className="caption">Length</dt><dd>{b.meta?.duration_sec ? `${Math.round(b.meta.duration_sec / 6) / 10} min` : "—"}</dd></div>
              <div><dt className="caption">Scenes</dt><dd>{(b.scenes ?? []).length}</dd></div>
              <div><dt className="caption">Cuts per minute</dt><dd>{r.pacing?.cuts_per_minute ?? "—"}</dd></div>
            </dl></Block>
          {kind === "blueprint" && (b.scenes ?? []).some((s: P) => s.risk) && (() => { const sc = (b.scenes ?? []) as P[]; const hi = sc.filter((s) => s.risk?.level === "high"); const md = sc.filter((s) => s.risk?.level === "medium");
            return <Block title="Retake risk" copy={[...hi, ...md].map((s) => `${s.id} [${s.risk.level}] ${(s.risk.reasons ?? []).join(", ")}: ${(s.risk.tips ?? []).join(" ")}`).join("\n")}>
              <p className="text-[13px] text-ink-2">{sc.length - hi.length - md.length} of {sc.length} scenes should work on the first take. {md.length} may need a retry and {hi.length} are hard for today&apos;s video models.</p>
              {[...hi, ...md].length > 0 && <ul className="flex flex-col gap-1.5 text-[13px]">{[...hi, ...md].map((s) => <li key={s.id}><span className="mono text-faint">{s.id}</span> <span className={s.risk.level === "high" ? "text-red-500" : "text-amber-600"}>{s.risk.level}</span> · {(s.risk.reasons ?? []).join(", ")}<span className="caption block">{(s.risk.tips ?? [])[0]}</span></li>)}</ul>}</Block>; })()}
          {kind === "blueprint" && ["render", "proportions", "shading", "lighting", "lens", "motion_feel"].some((k) => b.style?.[k]) && <Block title="Style card"
            copy={["render", "proportions", "shading", "lighting", "lens", "motion_feel"].filter((k) => b.style?.[k]).map((k) => `${k.replace("_", " ")}: ${b.style[k]}`).join("\n")}>
            <dl className="grid grid-cols-1 gap-2 text-[13px] sm:grid-cols-2">{(["render", "proportions", "shading", "lighting", "lens", "motion_feel"] as const).filter((k) => b.style?.[k]).map((k) =>
              <div key={k}><dt className="caption capitalize">{k.replace("_", " ")}</dt><dd className="text-ink-2">{b.style[k]}</dd></div>)}</dl></Block>}
          {kind === "blueprint" && (b.style?.palette ?? []).length > 0 && <Block title="Colour palette" copy={(b.style.palette as P[]).map((c: P) => `${c.name} ${c.hex} ${Math.round((c.share ?? 0) * 100)}%`).join("\n")}>
            <p className="caption">Measured from the video&apos;s frames.</p>
            <ul className="flex flex-wrap gap-3">{(b.style.palette as P[]).map((c: P, i: number) => <li key={i} className="flex items-center gap-2 text-[13px]"><span className="size-6 rounded-md border border-line" style={{ background: c.hex }} aria-hidden /><span>{c.name}{c.role === "accent" ? <span className="caption"> · accent</span> : null}</span><span className="mono text-faint">{c.hex} · {Math.round((c.share ?? 0) * 100)}%</span></li>)}</ul></Block>}
          {kind === "blueprint" && (b.script_skeleton ?? []).length > 0 && <Block title="Script skeleton" copy={(b.script_skeleton ?? []).map((s: P) => `${s.section}\n${s.purpose ?? ""}\n${list(s.beats)}`).join("\n\n")}>
            <ol className="flex flex-col gap-3">{b.script_skeleton.map((s: P, i: number) => <li key={i}><p className="text-[13.5px] font-medium text-ink">{s.section}</p><p className="caption">{s.purpose}</p>
              <ul className="mt-1 list-disc pl-5 text-[13px] text-ink-2">{(s.beats ?? []).map((x: string, j: number) => <li key={j}>{x}</li>)}</ul></li>)}</ol></Block>}
          {kind === "blueprint" && (b.regeneration_checklist ?? []).length > 0 && <Block title="Regeneration checklist" copy={list(b.regeneration_checklist)}><ul className="list-disc pl-5 text-[13px] text-ink-2">{b.regeneration_checklist.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></Block>}
        </>}
        {tab === "retention" && <>
          <Block title="Hook" copy={r.hook_pattern ?? ""}><p className="text-sm text-ink-2">{r.hook_pattern}</p></Block>
          <Block title="Open loops" copy={(r.open_loops ?? []).map((o: P) => `${o.at}: ${o.setup} → ${o.payoff}`).join("\n")}>
            <ul className="flex flex-col gap-2 text-[13px]">{(r.open_loops ?? []).map((o: P, i: number) => <li key={i}><span className="mono text-faint">{o.at}</span> {o.setup} <span className="text-faint">→</span> {o.payoff}</li>)}</ul></Block>
          <Block title="Pacing map" copy={(r.pacing?.map ?? []).map((m: P) => `${m.at} ${m.beat} (${m.energy})`).join("\n")}>
            <p className="caption">Average shot {r.pacing?.avg_shot_sec ?? "—"} s · {r.pacing?.cuts_per_minute ?? "—"} cuts per minute</p>
            <ul className="flex flex-col gap-1.5 text-[13px]">{(r.pacing?.map ?? []).map((m: P, i: number) => <li key={i} className="flex gap-3"><span className="mono w-12 shrink-0 text-faint">{m.at}</span><span className="flex-1">{m.beat}</span><span className="caption">{m.energy}</span></li>)}</ul></Block>
        </>}
        {tab === "scenes" && <Block title="Scenes and shot list" copy={(b.scenes ?? []).map((s: P) => `${s.id}. [${s.start}${s.duration ? `, ${s.duration} s` : ""}] ${s.shot} · ${s.camera_measured || s.motion} · ${s.on_screen}${s.risk && s.risk.level !== "low" ? ` · Retake risk ${s.risk.level}: ${(s.risk.reasons ?? []).join(", ")}` : ""}${(s.cast ?? []).length ? ` · Cast: ${s.cast.join(", ")}` : ""}${s.narration_summary ? ` · ${s.narration_summary}` : ""}`).join("\n")}>
          <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-[13px]"><thead><tr className="border-b border-line text-left text-[12px] text-muted"><th className="py-2 pr-2 font-medium">#</th><th className="pr-2 font-medium">Start</th><th className="pr-2 font-medium">{kind === "breakdown" ? "Length" : "Shot"}</th><th className="pr-2 font-medium">{kind === "breakdown" ? "Made with" : "Motion"}</th>{kind === "blueprint" && <><th className="pr-2 font-medium">On screen</th><th className="font-medium">Narration</th></>}</tr></thead>
            <tbody className="divide-y divide-line">{(b.scenes ?? []).map((s: P) => <tr key={s.id} className="align-top"><td className="py-2 pr-2 mono text-faint">{s.id}</td><td className="pr-2 mono">{s.start}{kind === "blueprint" && s.duration ? <span className="block text-faint">{s.duration} s</span> : null}</td>
              {kind === "breakdown" ? <><td className="pr-2">{s.duration} s</td><td>{s.on_screen}</td></> : <><td className="pr-2">{s.shot}</td><td className="pr-2">{s.motion}</td><td className="pr-2">{s.on_screen}{(s.cast ?? []).length > 0 && <span className="mt-1 flex flex-wrap gap-1">{s.cast.map((n: string) => <span key={n} className="rounded-md bg-spruce/10 px-1.5 py-0.5 text-[11.5px] text-spruce-ink">{n}</span>)}</span>}
                {s.camera_measured && <span className="caption mt-1 block">Camera (measured): {s.camera_measured}</span>}
                {s.tool_clips && <span className="caption block">Generate as: Kling {(s.tool_clips.kling ?? []).join(" + ")} s · Veo {(s.tool_clips.veo3 ?? []).join(" + ")} s · Hailuo {(s.tool_clips.hailuo ?? []).join(" + ")} s</span>}
                {s.risk && s.risk.level !== "low" && <details className="mt-1"><summary className={`cursor-pointer text-[12px] font-medium ${s.risk.level === "high" ? "text-red-500" : "text-amber-600"}`}>Retake risk: {s.risk.level} · {(s.risk.reasons ?? []).join(", ")}</summary>
                  <ul className="mt-1 list-disc pl-4 text-[12px] text-ink-2">{(s.risk.tips ?? []).map((t: string, i: number) => <li key={i}>{t}</li>)}</ul><p className="caption">{s.risk.tools}</p></details>}</td><td>{s.narration_summary}</td></>}</tr>)}</tbody></table></div></Block>}
        {tab === "characters" && ((b.characters ?? []).length ? b.characters.map((c: P, i: number) => <Block key={i} title={`${c.name}${c.role ? ` · ${c.role}` : ""}`} copy={c.consistency_prompt ?? ""}>
          <p className="text-[13px] text-ink-2">Look: {c.look}<br />Wardrobe: {c.wardrobe}<br />Voice: {c.voice}</p><pre className="mono whitespace-pre-wrap rounded-lg bg-surface-2 p-3 text-[12px] text-ink-2">{c.consistency_prompt}</pre></Block>)
          : <p className="caption">This video has no recurring characters.</p>)}
        {tab === "prompts" && <>
          {(["first_frame", "motion", "kling", "hailuo", "midjourney_char_refs", "capcut_checklist"] as const).filter((k) => (pp[k] ?? []).length).map((k) => <Block key={k} title={{ first_frame: "First frame (image prompt, one per scene)", motion: "Motion (image-to-video, one per scene)", kling: "Kling", hailuo: "Hailuo", midjourney_char_refs: "Character references (Midjourney / Flux)", capcut_checklist: "CapCut checklist" }[k]} copy={(pp[k] as string[]).join("\n\n")}>
            <ol className="flex flex-col gap-2">{(pp[k] as string[]).map((x, i) => <li key={i} className="flex items-start justify-between gap-3"><pre className="mono flex-1 whitespace-pre-wrap rounded-lg bg-surface-2 p-3 text-[12px] text-ink-2">{x}</pre><Copy text={x} label={`${k} ${i + 1}`} /></li>)}</ol></Block>)}
          {(pp.veo3_json ?? []).length > 0 && <Block title="Veo 3 (JSON)" copy={JSON.stringify(pp.veo3_json, null, 2)}><pre className="mono max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-surface-2 p-3 text-[12px] text-ink-2">{JSON.stringify(pp.veo3_json, null, 2)}</pre></Block>}
          {pp.elevenlabs && <Block title="ElevenLabs voiceover" copy={pp.elevenlabs}><pre className="mono whitespace-pre-wrap rounded-lg bg-surface-2 p-3 text-[12px] text-ink-2">{pp.elevenlabs}</pre></Block>}
        </>}
        {tab === "voiceover" && <Block title="Voiceover spec" copy={`Voice: ${v.voice}\nTone: ${v.tone}\nPace: ${v.pace_wpm ?? ""} wpm\n${list(v.notes)}`}>
          <dl className="grid grid-cols-1 gap-2 text-[13px] sm:grid-cols-3"><div><dt className="caption">Voice</dt><dd>{v.voice}</dd></div><div><dt className="caption">Tone</dt><dd>{v.tone}</dd></div><div><dt className="caption">Pace</dt><dd>{v.pace_wpm ? `${v.pace_wpm} wpm` : "—"}</dd></div></dl>
          <ul className="list-disc pl-5 text-[13px] text-ink-2">{(v.notes ?? []).map((n: string, i: number) => <li key={i}>{n}</li>)}</ul></Block>}
        {tab === "edit" && <Block title="Edit notes" copy={list(b.edit_notes)}><ul className="list-disc pl-5 text-[13px] text-ink-2">{(b.edit_notes ?? []).map((n: string, i: number) => <li key={i}>{n}</li>)}</ul></Block>}
        {tab === "howto" && <Block title="How to use this blueprint" copy={HOW_TO.map((x, i) => `${i + 1}. ${x}`).join("\n")}>
          <ol className="list-decimal pl-5 text-[13px] text-ink-2" data-testid="how-to-use">{HOW_TO.map((x) => <li key={x} className="py-0.5">{x}</li>)}</ol></Block>}
      </div>
    </div>
  );
}
