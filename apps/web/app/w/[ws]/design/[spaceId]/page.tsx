import type { Metadata } from "next";
import Link from "next/link";
import { can, getProject } from "@aitherly/core";
import { design } from "@aitherly/module-design";
import { buildStaticDocument } from "@aitherly/infra/render";
import { listRuns } from "@aitherly/infra";
import { Badge, Card, CardHeader, EmptyState, PageHeader, Section, timeAgo } from "@/components/ui";
import { intro } from "@/lib/sections";
import { requireWorkspace, wsPage, wsTx } from "@/lib/server/auth";
import { isLive } from "@/lib/server/insights";
import { GeneratePanel, TokensEditor, ExportAll } from "./space-client";
import { ScaledPreview } from "@/components/scaled-preview";

export const metadata: Metadata = { title: "Design space" };

export default async function Space({ params }: { params: Promise<{ ws: string; spaceId: string }> }) {
  const { ws, spaceId } = await params;
  const { principal } = await requireWorkspace(ws);
  const { space, system, screens } = await wsPage(principal, "app_design", (tx) => design.getSpace(tx, spaceId));
  const project = await wsTx(principal, "app_core", (tx) => getProject(tx, space.project_id));
  const exports = await wsTx(principal, "app_design", (tx) => design.listExports(tx, spaceId));
  const runs = await wsTx(principal, "app_runtime", (tx) => listRuns(tx, { projectId: space.project_id, agentPrefix: "design.screen_generator", limit: 5 }));
  const live = runs.find((r) => isLive(r.status) && r.input?.spaceId === spaceId);
  const w = space.platform === "mobile" ? 390 : 1280;
  const h = space.platform === "mobile" ? 844 : 880;
  const canWrite = can(principal, "design.write");
  return (
    <div className="flex flex-col gap-8">
      <PageHeader {...intro("design", { parents: [{ label: "Design Studio", href: "/app/design" }, { label: project.name }], title: space.name, description: space.brief || "A design space: its brand tokens, the screens generated from your brief, and their saved versions." })} actions={<><Badge>{space.platform}</Badge>{screens.length > 0 && <ExportAll ws={ws} spaceId={spaceId} screenIds={screens.map((s: any) => s.id)} />}</>} />
      {can(principal, "run.start") && <GeneratePanel ws={ws} spaceId={spaceId} liveRunId={live?.id ?? null} hasScreens={screens.length > 0} />}
      <Section title={`Screens (${screens.length})`} description="Open a screen to edit text, styles and layout. Every save is a new version you can restore.">
        {screens.length ? (
          <div className={space.platform === "mobile" ? "grid gap-4 sm:grid-cols-3 lg:grid-cols-4" : "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"}>
            {screens.map((s: any) => (
              <Link key={s.id} href={`/app/design/${spaceId}/screens/${s.id}`} className="card group flex flex-col overflow-hidden transition-[border-color] duration-200 hover:border-line-strong" data-testid="screen-card">
                <div className="border-b border-line bg-paper-2">
                  <ScaledPreview title={`${s.name} preview`} width={w} height={space.platform === "mobile" ? h : 760} srcDoc={buildStaticDocument({ title: s.name, html: s.html ?? "", tokens: system.tokens, fonts: false, extraCss: "html,body{overflow:hidden}" })} />
                </div>
                <div className="flex items-center justify-between gap-2 p-3"><span className="title-card truncate">{s.name}</span><span className="caption">v{s.version_number} · {timeAgo(s.updated_at)}</span></div>
              </Link>
            ))}
          </div>
        ) : <EmptyState title="No screens yet" description="Describe what you need above. The Product Designer saves each screen as soon as it is drawn." />}
      </Section>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <TokensEditor ws={ws} system={{ id: system.id, name: system.name, version: system.version, tokens: system.tokens }} canWrite={canWrite} />
        <Card>
          <CardHeader title="Exports" meta="Files are generated locally and kept in this workspace" />
          {exports.length ? (
            <ul className="divide-y divide-line">
              {exports.map((x: any) => (
                <li key={x.id} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                  <Badge tone={x.format === "aitherly-design" ? "spruce" : x.format === "png" ? "slate" : "neutral"}>{x.format === "aitherly-design" ? "layer-tree/1" : x.format}</Badge>
                  <a href={`/api/v1/w/${ws}/design/exports/${x.id}`} className="min-w-0 flex-1 truncate text-ink underline-offset-2 hover:underline">{x.file_name}</a>
                  <span className="caption">{timeAgo(x.created_at)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="caption p-4">No exports yet. Export HTML here, or open a screen to export its design JSON and an image.</p>}
          <p className="caption border-t border-line px-4 py-3">Figma: the .aitherly-design.json file follows layer-tree/1, which a Figma import plugin can read. The plugin itself is a documented extension point, not part of this build.</p>
        </Card>
      </div>
    </div>
  );
}
