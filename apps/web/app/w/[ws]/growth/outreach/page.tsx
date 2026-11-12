import type { Metadata } from "next";
import { can, listProjects } from "@aitherly/core";
import { growth } from "@aitherly/module-growth";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { Drafts } from "../growth-client";

export const metadata: Metadata = { title: "Outreach" };

export default async function Outreach({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const pages = await wsTx(principal, "app_growth", (tx) => growth.listPages(tx));
  const drafts = await wsTx(principal, "app_growth", (tx) => growth.listDrafts(tx));
  const projects = await wsTx(principal, "app_core", (tx) => listProjects(tx));
  const names = new Map(projects.map((p) => [p.id, p.name]));
  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-xl border border-line bg-surface-2 px-4 py-3 text-[13px] text-ink-2">Outreach is manual by design. Drafts are written for people who already know you or asked to hear from you. Copy a draft, send it from your own email, then mark it as sent. Aitherly never sends messages, finds contacts or enriches data.</p>
      <Drafts ws={ws} drafts={drafts.map((d: any) => ({ id: d.id, project: names.get(d.project_id) ?? "", audience: d.audience, channel: d.channel, subject: d.subject, body: d.body, status: d.status, created_at: d.created_at, sent_at: d.sent_manually_at }))}
        projects={projects.map((p) => ({ id: p.id, name: p.name }))} pages={pages.filter((p: any) => p.status === "published").map((p: any) => ({ id: p.id, title: p.title, project_id: p.project_id }))}
        canWrite={can(principal, "growth.write")} canRun={can(principal, "run.start")} />
    </div>
  );
}
