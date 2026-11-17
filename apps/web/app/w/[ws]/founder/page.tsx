import type { Metadata } from "next";
import Link from "next/link";
import { Compass, ArrowRight } from "@/components/icons";
import { listProjects } from "@aitherly/core";
import { founder } from "@aitherly/module-founder";
import { Badge, ButtonLink, Card, EmptyState, PageHeader, Section, cx } from "@/components/ui";
import { intro } from "@/lib/sections";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { ventureProgress } from "@/lib/server/insights";

export const metadata: Metadata = { title: "Founder Intelligence" };

const TOOLS = [
  { tab: "validation", title: "Validation", body: "Market view, alternatives, segments, risks, opportunity score" },
  { tab: "panel", title: "Buyer panel", body: "A buyer panel surfaces objections and a price range to test" },
  { tab: "board", title: "Advisory board", body: "Parallel analytical lenses, each with a stance" },
  { tab: "numbers", title: "Numbers", body: "Unit economics, break-even and year 1 cash, computed" },
  { tab: "strategy", title: "Strategy", body: "Positioning, pricing, offer, go to market, launch, operations" },
  { tab: "plan", title: "Business plan", body: "Editable, versioned, with a computed verdict" },
];

/** Research and validation, then numbers and strategy, then the saved knowledge the rest of Aitherly builds on. */
const GROUPS = [
  { title: "Research & validate", body: "Is this worth building, and for whom?", tabs: ["validation", "panel", "board"] },
  { title: "Numbers & strategy", body: "Can it make money, and how will you win?", tabs: ["numbers", "strategy"] },
  { title: "Saved business knowledge", body: "The plan your agents and designs build on.", tabs: ["plan"] },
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
      <PageHeader {...intro("founder")} />
      {!rows.length ? <EmptyState icon={<Compass size={18} />} title="No projects yet" description="Create a project and describe the idea; Founder Intelligence then researches and tests it with you." action={<ButtonLink href={`/app/projects?new=1`} variant="primary">New project</ButtonLink>} /> : rows.map(({ p, prog, n, board }) => (
        <Section key={p.id} title={<Link href={`/app/projects/${p.id}`} className="hover:underline">{p.name}</Link>} description={p.tagline}
          actions={prog.verdict && <Badge tone={prog.verdict === "Profitable" ? "spruce" : "amber"}>Verdict: {prog.verdict}</Badge>}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
            <Card className="flex flex-col gap-1 p-4"><span className="caption">Opportunity score</span><span className="mono text-2xl font-semibold">{prog.opportunity ?? "–"}</span></Card>
            <Card className="flex flex-col gap-1 p-4"><span className="caption">Buyer panel: would buy</span><span className="mono text-2xl font-semibold">{prog.buyRate != null ? `${Math.round(prog.buyRate * 100)}%` : "–"}</span></Card>
            <Card className="flex flex-col gap-1 p-4"><span className="caption">Contribution per unit</span><span className="mono text-2xl font-semibold">{n ? `$${n.contribution.toFixed(2)}` : "–"}</span></Card>
            <Card className="flex flex-col gap-1 p-4"><span className="caption">Board backing</span><span className="mono text-2xl font-semibold">{board.length ? `${board.filter((b: any) => b.stance === "back").length}/${board.length}` : "–"}</span></Card>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3" data-testid="founder-groups">
            {GROUPS.map((g) => (
              <div key={g.title} className="flex flex-col gap-2">
                <div className="flex flex-col"><span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-faint">{g.title}</span><span className="caption">{g.body}</span></div>
                {TOOLS.filter((t) => g.tabs.includes(t.tab)).map((t) => {
                  const done = prog.steps.find((s) => s.href === `/${t.tab}`)?.done;
                  return (
                    <Link key={t.tab} href={`/app/projects/${p.id}/${t.tab}`} className="group flex items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-3 transition-colors hover:border-line-strong">
                      <span className={cx("size-2 shrink-0 rounded-full", done ? "bg-spruce" : "bg-line-strong")} aria-hidden="true" />
                      <span className="flex min-w-0 flex-1 flex-col"><span className="text-[13.5px] font-medium">{t.title}<span className="sr-only">{done ? " (done)" : " (not done yet)"}</span></span><span className="truncate text-[12.5px] text-muted">{t.body}</span></span>
                      <ArrowRight size={15} className="shrink-0 text-faint group-hover:text-ink" />
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
        </Section>
      ))}
    </div>
  );
}
