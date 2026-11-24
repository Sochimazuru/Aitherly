"use client";
/**
 * Guide me: one production step at a time (characters, first frames, animate, voice, edit), one item at a time.
 * Progress lives in this browser only. Copy is plain words; no arrow glyphs anywhere.
 */
import { useEffect, useMemo, useState } from "react";
import { buildGuide, planLine, planSentence, sanitizeProgress, LOCKED_STEPS, type GuideStep, type GuideProgress } from "@aitherly/module-blueprint/guide";
import { cx } from "@/components/ui";
import { Copy, RISK, TOOLS, type Tool, clipPlan, toolPrompt, Thumb, Timeline, mmss } from "./parts";

type P = any; // blueprint.json
type Progress = GuideProgress;
const START: Progress = { step: 0, item: 0, done: [], review: false };
const RISE = "motion-safe:animate-[guide-rise_.45s_cubic-bezier(.16,1,.3,1)_both]";
const PROMPT = "mono max-h-[9.5em] overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere] rounded-lg border border-line bg-surface-2 p-3 text-[12px] text-ink-2";
const TOOL_LINE: Record<string, string> = { characters: "Midjourney? add --ar 2:3 at the end.", frames: "Midjourney? add --ar 16:9 at the end." };
const ITEM_WORD: Record<string, string> = { characters: "character", frames: "frame", animate: "shot", voice: "part", edit: "part" };

function load(key: string, steps: GuideStep[]): Progress {
  try { return sanitizeProgress(JSON.parse(localStorage.getItem(key) || "null"), steps); } catch { /* storage unavailable or corrupt */ }
  return START;
}

export function GuideMode({ payload: b, tool, links, storageKey }: { payload: P; tool: Tool; links: Record<string, string>; storageKey: string }) {
  const steps = useMemo<GuideStep[]>(() => buildGuide(b), [b]);
  const key = `bp-guide:${storageKey}`;
  const [pg, setPg] = useState<Progress>(START);
  useEffect(() => { setPg(load(key, steps)); }, [key, steps]);
  const save = (next: Progress) => { setPg(next); try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage unavailable */ } };

  const scenes = (b.scenes ?? []) as P[]; const pp = b.platform_prompts ?? {};
  const total = steps.reduce((a, s) => a + s.items.length, 0);
  const step = steps[Math.min(pg.step, steps.length - 1)];
  const idx = Math.min(pg.item, Math.max(0, (step?.items.length ?? 1) - 1));
  const item = step?.items[idx];
  const toolName = TOOLS.find(([k]) => k === tool)?.[1] ?? "Kling";
  // "All steps done" shows once every item is ticked, until they open a step again to look back (review).
  const finished = total > 0 && steps.every((st) => st.items.every((it) => pg.done.includes(it.key))) && !pg.review;

  const markDone = () => {
    if (!step || !item) return;
    const done = pg.done.includes(item.key) ? pg.done : [...pg.done, item.key];
    if (idx + 1 < step.items.length) save({ ...pg, item: idx + 1, done });
    else if (pg.step + 1 < steps.length) save({ ...pg, step: pg.step + 1, item: 0, done });
    else {
      // Last item: finish, or jump to the first item still not ticked.
      const firstOpen = steps.flatMap((st, si) => st.items.map((it, ii) => ({ si, ii, k: it.key }))).find((x) => !done.includes(x.k));
      save(firstOpen ? { ...pg, step: firstOpen.si, item: firstOpen.ii, done } : { ...pg, done, review: false });
    }
  };
  const back = () => {
    if (idx > 0) save({ ...pg, item: idx - 1 });
    else if (pg.step > 0) save({ ...pg, step: pg.step - 1, item: Math.max(0, steps[pg.step - 1].items.length - 1) });
  };

  const s = item?.sceneIndex !== undefined ? scenes[item.sceneIndex] : undefined;
  const lv = s?.risk?.level as string | undefined;
  const prompt = step?.id === "animate" && item?.sceneIndex !== undefined ? toolPrompt(pp, tool, item.sceneIndex) || s?.motion || "" : item?.prompt ?? "";
  const plan = step?.id === "animate" && s ? clipPlan(s.tool_clips?.[tool], typeof s.duration === "number" ? s.duration : undefined) : null;
  const isLast = step && pg.step === steps.length - 1 && idx === step.items.length - 1;

  return (
    <div className="flex flex-col gap-4" data-testid="guide-mode">
      <section className={cx("card flex flex-col gap-2 p-4 sm:p-5", RISE)} aria-label="Your plan in 30 seconds">
        <h2 className="font-heading text-lg font-semibold text-ink">Your plan in 30 seconds</h2>
        {b.meta?.summary && <p className="text-[14px] leading-relaxed text-ink-2 [overflow-wrap:anywhere]">{planSentence(b.meta.summary)}</p>}
        <Timeline scenes={scenes} onPick={(i) => { const f = steps.findIndex((st) => st.id === "frames"); if (f >= 0) save({ ...pg, step: f, item: i, review: true }); }} />
        <p className="text-[13px] text-muted [overflow-wrap:anywhere]" data-testid="plan-line">{planLine(b)}{b.meta?.duration_sec ? ` · about ${mmss(b.meta.duration_sec)} of video` : ""}</p>
        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={pg.done.length} aria-label="Progress">
          <div className="h-full origin-left rounded-full bg-spruce transition-[width] duration-500 motion-safe:animate-[guide-fill_1s_cubic-bezier(.16,1,.3,1)_both]" style={{ width: `${total ? Math.max(3, (pg.done.length / total) * 100) : 0}%` }} />
        </div>
        <ol className="flex flex-wrap gap-1.5" aria-label="Steps">
          {steps.map((st, i) => {
            const all = st.items.every((it) => pg.done.includes(it.key));
            return <li key={st.id}><button type="button" onClick={() => save({ ...pg, step: i, item: 0, review: true })} aria-current={i === pg.step ? "step" : undefined}
              className={cx("rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors",
                i === pg.step ? "border-spruce bg-spruce text-[#0b0d0c]" : all ? "border-spruce/40 text-spruce-ink" : "border-line text-muted hover:text-ink")}>
              {all ? "✓ " : `${i + 1} `}{({ characters: "Characters", frames: "First frames", animate: "Animate", voice: "Voice", edit: "Edit" } as const)[st.id]}</button></li>;
          })}
        </ol>
      </section>

      {finished ? <section className={cx("card flex flex-col gap-2 p-5", RISE)} data-testid="guide-finished">
        <h3 className="title-card">All steps done</h3>
        <p className="text-[13.5px] text-ink-2">You&apos;ve worked through the whole plan. Export your edit. To remake a shot, pick its step above.</p>
        <div><button type="button" onClick={() => save(START)} className="rounded-lg border border-line px-3 py-1.5 text-[13px] text-ink-2 hover:text-ink">Start the steps again</button></div>
      </section>
      : step && item && <section key={`${pg.step}-${idx}`} className={cx("card flex flex-col gap-3 border-spruce/40 p-4 sm:p-5 shadow-[0_18px_50px_-24px_rgb(111_181_154/0.35)]", RISE)} data-testid="guide-step">
        <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="font-heading text-[16px] font-semibold text-ink">Step {pg.step + 1} · {step.title}</h3>
          <span className="mono text-[12px] text-muted" data-testid="guide-counter">{step.items.length > 1 ? `${ITEM_WORD[step.id]} ${idx + 1} of ${step.items.length}` : ""}</span>
        </header>

        {step.id === "characters" && <p className="text-[13.5px] font-medium text-ink">{item.title}</p>}
        {s && <div className="flex flex-col gap-3 sm:flex-row">
          <Thumb src={links.thumbs} layout={b.thumbs} i={item.sceneIndex ?? 0} label={`Frame from shot ${s.id}`} />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <p className="text-[13px] text-muted [overflow-wrap:anywhere]">Shot {s.id} · {s.start}{typeof s.duration === "number" ? ` · ${s.duration} s` : ""}
              {lv && lv !== "low" && <span className={cx("ml-2", RISK[lv]?.text)}>● {lv === "high" ? "hard" : "may need a retry"}{(s.risk.reasons ?? [])[0] ? `: ${String(s.risk.reasons[0]).toLowerCase()}` : ""}</span>}</p>
            {step.id === "frames" && (item.attach ?? []).length > 0 && <div className="flex flex-wrap gap-1.5">{item.attach!.map((n) => <span key={n} className="rounded-md bg-spruce/10 px-2 py-0.5 text-[12px] text-spruce-ink">Attach: {n}</span>)}</div>}
            {step.id === "animate" && <p className="text-[12.5px] text-ink-2">In {toolName}: start from this shot&apos;s still image{plan ? ` · ${plan}` : ""}</p>}
          </div>
        </div>}

        {(step.tool === "image") && <p className="text-[13px] text-muted">Copy this into any AI image tool you use: ChatGPT, Gemini, Meta AI, Midjourney or another.</p>}
        {step.id === "voice" && <p className="text-[13px] text-muted">Paste this into your voice tool, such as ElevenLabs.</p>}
        {step.id === "edit" && <p className="text-[13px] text-muted">Put your clips in order in your editor, such as CapCut, and follow these notes.</p>}

        {prompt ? <pre className={PROMPT} data-testid="guide-prompt">{prompt}</pre> : null}
        <div className="flex flex-wrap items-center gap-2">
          {prompt && <Copy text={prompt} label={`${step.title} ${idx + 1}`}>Copy prompt</Copy>}
          {TOOL_LINE[step.id] && <span className="text-[12px] text-faint">{TOOL_LINE[step.id]}</span>}
        </div>

        {(item.checks ?? []).length > 0 && <div><p className="text-[13px] font-medium text-ink">Check the image before you move on</p>
          <ul className="mt-1 list-disc pl-5 text-[13px] text-ink-2 [overflow-wrap:anywhere]">{item.checks!.map((c, i) => <li key={i}>{c}</li>)}</ul></div>}
        {(item.list ?? []).length > 0 && <div><p className="text-[13px] font-medium text-ink">CapCut checklist</p>
          <ul className="mt-1 list-disc pl-5 text-[13px] text-ink-2 [overflow-wrap:anywhere]">{item.list!.map((c, i) => <li key={i}>{c}</li>)}</ul></div>}
        {step.id === "animate" && lv && lv !== "low" && (s?.risk?.tips ?? []).length > 0 && <div><p className="text-[13px] font-medium text-ink">How to avoid a retake</p>
          <ul className="mt-1 list-disc pl-5 text-[13px] text-ink-2 [overflow-wrap:anywhere]">{(s.risk.tips as string[]).map((t, i) => <li key={i}>{t}</li>)}</ul></div>}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button type="button" onClick={back} disabled={pg.step === 0 && idx === 0} className="rounded-lg border border-line px-3 py-1.5 text-[13px] text-ink-2 transition-colors hover:text-ink disabled:opacity-40">Back</button>
          <button type="button" onClick={markDone} data-testid="guide-done"
            className="rounded-lg bg-spruce px-3.5 py-1.5 text-[13px] font-semibold text-[#0b0d0c] transition-transform active:scale-[0.98] motion-safe:animate-[guide-pulse_2.2s_ease-in-out_infinite]">
            {step.id === "frames" || step.id === "animate" ? (idx + 1 < step.items.length ? (step.id === "frames" ? "✓ Done · next frame" : "✓ Done · next shot") : "✓ Done") : isLast ? "✓ Finished" : "✓ I made it"}
          </button>
        </div>
      </section>}
    </div>
  );
}

/** A free breakdown in Guide me: what you got, then what a full blueprint adds, locked, with a way to make it. */
export function BreakdownGuide({ payload: b, upgrade }: { payload: P; upgrade?: React.ReactNode }) {
  const scenes = (b.scenes ?? []) as P[];
  const sample = String(scenes[0]?.on_screen ?? "").slice(0, 90);
  const cpm = b.retention?.pacing?.cuts_per_minute;
  return (
    <div className="flex flex-col gap-4" data-testid="breakdown-guide">
      <section className={cx("card flex flex-col gap-2 p-4 sm:p-5", RISE)}>
        <h2 className="font-heading text-lg font-semibold text-ink">Your video at a glance</h2>
        <p className="text-[13px] text-muted">{[b.meta?.duration_sec ? mmss(b.meta.duration_sec) : null, `${scenes.length} shots`, cpm ? `${cpm} cuts a minute` : null].filter(Boolean).join(" · ")}</p>
        <Timeline scenes={scenes} />
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-spruce-ink"><span>✓ Every shot, timed to the cut</span><span>✓ A frame from each shot</span></p>
      </section>
      <section className={cx("card flex flex-col gap-1 p-4 sm:p-5", RISE)} aria-label="What a full blueprint adds">
        <h3 className="font-heading text-[16px] font-semibold text-ink">A full blueprint turns this into a plan you can make</h3>
        <ul className="flex flex-col">
          {LOCKED_STEPS.map((st, i) => <li key={st.id} className="flex gap-3 border-t border-line py-3 first:border-t-0">
            <span aria-hidden className="w-5 shrink-0 text-muted">🔒</span>
            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]"><p className="text-[13.5px]"><b className="font-semibold text-ink">{i + 1} {st.title}</b> <span className="text-muted">· {st.what}</span></p>
              {sample && <p aria-hidden className="mono mt-1 select-none truncate text-[12px] text-ink-2 blur-[3px]">{sample}</p>}</div>
          </li>)}
        </ul>
        {upgrade && <div className="pt-2">{upgrade}</div>}
      </section>
    </div>
  );
}
