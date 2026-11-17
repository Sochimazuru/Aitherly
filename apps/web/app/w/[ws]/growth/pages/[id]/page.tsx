import type { Metadata } from "next";
import Link from "next/link";
import { can, getProject } from "@aitherly/core";
import { env } from "@aitherly/config";
import { listRuns, publicPageUrl } from "@aitherly/infra";
import { growth } from "@aitherly/module-growth";
import { Badge, PageHeader } from "@/components/ui";
import { intro } from "@/lib/sections";
import { requireWorkspace, wsPage, wsTx } from "@/lib/server/auth";
import { isLive } from "@/lib/server/insights";
import { PageEditor } from "./page-editor";

export const metadata: Metadata = { title: "Landing page" };
export const dynamic = "force-dynamic";

export default async function LandingPage({ params }: { params: Promise<{ ws: string; id: string }> }) {
  const { ws, id } = await params;
  const { principal } = await requireWorkspace(ws);
  const page = await wsPage(principal, "app_growth", (tx) => growth.getPage(tx, id));
  const project = await wsTx(principal, "app_core", (tx) => getProject(tx, page.project_id));
  const entries = await wsTx(principal, "app_growth", (tx) => growth.waitlistEntries(tx, id));
  const runs = await wsTx(principal, "app_runtime", (tx) => listRuns(tx, { projectId: page.project_id, agentPrefix: "growth.page_publisher", limit: 10 }));
  const live = runs.find((r) => isLive(r.status) && r.input?.pageId === id);
  const url = publicPageUrl(page.slug, { domain: env().SITE_HOST_DOMAIN, siteHostUrl: env().SITE_HOST_URL });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader {...intro("growth", { parents: [{ label: "Growth", href: "/app/growth" }, { label: "Landing pages", href: "/app/growth/sites" }], title: page.title, description: `A landing page for ${project.name}. Edit the content, preview it, and request approval to publish.` })}
        actions={<Badge tone={page.status === "published" ? "spruce" : page.status === "publishing" ? "ember" : "neutral"}>{page.status === "publishing" ? "Awaiting approval" : page.status === "published" ? "Published" : "Draft"}</Badge>} />
      <PageEditor ws={ws} page={{ id: page.id, title: page.title, slug: page.slug, status: page.status, content: page.content }} url={url}
        entries={entries.map((e: any) => ({ id: e.id, email: e.email, name: e.name, status: e.status, consented_at: e.consented_at }))}
        liveRunId={live?.id ?? null} canWrite={can(principal, "growth.write")} canRun={can(principal, "run.start")} />
    </div>
  );
}
