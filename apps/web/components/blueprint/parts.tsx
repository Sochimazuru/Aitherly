"use client";
/** Pieces shared by the blueprint viewer and Guide me: tools, risk colours, copy button, clip plans, scene thumbnails. */
import { useState } from "react";
import { cx } from "@/components/ui";
import { CopyIcon, CheckIcon } from "lucide-react";

type P = any; // blueprint.json
export const TOOLS = [["kling", "Kling"], ["veo3", "Veo 3"], ["hailuo", "Hailuo"]] as const;
export type Tool = (typeof TOOLS)[number][0];
export const RISK: Record<string, { dot: string; text: string; bar: string; label: string }> = {
  low: { dot: "bg-spruce", text: "text-spruce-ink", bar: "bg-spruce/70", label: "should work first take" },
  medium: { dot: "bg-amber-500", text: "text-amber-600", bar: "bg-amber-500/80", label: "may need a retry" },
  high: { dot: "bg-red-500", text: "text-red-500", bar: "bg-red-500/80", label: "hard for today's models" },
};

export function Copy({ text, label, children }: { text: string; label: string; children?: React.ReactNode }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" aria-label={`Copy ${label}`} onClick={() => navigator.clipboard?.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); })}
      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-line px-2 text-[12px] text-muted transition-colors hover:text-ink">
      {ok ? <CheckIcon className="size-3.5 text-spruce" aria-hidden /> : <CopyIcon className="size-3.5" aria-hidden />}{ok ? "Copied" : children ?? "Copy"}
    </button>
  );
}
export const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`;
export const COUNT = ["", "One", "Two", "Three", "Four", "Five", "Six"];

/** "One 5 s clip, trim to 3.2 s" / "Two 10 s clips" from the worker's per-tool clip plan. */
export function clipPlan(clips: number[] | undefined, dur: number | undefined) {
  if (!clips?.length) return null;
  const n = clips.length, total = clips.reduce((a, c) => a + c, 0), same = clips.every((c) => c === clips[0]);
  const what = same ? `${COUNT[n] ?? n} ${clips[0]} s clip${n > 1 ? "s" : ""}` : clips.map((c) => `${c} s`).join(" + ");
  return typeof dur === "number" && total - dur > 0.3 ? `${what}, trim to ${dur} s` : what;
}
/** One scene's frame from the package's contact sheet (thumbs.jpg, `cols` frames per row), drawn as a background slice. */
export function Thumb({ src, layout, i, label }: { src?: string; layout?: { cols: number; rows: number; w: number; h: number; n: number }; i: number; label: string }) {
  if (!src || !layout || i >= layout.n) return null;
  const col = i % layout.cols, row = Math.floor(i / layout.cols);
  return <div role="img" aria-label={label} className="w-full shrink-0 overflow-hidden rounded-lg border border-line bg-surface-2 sm:w-44"
    style={{ aspectRatio: `${layout.w} / ${layout.h}`, backgroundImage: `url(${src})`, backgroundSize: `${layout.cols * 100}% ${layout.rows * 100}%`,
      backgroundPosition: `${layout.cols > 1 ? (col / (layout.cols - 1)) * 100 : 0}% ${layout.rows > 1 ? (row / (layout.rows - 1)) * 100 : 0}%` }} />;
}
/** The prompt to paste for one scene in the chosen tool. */
export function toolPrompt(pp: P, tool: Tool, i: number): string {
  if (tool === "veo3") { const j = pp.veo3_json?.[i]; return j ? (typeof j === "string" ? j : JSON.stringify(j, null, 2)) : ""; }
  return pp[tool]?.[i] || pp.motion?.[i] || "";
}

/** One block per scene, sized by its length and coloured by retake risk; selecting a block calls onPick(index). */
export function Timeline({ scenes, onPick }: { scenes: P[]; onPick?: (i: number) => void }) {
  const totalDur = scenes.reduce((a, s) => a + (typeof s.duration === "number" && s.duration > 0 ? s.duration : 0), 0);
  return (
    <div className="flex h-9 w-full gap-[2px] overflow-hidden rounded-lg" role="list" aria-label="Scenes on a timeline">
      {scenes.map((s, i) => {
        const w = totalDur > 0 && typeof s.duration === "number" && s.duration > 0 ? s.duration : totalDur > 0 ? 0.5 : 1;
        const lv = s.risk?.level as string | undefined;
        return <div key={`${s.id}-${i}`} role="listitem" className="min-w-[6px]" style={{ flexGrow: w, flexBasis: 0 }}>
          <button type="button" onClick={() => onPick?.(i)} disabled={!onPick}
            aria-label={`Scene ${s.id}${s.start ? ` at ${s.start}` : ""}${lv ? `, retake risk ${lv}` : ""}`} title={`${s.id} · ${s.start ?? ""}${typeof s.duration === "number" ? ` · ${s.duration} s` : ""}${lv ? ` · ${lv} risk` : ""}`}
            className={cx("flex h-full w-full items-center justify-center overflow-hidden text-[11px] font-medium text-ink/80 transition-opacity hover:opacity-80 disabled:cursor-default", lv ? RISK[lv]?.bar : "bg-spruce/25 hover:bg-spruce/40")}>
            <span className="mono truncate px-0.5" aria-hidden>{s.id}</span></button></div>;
      })}
    </div>
  );
}
