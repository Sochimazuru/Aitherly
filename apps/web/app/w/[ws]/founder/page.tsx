import type { Metadata } from "next";
import Link from "next/link";
import { Compass, ArrowRight } from "@/components/icons";
import { listProjects } from "@aitherly/core";
import { founder } from "@aitherly/module-founder";
import { Badge, ButtonLink, Card, EmptyState, PageHeader, Provenance, Section, cx } from "@/components/ui";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { ventureProgress } from "@/lib/server/insights";

export const metadata: Metadata = { title: "Founder Intelligence" };

const TOOLS = [
  { tab: "validation", title: "Validation", body: "Market view, alternatives, segments, risks, opportunity score" },
  { tab: "panel", title: "Buyer panel", body: "Simulated buyers surface objections and a price range to test" },
  { tab: "board", title: "Advisory board", body: "Parallel analytical lenses, each with a stance" },
  { tab: "numbers", title: "Numbers", body: "Unit economics, break-even and year 1 cash, computed" },
  { tab: "strategy", title: "Strategy", body: "Positioning, pricing, offer, go to market, launch, operations" },
  { tab: "plan", title: "Business plan", body: "Editable, versioned, with a computed verdict" },
];

export default async function FounderHome({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const projects = await wsTx(principal, "app_core", (tx) => listProjects(tx));
  const rows = [];
  for (const p of projects) {
    const prog = await ventureProgress(principal, p.id);
    const numbers = await wsTx(principal, "app_founder", (tx) => founder.latestNumbers(tx, p.id));
    const board = await wsTx(principal, "app_founder", (tx) => founder.boardReviews(tx, p.id));
    rows.push({ p, prog, n: numbers?.analysis?.analysis ?? null, board });
  }
  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="Module" title="Founder Intelligence" description="Turn an idea into a tested plan. Inputs you verified, your assumptions, simulated opinions, model drafts and calculations are kept apart and labelled." />
      <div className="flex flex-wrap gap-2"><Provenance kind="verified" /><Provenance kind="assumption" /><Provenance kind="simulated" /><Provenance kind="ai_generated" /><Provenance kind="calculated" /></div>
      {!rows.length ? <EmptyState icon={<Compass size={18} />} title="No ventures yet" description="Create a venture to start." action={<ButtonLink href={`/app/projects?new=1`} variant="primary">New venture</ButtonLink>} /> : rows.map(({ p, prog, n, board }) => (
        <Section key={p.id} title={<Link href={`/app/projects/${p.id}`} className="hover:underline">{p.name}</Link>} description={p.tagline}
          actions={prog.verdict && <Badge tone={prog.verdict === "Profitable" ? "spruce" : "amber"}>Verdict: {prog.verdict}</Badge>}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
            <Card className="flex flex-col gap-1 p-4"><span className="caption">Opportunity score</span><span className="mono text-2xl font-semibold">{prog.opportunity ?? "–"}</span><Provenance kind="calculated" className="self-start" /></Card>
            <Card className="flex flex-col gap-1 p-4"><span className="caption">Simulated buy rate</span><span className="mono text-2xl font-semibold">{prog.buyRate != null ? `${Math.round(prog.buyRate * 100)}%` : "–"}</span><Provenance kind="simulated" className="self-start" /></Card>
            <Card className="flex flex-col gap-1 p-4"><span className="caption">Contribution per unit</span><span className="mono text-2xl font-semibold">{n ? `$${n.contribution.toFixed(2)}` : "–"}</span><Provenance kind="calculated" className="self-start" /></Card>
            <Card className="flex flex-col gap-1 p-4"><span className="caption">Board backing</span><span className="mono text-2xl font-semibold">{board.length ? `${board.filter((b: any) => b.stance === "back").length}/${board.length}` : "–"}</span><Provenance kind="ai_generated" className="self-start" /></Card>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {TOOLS.map((t) => {
              const done = prog.steps.find((s) => s.href === `/${t.tab}`)?.done;
              return (
                <Link key={t.tab} href={`/app/projects/${p.id}/${t.tab}`} className="group flex items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-3 transition-colors hover:border-line-strong">
                  <span className={cx("size-2 shrink-0 rounded-full", done ? "bg-spruce" : "bg-line-strong")} aria-label={done ? "Done" : "Not done"} />
                  <span className="flex min-w-0 flex-1 flex-col"><span className="text-[13.5px] font-medium">{t.title}</span><span className="truncate text-[12.5px] text-muted">{t.body}</span></span>
                  <ArrowRight size={15} className="shrink-0 text-faint group-hover:text-ink" />
                </Link>
              );
            })}
          </div>
        </Section>
      ))}
    </div>
  );
}
