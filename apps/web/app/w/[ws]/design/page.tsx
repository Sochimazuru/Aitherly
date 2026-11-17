import type { Metadata } from "next";
import Link from "next/link";
import { PenNib, DeviceMobile, Desktop } from "@/components/icons";
import { billing, can, listProjects } from "@aitherly/core";
import { design } from "@aitherly/module-design";
import { buildStaticDocument } from "@aitherly/infra/render";
import { Badge, EmptyState, PageHeader, Section, timeAgo } from "@/components/ui";
import { intro } from "@/lib/sections";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { NewSpace } from "./new-space";
import { ScaledPreview } from "@/components/scaled-preview";

export const metadata: Metadata = { title: "Design Studio" };

export default async function DesignHome({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const spaces = await wsTx(principal, "app_design", (tx) => design.listSpaces(tx));
  const projects = await wsTx(principal, "app_core", (tx) => listProjects(tx));
  const plan = await wsTx(principal, "app_billing", (tx) => billing.currentPlan(tx));
  const covers = new Map<string, string>();
  for (const s of spaces) {
    if (!s.first_screen_id) continue;
    const { screen, system } = await wsTx(principal, "app_design", (tx) => design.getScreen(tx, s.first_screen_id));
    covers.set(s.id, buildStaticDocument({ title: screen.name, html: screen.html ?? "", tokens: system.tokens, fonts: false, extraCss: "html,body{overflow:hidden}" }));
  }
  const byProject = projects.map((p) => ({ p, spaces: spaces.filter((s: any) => s.project_id === p.id) }));
  const limit = plan.quotas.design_spaces ?? 2;
  return (
    <div className="flex flex-col gap-8">
      <PageHeader {...intro("design")}
        actions={can(principal, "design.write") && <NewSpace ws={ws} projects={projects.map((p) => ({ id: p.id, name: p.name }))} disabledReason={spaces.length >= limit ? `${plan.name} includes ${limit} design spaces` : null} />} />
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6" aria-label="How Design Studio works" data-testid="design-process">
        {[
          ["Design space", "One product surface, such as a website or app"],
          ["Brand", "Colours, type and spacing every screen uses"],
          ["Screens", "Generated from your project brief"],
          ["Preview", "See each screen at real size, safely isolated"],
          ["Versions", "Every save is kept; go back any time"],
          ["Refine", "Edit visually or ask for a targeted change"],
        ].map(([t, b], i) => (
          <li key={t} className="flex flex-col gap-0.5 rounded-xl border border-line bg-surface px-3 py-2.5">
            <span className="text-[12px] text-faint"><span className="mono">{i + 1}</span> · <span className="font-medium text-ink">{t}</span></span>
            <span className="text-[12.5px] leading-snug text-muted">{b}</span>
          </li>
        ))}
      </ol>
      {!spaces.length && <EmptyState icon={<PenNib size={18} />} title="No design spaces yet" description="A design space holds the screens for one product surface, such as a website or a mobile app, with its own design tokens." />}
      {byProject.filter((x) => x.spaces.length).map(({ p, spaces: list }) => (
        <Section key={p.id} title={p.name} description={`${list.length} space${list.length === 1 ? "" : "s"}`}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 stagger">
            {list.map((s: any) => (
              <Link key={s.id} href={`/app/design/${s.id}`} className="card group flex flex-col overflow-hidden transition-[border-color] duration-200 hover:border-line-strong">
                <div className="border-b border-line bg-paper-2">
                  {covers.get(s.id) ? <ScaledPreview title={`${s.name} cover`} srcDoc={covers.get(s.id)!} width={s.platform === "mobile" ? 390 : 1280} height={s.platform === "mobile" ? 520 : 640} />
                    : <div className="flex h-44 items-center justify-center text-[13px] text-muted">No screens yet</div>}
                </div>
                <div className="flex items-center justify-between gap-3 p-3.5">
                  <div className="flex min-w-0 flex-col"><span className="title-card truncate">{s.name}</span><span className="caption">{s.screen_count} screen{s.screen_count === 1 ? "" : "s"} · updated {timeAgo(s.updated_at)}</span></div>
                  <Badge>{s.platform === "mobile" ? <DeviceMobile size={12} /> : <Desktop size={12} />}{s.platform}</Badge>
                </div>
              </Link>
            ))}
          </div>
        </Section>
      ))}
    </div>
  );
}
