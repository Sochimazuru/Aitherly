import type { Metadata } from "next";
import Link from "next/link";
import { Megaphone } from "@/components/icons";
import { can, listProjects } from "@aitherly/core";
import { env } from "@aitherly/config";
import { growth } from "@aitherly/module-growth";
import { Badge, EmptyState, Section, timeAgo } from "@/components/ui";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { NewPage } from "../growth-client";

export const metadata: Metadata = { title: "Landing pages" };

export default async function Sites({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const pages = await wsTx(principal, "app_growth", (tx) => growth.listPages(tx));
  const projects = await wsTx(principal, "app_core", (tx) => listProjects(tx));
  const names = new Map(projects.map((p) => [p.id, p.name]));
  return (
    <Section title="Landing pages" description={`Publish a landing page for a venture and collect waitlist sign-ups with consent. Published pages are served at ${env().SITE_HOST_DOMAIN ? `their own address, <page>.${env().SITE_HOST_DOMAIN}` : env().SITE_HOST_URL}.`}
      actions={can(principal, "growth.write") && <NewPage ws={ws} projects={projects.map((p) => ({ id: p.id, name: p.name }))} />}>
      {pages.length ? (
        <div className="card divide-y divide-line">
          {pages.map((p: any) => (
            <Link key={p.id} href={`/app/growth/pages/${p.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2">
              <span className="flex min-w-0 flex-1 flex-col"><span className="title-card truncate">{p.title}</span><span className="caption">{names.get(p.project_id)} · /p/{p.slug} · updated {timeAgo(p.updated_at)}</span></span>
              <span className="mono text-[13px] text-ink-2">{p.subscribers}<span className="caption"> opted in</span></span>
              <Badge tone={p.status === "published" ? "spruce" : p.status === "publishing" ? "ember" : "neutral"}>{p.status === "publishing" ? "awaiting approval" : p.status}</Badge>
            </Link>
          ))}
        </div>
      ) : <EmptyState icon={<Megaphone size={18} />} title="No landing pages yet" description="Create one from a venture. The copy starts from your brief and you can edit everything before publishing." />}
    </Section>
  );
}
