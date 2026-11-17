import { can, getBrief } from "@aitherly/core";
import { founder } from "@aitherly/module-founder";
import { CheckCircle, Circle } from "@/components/icons";
import { Card, CardHeader, Section, cx } from "@/components/ui";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { ventureProgress } from "@/lib/server/insights";
import { BriefEditor } from "./brief-editor";
import { AssumptionList } from "./assumptions";
import Link from "next/link";

export default async function VentureOverview({ params }: { params: Promise<{ ws: string; id: string }> }) {
  const { ws, id } = await params;
  const { principal } = await requireWorkspace(ws);
  const brief = await wsTx(principal, "app_core", (tx) => getBrief(tx, id));
  const assumptions = await wsTx(principal, "app_founder", (tx) => founder.listAssumptions(tx, id));
  const prog = await ventureProgress(principal, id);
  const analyses = await wsTx(principal, "app_founder", (tx) => founder.latestAnalyses(tx, id));
  const specialistWork = Object.values(analyses as Record<string, any>).filter((a) => String(a.kind).startsWith("specialist.")).sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
  const canWrite = can(principal, "founder.write");
  const base = `/app/projects/${id}`;
  const link = (h: string) => (h === "design" ? `/app/design` : h === "growth" ? `/app/growth` : base + h);
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex flex-col gap-8">
        <BriefEditor ws={ws} projectId={id} initial={brief} version={brief?.version ?? 0} canWrite={canWrite} />
        <AssumptionList ws={ws} projectId={id} initial={assumptions} canWrite={canWrite} />
      </div>
      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader title="Path to first customers" meta={`${prog.steps.filter((s) => s.done).length} of ${prog.steps.length} done`} />
          <ol className="flex flex-col p-2">
            {prog.steps.map((s) => (
              <li key={s.key}>
                <Link href={link(s.href)} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13.5px] transition-colors hover:bg-surface-2">
                  {s.done ? <CheckCircle size={17} weight="fill" className="text-spruce" /> : <Circle size={17} className="text-faint" />}
                  <span className={cx(s.done ? "text-ink-2" : "text-ink")}>{s.label}</span>
                </Link>
              </li>
            ))}
          </ol>
        </Card>
        <Card>
          <CardHeader title="First Customer Launch" meta="Recommended workflow" />
          <div className="flex flex-col gap-2 px-4 pb-4 text-[13px] text-ink-2">
            <p>Validation, customer discovery, offer and pricing, presentation and acquisition, with a quality check. You choose which specialists take part and see the cost first.</p>
            <Link href={`/app/agents/workflows?preset=first_customer_launch&project=${id}`} className="font-medium text-ink underline-offset-4 hover:underline">Plan it</Link>
          </div>
        </Card>
        {specialistWork.length > 0 && (
          <Section title="Specialist work">
            <ul className="flex flex-col gap-2" data-testid="specialist-work">
              {specialistWork.slice(0, 8).map((a) => (
                <li key={a.kind}>
                  <details className="card px-3 py-2.5 text-[13px]">
                    <summary className="cursor-pointer list-none"><span className="font-medium">{a.content?.name ?? a.kind}</span><span className="caption block line-clamp-2">{a.content?.summary}</span></summary>
                    <div className="mt-2 flex flex-col gap-2 text-ink-2">
                      {(a.content?.deliverables ?? []).map((d: any, i: number) => <p key={i}><span className="font-medium text-ink">{d.title}: </span>{d.body}</p>)}
                      {(a.content?.assumptions ?? []).length > 0 && <p className="caption">Assumptions: {a.content.assumptions.join(" ")}</p>}
                      {a.run_id && <Link href={`/app/runs/${a.run_id}`} className="caption underline">Open the run</Link>}
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </Section>
        )}
        <Section title="Linked work">
          <div className="flex flex-col gap-2 text-[13px]">
            <Link href={`/app/design`} className="card flex justify-between px-3 py-2.5 hover:border-line-strong"><span>Design spaces</span><span className="mono text-muted">{prog.spaces.length}</span></Link>
            <Link href={`/app/growth`} className="card flex justify-between px-3 py-2.5 hover:border-line-strong"><span>Landing pages</span><span className="mono text-muted">{prog.pages.length}</span></Link>
            <Link href={`/app/growth`} className="card flex justify-between px-3 py-2.5 hover:border-line-strong"><span>Waitlist sign ups</span><span className="mono text-muted">{prog.subscribers}</span></Link>
          </div>
        </Section>
      </div>
    </div>
  );
}
