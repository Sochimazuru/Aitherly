import type { Metadata } from "next";
import Link from "next/link";
import { Megaphone, ShieldCheck } from "@/components/icons";
import { can, listProjects } from "@aitherly/core";
import { env } from "@aitherly/config";
import { growth } from "@aitherly/module-growth";
import { Badge, EmptyState, PageHeader, Section, timeAgo } from "@/components/ui";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { NewPage, Drafts } from "./growth-client";

export const metadata: Metadata = { title: "Growth" };

export default async function Growth({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const pages = await wsTx(principal, "app_growth", (tx) => growth.listPages(tx));
  const drafts = await wsTx(principal, "app_growth", (tx) => growth.listDrafts(tx));
  const projects = await wsTx(principal, "app_core", (tx) => listProjects(tx));
  const names = new Map(projects.map((p) => [p.id, p.name]));
  const site = env().SITE_HOST_URL;
  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="Module" title="Growth" description="Find your first customers with a landing page, an opt-in waitlist and outreach you send yourself."
        actions={can(principal, "growth.write") && <NewPage ws={ws} projects={projects.map((p) => ({ id: p.id, name: p.name }))} />} />
      <div className="flex items-start gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3 text-[13px] text-ink-2">
        <ShieldCheck size={18} className="mt-0.5 shrink-0 text-spruce" />
        <p><span className="font-medium text-ink">What this release does not do.</span> Aitherly does not collect leads, scrape directories, enrich contacts or send any message. Waitlists only contain people who opted in on your page. Outreach drafts are for you to copy and send yourself.</p>
      </div>
      <Section title="Landing pages" description={`Published pages are served by the local site host at ${site}. Nothing is public on the internet in this build.`}>
        {pages.length ? (
          <div className="card divide-y divide-line">
            {pages.map((p: any) => (
              <Link key={p.id} href={`/w/${ws}/growth/pages/${p.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2">
                <span className="flex min-w-0 flex-1 flex-col"><span className="title-card truncate">{p.title}</span><span className="caption">{names.get(p.project_id)} · /p/{p.slug} · updated {timeAgo(p.updated_at)}</span></span>
                <span className="mono text-[13px] text-ink-2">{p.subscribers}<span className="caption"> opted in</span></span>
                <Badge tone={p.status === "published" ? "spruce" : p.status === "publishing" ? "ember" : "neutral"}>{p.status === "publishing" ? "awaiting approval" : p.status}</Badge>
              </Link>
            ))}
          </div>
        ) : <EmptyState icon={<Megaphone size={18} />} title="No landing pages yet" description="Create one from a venture. The copy starts from your brief and you can edit everything before publishing." />}
      </Section>
      <Drafts ws={ws} drafts={drafts.map((d: any) => ({ id: d.id, project: names.get(d.project_id) ?? "", audience: d.audience, channel: d.channel, subject: d.subject, body: d.body, status: d.status, created_at: d.created_at, sent_at: d.sent_manually_at }))}
        projects={projects.map((p) => ({ id: p.id, name: p.name }))} pages={pages.filter((p: any) => p.status === "published").map((p: any) => ({ id: p.id, title: p.title, project_id: p.project_id }))}
        canWrite={can(principal, "growth.write")} canRun={can(principal, "run.start")} />
    </div>
  );
}
