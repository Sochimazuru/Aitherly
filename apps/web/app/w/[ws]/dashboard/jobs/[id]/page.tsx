import type { Metadata } from "next";
import { blueprint } from "@aitherly/module-blueprint";
import { PageHeader } from "@/components/ui";
import { JobProgress } from "@/components/blueprint/job-progress";
import { intro } from "@/lib/sections";
import { requireWorkspace, wsTx } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Taking it apart" };
export const dynamic = "force-dynamic";

export default async function JobPage({ params }: { params: Promise<{ ws: string; id: string }> }) {
  const { ws, id } = await params;
  const { principal } = await requireWorkspace(ws);
  const job = await wsTx(principal, "app_blueprint", (tx) => blueprint.getJob(tx, id));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader {...intro("bpJob", { title: job.title || (job.mode === "blueprint" ? "Your blueprint" : "Your breakdown") })} />
      <JobProgress ws={ws} initial={{ id: job.id, mode: job.mode, status: job.status, stage: job.stage, progress: job.progress, error: job.error, blueprint_id: job.blueprint_id, preview: job.preview, queue: job.queue }} />
    </div>
  );
}
