"use client";
import { useState } from "react";
import { ChalkboardTeacher } from "@phosphor-icons/react";
import { LENS_OPTIONS } from "@aitherly/module-founder/client";
import { cx } from "@/components/ui";
import { useToast } from "@/components/ui/client";
import { RunAction } from "@/components/run-action";
import { api } from "@/lib/client/api";

export function BoardConfig({ ws, projectId, lenses, canConfigure, canRun, liveRunId }: { ws: string; projectId: string; lenses: string[]; canConfigure: boolean; canRun: boolean; liveRunId: string | null }) {
  const [sel, setSel] = useState<string[]>(lenses);
  const toast = useToast();
  async function toggle(k: string) {
    const next = sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k];
    if (next.length < 2) { toast({ tone: "info", text: "Keep at least two lenses so views can disagree." }); return; }
    setSel(next);
    try { await api(`/api/v1/w/${ws}/settings`, { method: "PATCH", body: { boardLenses: next } }); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); setSel(sel); }
  }
  return (
    <div className="card flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-1"><h2 className="heading-section">Advisory board</h2><p className="max-w-[640px] text-[13px] text-muted">Choose the analytical lenses that review this venture. They never speak as, or claim the views of, real people.</p></div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5" role="group" aria-label="Board lenses">
        {LENS_OPTIONS.map((l) => {
          const on = sel.includes(l.key);
          return (
            <button key={l.key} type="button" disabled={!canConfigure} aria-pressed={on} onClick={() => toggle(l.key)}
              className={cx("flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors duration-200 disabled:cursor-default", on ? "border-spruce bg-spruce-soft/50" : "border-line bg-surface hover:border-line-strong")}>
              <span className="text-[13px] font-medium">{l.name}</span><span className="caption">{l.focus}</span>
            </button>
          );
        })}
      </div>
      {canRun && <RunAction ws={ws} endpoint={`/api/v1/w/${ws}/founder/${projectId}/board`} body={{ lenses: sel }} label="Convene the board" icon={<ChalkboardTeacher size={16} />} estimate={`Up to ${sel.length * 2 + 1} credits · ${sel.length} parallel reviews`} title="Advisory board" initialRunId={liveRunId} />}
    </div>
  );
}
