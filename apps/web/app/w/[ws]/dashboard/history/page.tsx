import type { Metadata } from "next";
import Link from "next/link";
import { blueprint } from "@aitherly/module-blueprint";
import { Badge, EmptyState, PageHeader, StatusPill, timeAgo } from "@/components/ui";
import { DeleteVideo } from "@/components/blueprint/delete-video";
import { RenameVideo } from "@/components/blueprint/rename-video";
import { intro } from "@/lib/sections";
import { requireWorkspace, wsTx } from "@/lib/server/auth";

export const metadata: Metadata = { title: "History" };
export const dynamic = "force-dynamic";

export default async function History({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const jobs = await wsTx(principal, "app_blueprint", (tx) => blueprint.listJobs(tx, 200));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader {...intro("bpHistory")} />
      {jobs.length ? (
        <div className="card overflow-x-auto"><table className="w-full min-w-[640px] text-[13px]" data-testid="history-table">
          <thead><tr className="border-b border-line text-left text-[12px] text-muted"><th className="px-4 py-2 font-medium">Video</th><th className="px-2 font-medium">Type</th><th className="px-2 font-medium">Status</th><th className="px-2 font-medium">When</th><th className="px-4 text-right font-medium">Actions</th></tr></thead>
          <tbody className="divide-y divide-line">{jobs.map((j) => (
            <tr key={j.id}><td className="px-4 py-2.5"><Link className="font-medium text-ink hover:underline" href={j.blueprint_id ? `/dashboard/blueprints/${j.blueprint_id}` : `/dashboard/jobs/${j.id}`}>{j.title || "Untitled video"}</Link>
              <div className="caption">{j.source_kind === "link" ? "Link (source deleted after analysis)" : "Upload"}{j.duration_sec ? ` · ${Math.round(j.duration_sec / 6) / 10} min` : ""}</div></td>
              <td className="px-2">{j.mode === "blueprint" ? "Blueprint" : "Breakdown"}</td>
              <td className="px-2">{j.status === "cached" ? <Badge tone="spruce">Library hit</Badge> : <StatusPill status={j.status === "delivered" ? "succeeded" : j.status} />}</td>
              <td className="px-2 text-muted">{timeAgo(j.created_at)}</td>
              <td className="px-4 text-right"><span className="inline-flex gap-1"><RenameVideo ws={ws} videoId={j.video_id} title={j.title} />{!["queued", "running"].includes(j.status) && <DeleteVideo ws={ws} videoId={j.video_id} title={j.title} />}</span></td></tr>))}</tbody></table></div>
      ) : <EmptyState title="Nothing here yet" description="Drop the video you admire. Leave with the plan behind it." action={<Link href="/dashboard" className="text-[13px] font-medium text-spruce underline underline-offset-4">Start blueprinting</Link>} />}
    </div>
  );
}
