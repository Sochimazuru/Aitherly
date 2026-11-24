import type { Metadata } from "next";
import { blueprint } from "@aitherly/module-blueprint";
import { Badge, PageHeader } from "@/components/ui";
import { RenameVideo } from "@/components/blueprint/rename-video";
import { BlueprintViewer } from "@/components/blueprint/viewer";
import { intro } from "@/lib/sections";
import { requireWorkspace, wsTx } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Blueprint" };
export const dynamic = "force-dynamic";

export default async function BlueprintPage({ params }: { params: Promise<{ ws: string; id: string }> }) {
  const { ws, id } = await params;
  const { principal } = await requireWorkspace(ws);
  const [b, e, reuse] = await wsTx(principal, "app_blueprint", async (tx) => {
    const bp = await blueprint.getBlueprint(tx, id);
    return [bp, await blueprint.entitlements(tx, principal), bp.kind === "breakdown" ? await blueprint.videoReuseBlocked(tx, bp.video_id) : null] as const;
  });
  const links = await blueprint.packageLinks(b.package, b.title);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader {...intro("bpView", { parents: [{ label: "History", href: "/dashboard/history" }], title: b.title || "Blueprint",
        description: b.kind === "breakdown" ? "A shot-by-shot breakdown from the offline tools (no AI blueprint). Upgrade for the full production package." : undefined })}
        actions={<span className="inline-flex items-center gap-2"><RenameVideo ws={ws} videoId={b.video_id} title={b.title} compact /><Badge tone={b.kind === "blueprint" ? "spruce" : "neutral"}>{b.kind === "blueprint" ? "Blueprint" : "Breakdown"}</Badge></span>} />
      <BlueprintViewer payload={b.payload} kind={b.kind} links={links} storageKey={b.id}
        upgrade={b.kind === "breakdown" ? { ws, videoId: b.video_id, canBlueprint: e.canBlueprint, blocked: reuse } : undefined} />
      <p className="caption">Download links stay valid for 7 days; open this page again for fresh ones. Aitherly Blueprint studies video structure for learning and remaking with your own materials.</p>
    </div>
  );
}
