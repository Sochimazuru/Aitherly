"use client";
/** Live job progress: polls the job every 2.5 s while it runs; moves to the blueprint when it is ready. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckIcon } from "lucide-react";
import { api } from "@/lib/client/api";
import { cx } from "@/components/ui";

type Job = { id: string; mode: string; status: string; stage: string | null; progress: { label?: string; done?: number; total?: number }; error: string | null; blueprint_id: string | null };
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
        <p className="caption">Most videos take 3 to 10 minutes. You can leave this page; your blueprint will be in History.</p></div>}
      {done && <p className="text-[15px] font-medium text-ink" data-testid="job-done">{job.status === "cached" ? "Someone blazed this trail. Half credit, full blueprint." : job.mode === "blueprint" ? "Your blueprint is ready. Let's make it happen." : "Your breakdown is ready."}{" "}
        {job.blueprint_id && <Link className="text-spruce underline underline-offset-4" href={`/dashboard/blueprints/${job.blueprint_id}`}>Open it</Link>}</p>}
      {job.status === "failed" && <div className="flex flex-col gap-2" role="alert" data-testid="job-failed"><p className="text-[15px] font-medium text-ink">{job.error ?? "That one didn't make it. Upload the file directly and we'll take it from here."}</p>
        <p className="caption">Any credit this used has been refunded automatically.</p><Link href="/dashboard" className="text-[13px] text-spruce underline underline-offset-4">Try again</Link></div>}
    </section>
  );
}
