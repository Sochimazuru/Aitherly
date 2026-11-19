import type { Metadata } from "next";
import Link from "next/link";
import { env } from "@aitherly/config";
import { blueprint } from "@aitherly/module-blueprint";
import { Badge, PageHeader, StatusPill, timeAgo } from "@/components/ui";
import { UploadBox } from "@/components/blueprint/upload-box";
import { intro } from "@/lib/sections";
import { requireWorkspace, wsTx } from "@/lib/server/auth";

export const metadata: Metadata = { title: "New blueprint" };
export const dynamic = "force-dynamic";

export default async function NewBlueprint({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const [e, jobs] = await wsTx(principal, "app_blueprint", async (tx) => [await blueprint.entitlements(tx, principal), await blueprint.listJobs(tx, 6)] as const);
  const hint = e.source === "seat" ? `Academy seat: ${e.seat!.left} of ${e.seat!.cap} blueprints left this month`
    : e.source === "allowance" ? `Student Pro: ${e.allowanceLeft} of ${e.plan.blueprintMonthly} blueprints left this month`
    : e.source === "credits" ? `Uses 1 credit · ${e.credits} credit${e.credits === 1 ? "" : "s"} left` : "No blueprints left: get credits or Student Pro";
  return (
    <div className="flex flex-col gap-8">
      <PageHeader {...intro("bpNew")} actions={<span className="caption" data-testid="credit-balance">{e.credits} credit{e.credits === 1 ? "" : "s"} · {e.plan.key === "starter" ? "Free Breakdown plan" : e.plan.name}</span>} />
      <UploadBox ws={ws} canBlueprint={e.canBlueprint} breakdownsLeft={e.breakdownsLeft} creditsHint={hint} maxMb={env().BLUEPRINT_MAX_UPLOAD_MB} />
      <section className="flex flex-col gap-3" aria-labelledby="recent">
        <div className="flex items-end justify-between"><h2 id="recent" className="heading-section">Recent</h2><Link href="/dashboard/history" className="text-[13px] text-muted hover:text-ink">All history</Link></div>
        {jobs.length ? <ul className="card divide-y divide-line">{jobs.map((j) => (
          <li key={j.id}><Link href={j.blueprint_id ? `/dashboard/blueprints/${j.blueprint_id}` : `/dashboard/jobs/${j.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2">
            <span className="flex min-w-0 flex-1 flex-col"><span className="title-card truncate">{j.title || "Untitled video"}</span><span className="caption">{j.mode === "blueprint" ? "Blueprint" : "Breakdown"} · {timeAgo(j.created_at)}</span></span>
            {j.status === "cached" ? <Badge tone="spruce">Library hit</Badge> : <StatusPill status={j.status === "delivered" ? "succeeded" : j.status} />}
          </Link></li>))}</ul>
          : <p className="caption">Your blueprints will appear here. Start with a video you admire.</p>}
      </section>
    </div>
  );
}
