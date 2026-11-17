import { can } from "@aitherly/core";
import { founder } from "@aitherly/module-founder";
import { MagnifyingGlass, Warning, Target, TrendUp } from "@/components/icons";
import { Badge, Card, CardHeader, EmptyState, Section, Provenance, cx, timeAgo } from "@/components/ui";
import { RunAction } from "@/components/run-action";
import { serviceFacts } from "@/lib/server/site-facts";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { latestRun, isLive } from "@/lib/server/insights";

function CitedText({ value }: { value: string }) {
  const parts = value.split(/(\[(?:M|C)\d+\])/g);
  return <>{parts.map((part, i) => (/^\[(?:M|C)\d+\]$/.test(part)
    ? <a key={i} href={`#source-${part.slice(1, -1)}`} className="font-medium text-spruce underline underline-offset-2">{part}</a>
    : <span key={i}>{part}</span>))}</>;
}

function ResearchSources({ sources, accessedAt, title }: { sources: any[]; accessedAt: string | null; title: string }) {
  if (!sources.length) return null;
  return (
    <div className="card-inset flex flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-medium">{title} · {sources.length}</span>
        {accessedAt && <span className="caption">Searched {new Date(accessedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</span>}
      </div>
      <ol className="flex flex-col gap-3">
        {sources.map((source: any) => (
          <li key={source.id} id={`source-${source.id}`} className="scroll-mt-24 border-t border-line pt-2 first:border-0 first:pt-0">
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <span className="mono rounded bg-paper-2 px-1.5 py-0.5">{source.id}</span>
              <span className="text-muted">{source.domain}</span>
              {source.publishedAt && <span className="text-muted">Published {source.publishedAt}</span>}
            </div>
            <a href={source.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[13px] font-medium text-ink underline decoration-line-strong underline-offset-2 hover:text-spruce">{source.title}</a>
            {source.snippet && <p className="mt-1 text-[12px] leading-5 text-ink-2">{source.snippet}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}

function ResearchStatus({ status }: { status: string }) {
  const message = status === "available"
    ? "Public sources were retrieved. Factual claims drawn from them use linked source IDs. Check dates and source quality before relying on them."
    : status === "partial"
      ? "Some searches returned sources and others did not. Only claims with source IDs are grounded in retrieved pages; treat the rest as hypotheses."
      : status === "dpa_required"
        ? "Web research is disabled until the Tavily data-processing agreement has been confirmed."
        : status === "notice_required"
          ? "Web research is disabled until 30 days have passed after the Tavily subprocessor notice."
        : status === "not_configured"
          ? "Web research is not configured in this deployment. This analysis uses the saved brief and labelled hypotheses."
          : status === "rate_limited"
            ? "Tavily rate or monthly credit limits prevented one or both searches. Check the provider usage limits; this analysis uses available sources and labelled hypotheses."
          : "Web research could not retrieve sources for this run. The analyst should use saved information and labelled hypotheses only.";
  return <p className="caption">{message}</p>;
}

export default async function Validation({ params }: { params: Promise<{ ws: string; id: string }> }) {
  const { ws, id } = await params;
  const { principal } = await requireWorkspace(ws);
  const a = await wsTx(principal, "app_founder", (tx) => founder.latestAnalyses(tx, id));
  const comps = await wsTx(principal, "app_founder", (tx) => founder.competitors(tx, id));
  const run = await latestRun(principal, id, "founder.validation");
  const m = a.market?.content, seg = a.segments?.content, risks = a.risks?.content?.risks, opp = a.opportunity?.content;
  const research = a.research_sources?.content;
  const marketSources = research?.marketSources ?? [];
  const competitorResearch = a.competitor_research?.content;
  const competitorSources = competitorResearch?.sources ?? [];
  const researchStatus = research?.status ?? "not_configured";
  return (
    <div className="flex flex-col gap-8">
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 className="heading-section">Research and validation</h2>
          <p className="max-w-[640px] text-[13px] text-muted">The Idea Validator uses your brief and assumptions, and can search public sources for market context and competitors when web research is enabled. Source-backed claims include links; unverified ideas remain labelled as hypotheses.</p>
          {run && <p className="caption">Last run {timeAgo(run.created_at)} · {run.credits_consumed} credits</p>}
        </div>
        {can(principal, "run.start") && (
          <div className="shrink-0 sm:w-[340px]">
            <RunAction ws={ws} endpoint={`/api/v1/w/${ws}/founder/${id}/validation`} label={m ? "Run validation again" : "Run validation"} icon={<MagnifyingGlass size={16} />} estimate="Up to 8 credits" title="Idea Validator" initialRunId={run && isLive(run.status) ? run.id : null} />
          </div>
        )}
      </div>

      {!m ? <EmptyState icon={<MagnifyingGlass size={18} />} title="No validation yet" description="Run the analyst to get a market view, competitor archetypes, segments, a risk register and an opportunity score computed from your own inputs." /> : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="flex flex-col gap-3">
            <Card>
              <CardHeader title="Market analysis" />
              <div className="flex flex-col gap-4 p-4">
                <div className="flex items-center gap-2"><Provenance kind="ai_generated" /><span className="caption">AI synthesis. Source IDs link to the retrieved public pages.</span></div>
                <p className="text-sm leading-6 text-ink-2"><CitedText value={m.summary} /></p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-2"><div className="eyebrow">What is changing</div><ul className="flex flex-col gap-2 text-[13px] text-ink-2">{m.trends.map((t: string, i: number) => <li key={i} className="flex gap-2"><TrendUp size={15} className="mt-0.5 shrink-0 text-spruce" /><CitedText value={t} /></li>)}</ul></div>
                  <div className="flex flex-col gap-2"><div className="eyebrow">Demand signals to collect</div><ul className="flex flex-col gap-2 text-[13px] text-ink-2">{m.demand_signals.map((d: any, i: number) => <li key={i}><span className="font-medium text-ink"><CitedText value={d.signal} />.</span> <CitedText value={d.how} /></li>)}</ul></div>
                </div>
                <div className="card-inset flex flex-col gap-1 p-3 text-[13px]"><div className="flex items-center gap-2"><span className="font-medium">Market sizing</span></div><span className="mono text-ink-2"><CitedText value={m.sizing.formula} /></span><span className="text-ink-2"><CitedText value={m.sizing.example} /></span><span className="caption"><CitedText value={m.sizing.note} /></span></div>
              </div>
            </Card>
              <ResearchStatus status={researchStatus} />
              <ResearchSources sources={marketSources} accessedAt={research?.accessedAt ?? null} title="Market sources" />
            </div>
            {opp && (
              <Card>
                <CardHeader title="Opportunity score" />
                <div className="flex flex-col gap-4 p-4">
                  <div className="flex items-baseline gap-1"><span className="mono text-4xl font-semibold tracking-tight">{opp.score}</span><span className="mono text-muted">/100</span></div>
                  <ul className="flex flex-col gap-2.5">{opp.components.map((c: any) => (
                    <li key={c.label} className="flex flex-col gap-1"><div className="flex justify-between text-[12.5px]"><span className="text-ink-2">{c.label}</span><span className="mono text-muted">{c.value}/{c.max}</span></div>
                      <div className="h-1 overflow-hidden rounded-full bg-paper-2"><div className="h-full rounded-full bg-spruce" style={{ width: `${(c.value / c.max) * 100}%` }} /></div></li>))}</ul>
                  <p className="caption">{opp.method}</p>
                </div>
              </Card>
            )}
          </div>

          <Section title="Alternatives your customers have" description={competitorSources.length ? "Named competitors and source-backed claims are linked below. The status quo and do-it-yourself options remain alternatives, not companies." : "No named competitor sources were retrieved. Treat these as archetypes, not researched companies."}>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {comps.map((c: any) => (
                <Card key={c.id} className="flex flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-2"><div><div className="title-card"><CitedText value={c.name} /></div><div className="caption">{c.category} · <CitedText value={c.price_note} /></div></div>
                    <span className="flex items-center gap-0.5" title={`Threat ${c.threat} of 5`} aria-label={`Threat ${c.threat} of 5`}>{[1, 2, 3, 4, 5].map((i) => <span key={i} className={cx("h-3 w-1.5 rounded-sm", i <= c.threat ? "bg-ember" : "bg-paper-2")} />)}</span></div>
                  <p className="text-[13px] text-ink-2"><CitedText value={c.positioning} /></p>
                  <div className="grid grid-cols-2 gap-3 text-[12.5px]"><div><div className="caption mb-1">Strengths</div><ul className="flex flex-col gap-1 text-ink-2">{c.strengths.map((s: string) => <li key={s}>+ {s}</li>)}</ul></div><div><div className="caption mb-1">Weaknesses</div><ul className="flex flex-col gap-1 text-ink-2">{c.weaknesses.map((s: string) => <li key={s}>− {s}</li>)}</ul></div></div>
                </Card>
              ))}
            </div>
            <ResearchSources sources={competitorSources} accessedAt={competitorResearch?.accessedAt ?? null} title="Competitor sources" />
          </Section>

          {seg && (
            <Section title="Customer segments" description="Shares are working assumptions that feed the simulated buyer panel.">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {seg.segments.map((s: any) => (
                  <Card key={s.name} className="flex flex-col gap-2 p-4"><div className="flex items-center justify-between"><span className="title-card">{s.name}</span><span className="mono text-[13px] text-muted">{Math.round(s.share * 100)}%</span></div>
                    <p className="text-[13px] text-ink-2">{s.description}</p><p className="caption">Income ${s.income[0].toLocaleString("en-US")} to ${s.income[1].toLocaleString("en-US")}</p></Card>
                ))}
              </div>
              <div className="card-inset p-3 text-[13px] text-ink-2"><span className="font-medium text-ink">Objections to expect: </span>{seg.objections.join(" · ")}</div>
            </Section>
          )}

          {risks && (
            <Section title="Market risks">
              <div className="card overflow-x-auto">
                <table className="w-full min-w-[640px] text-[13px]">
                  <thead><tr className="border-b border-line text-left text-[12px] text-muted"><th className="px-4 py-2 font-medium">Risk</th><th className="px-2 py-2 font-medium">Likelihood</th><th className="px-2 py-2 font-medium">Impact</th><th className="px-4 py-2 font-medium">Cheapest test</th></tr></thead>
                  <tbody className="divide-y divide-line">{risks.map((r: any) => (
                    <tr key={r.risk}><td className="px-4 py-2.5 text-ink"><span className="flex gap-2"><Warning size={15} className="mt-0.5 shrink-0 text-ember" />{r.risk}</span></td>
                      <td className="px-2"><Badge tone={r.likelihood === "high" ? "ember" : r.likelihood === "medium" ? "amber" : "neutral"}>{r.likelihood}</Badge></td>
                      <td className="px-2"><Badge tone={r.impact === "high" ? "ember" : "amber"}>{r.impact}</Badge></td><td className="px-4 text-ink-2">{r.mitigation}</td></tr>))}</tbody>
                </table>
              </div>
            </Section>
          )}
        </>
      )}
      {!serviceFacts().aiLive && <p className="caption flex items-center gap-1.5"><Target size={13} />Analysis in this environment comes from offline test responses, not a live model.</p>}
    </div>
  );
}
