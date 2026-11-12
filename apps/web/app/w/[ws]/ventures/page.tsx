import type { Metadata } from "next";
import Link from "next/link";
import { Lightbulb } from "@/components/icons";
import { can } from "@aitherly/core";
import { Badge, EmptyState, PageHeader, cx, timeAgo } from "@/components/ui";
import { requireWorkspace } from "@/lib/server/auth";
import { ventureProgress, STAGES } from "@/lib/server/insights";
import { listProjects } from "@aitherly/core";
import { wsTx } from "@/lib/server/auth";
import { NewVenture } from "./new-venture";

export const metadata: Metadata = { title: "Ventures" };

export default async function Ventures({ params, searchParams }: { params: Promise<{ ws: string }>; searchParams: Promise<{ new?: string }> }) {
  const { ws } = await params;
  const sp = await searchParams;
  const { principal } = await requireWorkspace(ws);
  const projects = await wsTx(principal, "app_core", (tx) => listProjects(tx));
  const rows = [];
  for (const p of projects) rows.push({ p, prog: await ventureProgress(principal, p.id) });
  const canWrite = can(principal, "project.write");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Ventures" description="Each venture is one idea with its own brief, assumptions, numbers, research, designs and launch page."
        actions={canWrite ? <NewVenture ws={ws} openInitially={sp.new === "1"} /> : undefined} />
      {rows.length ? (
        <div className="card overflow-hidden">
          <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_110px_110px_100px] gap-4 border-b border-line bg-surface-2 px-4 py-2 text-[12px] font-medium text-muted md:grid">
            <span>Venture</span><span>Progress</span><span>Verdict</span><span>Assumptions</span><span className="text-right">Updated</span>
          </div>
          <ul className="divide-y divide-line stagger">
            {rows.map(({ p, prog }) => (
              <li key={p.id}>
                <Link href={`/app/projects/${p.id}`} className="grid grid-cols-1 gap-3 px-4 py-3.5 transition-colors hover:bg-surface-2 md:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_110px_110px_100px] md:items-center md:gap-4">
                  <span className="flex min-w-0 flex-col"><span className="title-card truncate">{p.name}</span><span className="truncate text-[13px] text-muted">{p.tagline || "No tagline yet"}</span></span>
                  <span className="flex flex-col gap-1.5">
                    <span className="flex gap-1">{STAGES.map((s, i) => <span key={s} className={cx("h-1 flex-1 rounded-full", i <= prog.stageIdx ? "bg-spruce" : "bg-paper-2")} />)}</span>
                    <span className="caption">{prog.stage} · {prog.steps.filter((s) => s.done).length} of {prog.steps.length} steps</span>
                  </span>
                  <span>{prog.verdict ? <Badge tone={prog.verdict === "Profitable" ? "spruce" : prog.verdict === "Not yet" ? "amber" : "neutral"}>{prog.verdict}</Badge> : <span className="caption">No plan yet</span>}</span>
                  <span className="mono text-[13px] text-ink-2">{prog.verified}<span className="text-faint"> verified / {prog.assumptions}</span></span>
                  <span className="caption md:text-right">{timeAgo(p.updated_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <EmptyState icon={<Lightbulb size={18} />} title="Start with one idea" description="Write the problem and who has it. Aitherly helps you test it before you spend money on it." action={canWrite ? <NewVenture ws={ws} openInitially={false} /> : undefined} />
      )}
    </div>
  );
}
