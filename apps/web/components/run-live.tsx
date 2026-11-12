"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { CheckCircle, Circle, WarningCircle, Stamp, ChatCircleDots, ArrowSquareOut, StopCircle } from "@phosphor-icons/react";
import { cx, StatusPill, Provenance } from "@/components/ui";
import { Button, useAction } from "@/components/ui/client";
import { api } from "@/lib/client/api";
import { useRunStream } from "@/lib/client/run-stream";

/**
 * Live view of one run: status, step timeline, streamed model text (marked AI generated),
 * progress for fan-out runs, approval and error states. Refreshes the page data when the
 * run finishes so saved artifacts appear without a manual reload.
 */
export function RunLive({ ws, runId, title, compact, onDone, showLink = true }: { ws: string; runId: string; title?: string; compact?: boolean; onDone?: (status: string) => void; showLink?: boolean }) {
  const router = useRouter();
  const s = useRunStream(ws, runId, (st) => { router.refresh(); onDone?.(st); });
  const steps = s.events.filter((e) => e.type === "step");
  const logs = s.events.filter((e) => e.type === "log");
  const lastSeq = Object.keys(s.partial).map(Number).sort((a, b) => b - a)[0];
  const streaming = lastSeq != null ? s.partial[lastSeq] : null;
  const live = s.status && !["succeeded", "failed", "cancelled"].includes(s.status);
  const [stop, stopping] = useAction(() => api(`/api/v1/w/${ws}/runs/${runId}/cancel`, { method: "POST" }), { success: "Stop requested" });
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [streaming]);

  return (
    <div className="card flex flex-col overflow-hidden animate-enter" data-testid="run-live" data-status={s.status ?? "connecting"}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="title-card truncate">{title ?? "Agent run"}</span>
          {s.status ? <StatusPill status={s.status} /> : <span className="caption">Connecting…</span>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {live && s.status !== "waiting_approval" && <Button size="sm" variant="ghost" onClick={() => stop()} loading={stopping}><StopCircle size={15} />Stop</Button>}
          {showLink && <Link href={`/w/${ws}/runs/${runId}`} className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12.5px] text-muted hover:bg-paper-2 hover:text-ink">Details<ArrowSquareOut size={13} /></Link>}
        </div>
      </div>
      <div className={cx("flex flex-col gap-3 px-4 py-3", compact && "py-2.5")}>
        {s.progress && (
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-[12px] text-muted"><span>Child runs finished</span><span className="mono text-ink-2">{s.progress.done}/{s.progress.total}</span></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-paper-2"><div className="h-full origin-left rounded-full bg-spruce transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]" style={{ transform: `scaleX(${s.progress.total ? s.progress.done / s.progress.total : 0})` }} /></div>
          </div>
        )}
        {steps.length > 0 && (
          <ol className="flex flex-col gap-1.5">
            {steps.slice(compact ? -4 : 0).map((e) => (
              <li key={e.id} className="flex items-center gap-2 text-[13px] text-ink-2 animate-fade">
                <CheckCircle size={15} weight="fill" className="shrink-0 text-spruce" />
                <span className="truncate">{e.data.name.replace(/^tool:/, "Saved: ").replace(/^model:/, "")}</span>
                {e.data.credits > 0 && <span className="mono ml-auto text-[11.5px] text-muted">{e.data.credits} cr</span>}
              </li>
            ))}
            {live && s.status === "running" && <li className="flex items-center gap-2 text-[13px] text-muted"><Circle size={15} className="live-dot shrink-0 text-spruce" />Working…</li>}
          </ol>
        )}
        {streaming && live && (
          <div className="flex flex-col gap-1.5">
            <Provenance kind="ai_generated" className="self-start" />
            <div ref={box} className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg bg-surface-2 px-3 py-2 text-[13px] leading-5 text-ink-2 stream-caret">{streaming}</div>
          </div>
        )}
        {!compact && logs.length > 0 && <ul className="flex flex-col gap-1">{logs.slice(-3).map((l) => <li key={l.id} className="caption">{l.data.text}</li>)}</ul>}
        {s.status === "waiting_approval" && s.approval && (
          <div className="flex items-start gap-2 rounded-lg bg-ember-soft px-3 py-2 text-[13px] text-ember">
            <Stamp size={16} className="mt-0.5 shrink-0" /><span className="flex-1">{s.approval.summary}</span>
            <Link href={`/w/${ws}/approvals`} className="shrink-0 font-medium underline underline-offset-2">Review</Link>
          </div>
        )}
        {s.status === "waiting_input" && s.reply && (
          <div className="flex items-start gap-2 rounded-lg bg-amber-soft px-3 py-2 text-[13px] text-amber"><ChatCircleDots size={16} className="mt-0.5 shrink-0" />{s.reply}</div>
        )}
        {s.error && (
          <div className="flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-[13px] text-danger"><WarningCircle size={16} className="mt-0.5 shrink-0" />{s.error.message}</div>
        )}
        {s.status === "succeeded" && s.reply && !compact && <p className="text-[13px] text-ink-2">{s.reply}</p>}
        {!s.status && <div className="flex flex-col gap-2"><div className="skeleton h-3 w-2/3" /><div className="skeleton h-3 w-1/2" /></div>}
      </div>
    </div>
  );
}
