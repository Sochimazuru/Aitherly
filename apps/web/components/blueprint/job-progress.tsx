"use client";
/** Live job progress: polls the job every 2.5 s while it runs; moves to the blueprint when it is ready. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckIcon } from "lucide-react";
import { api } from "@/lib/client/api";
import { cx } from "@/components/ui";

type Preview = { shots?: number; duration_sec?: number; cuts_per_minute?: number | null; avg_shot_sec?: number | null; speech_lines?: number; scenes?: { at: string; what: string }[] };
type Queue = { position: number | null; minutesLeft: number | null; workers: number } | null;
type Job = { id: string; mode: string; status: string; stage: string | null; progress: { label?: string; done?: number; total?: number }; error: string | null; blueprint_id: string | null;
  preview?: Preview; queue?: Queue };
const mins = (n: number) => `about ${n} minute${n === 1 ? "" : "s"}`;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/** Where the job is in line and how long is left (estimate from the server). */
function queueLine(job: Job): string | null {
  const q = job.queue;
  if (!q || q.minutesLeft == null) return null;
  if (job.status === "queued") return q.position && q.position > 1 ? `You're #${q.position} in line · ${mins(q.minutesLeft)} to go` : `You're next · ${mins(q.minutesLeft)} to go`;
  return `${mins(q.minutesLeft)} left`;
}

/** Early results, shown while the rest of the blueprint is being written. */
function SoFar({ p }: { p: Preview }) {
  if (!p.shots) return null;
  const facts = [[String(p.shots), "shots"], p.cuts_per_minute != null ? [String(p.cuts_per_minute), "cuts a minute"] : null,
    p.avg_shot_sec != null ? [`${p.avg_shot_sec}s`, "average shot"] : null, p.duration_sec ? [mmss(p.duration_sec), "long"] : null].filter(Boolean) as string[][];
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line p-4" data-testid="job-preview">
      <p className="caption">So far</p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">{facts.map(([v, l]) => <div key={l}><dt className="sr-only">{l}</dt><dd className="text-[18px] font-semibold text-ink">{v}</dd><dd className="caption">{l}</dd></div>)}</dl>
      {(p.scenes ?? []).length > 0 && <ul className="flex flex-col gap-1.5 border-t border-line pt-3 text-[13px] text-ink-2">{p.scenes!.map((s, i) => <li key={i} className="flex gap-3"><span className="mono w-11 shrink-0 text-faint">{s.at}</span><span className="line-clamp-2">{s.what}</span></li>)}</ul>}
    </div>
  );
}
const STAGES = [["S0", "Prepare"], ["S1", "Cuts and sound"], ["S2", "Scenes"], ["S3", "Blueprint"], ["S4", "Prompts"], ["S5", "Package"], ["S6", "Ready"]] as const;

export function JobProgress({ ws, initial }: { ws: string; initial: Job }) {
  const router = useRouter();
  const [job, setJob] = useState(initial);
  const live = job.status === "queued" || job.status === "running";
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => api<Job>(`/api/v1/w/${ws}/blueprint/jobs/${job.id}`).then(setJob, () => {}), 2500);
    return () => clearInterval(t);
  }, [live, ws, job.id]);
  useEffect(() => { if ((job.status === "delivered" || job.status === "cached") && job.blueprint_id) { const t = setTimeout(() => router.push(`/dashboard/blueprints/${job.blueprint_id}`), 1800); return () => clearTimeout(t); } }, [job.status, job.blueprint_id, router]);
  useEffect(() => { if (job.status === "delivered" || job.status === "cached") document.title = job.mode === "blueprint" ? "✓ Your blueprint is ready" : "✓ Your breakdown is ready"; }, [job.status, job.mode]);
  const stages = job.mode === "breakdown" ? STAGES.filter(([k]) => ["S0", "S1", "S5", "S6"].includes(k)) : STAGES;
  const at = stages.findIndex(([k]) => k === job.stage);
  const done = job.status === "delivered" || job.status === "cached";
  return (
    <section className="card flex flex-col gap-6 p-6" data-testid="job-progress" aria-live="polite">
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {stages.map(([k, label], i) => {
          const state = done || i < at ? "done" : i === at && live ? "now" : "todo";
          return (
            <li key={k} className={cx("flex items-center gap-2 rounded-lg border px-3 py-2 text-[12.5px]", state === "done" ? "border-spruce/40 text-ink" : state === "now" ? "border-spruce text-ink" : "border-line text-faint")}>
              <span className={cx("flex size-5 shrink-0 items-center justify-center rounded-full text-[10px]", state === "done" ? "bg-spruce text-black" : state === "now" ? "bg-spruce/20 text-spruce" : "bg-paper-2")}>
                {state === "done" ? <CheckIcon className="size-3" aria-hidden /> : i + 1}</span>{label}<span className="sr-only">{state === "done" ? " (done)" : state === "now" ? " (in progress)" : ""}</span>
            </li>
          );
        })}
      </ol>
      {live && <div className="flex flex-col gap-2"><p className="text-[15px] font-medium text-ink" data-testid="job-label">{job.status === "queued" ? "Waiting for a worker…" : job.progress.label ?? "Taking it apart…"}</p>
        {job.progress.total ? <div className="h-1.5 overflow-hidden rounded-full bg-paper-2"><div className="h-full rounded-full bg-spruce transition-[width] duration-700" style={{ width: `${Math.round(((job.progress.done ?? 0) / job.progress.total) * 100)}%` }} /></div> : <div className="skeleton h-1.5 rounded-full" />}
        {queueLine(job) && <p className="text-[13px] text-spruce-ink" data-testid="job-queue">{queueLine(job)}</p>}
        <p className="caption">You can leave this page. We'll put it in History and ring the bell in Notifications when it's ready.</p></div>}
      {live && job.preview && <SoFar p={job.preview} />}
      {done && <p className="text-[15px] font-medium text-ink" data-testid="job-done">{job.status === "cached" ? "Someone blazed this trail. Half credit, full blueprint." : job.mode === "blueprint" ? "Your blueprint is ready. Let's make it happen." : "Your breakdown is ready."}{" "}
        {job.blueprint_id && <Link className="text-spruce underline underline-offset-4" href={`/dashboard/blueprints/${job.blueprint_id}`}>Open it</Link>}</p>}
      {job.status === "failed" && <div className="flex flex-col gap-2" role="alert" data-testid="job-failed"><p className="text-[15px] font-medium text-ink">{job.error ?? "That one didn't make it. Upload the file directly and we'll take it from here."}</p>
        <p className="caption">Any credit this used has been refunded automatically.</p><Link href="/dashboard" className="text-[13px] text-spruce underline underline-offset-4">Try again</Link></div>}
    </section>
  );
}
