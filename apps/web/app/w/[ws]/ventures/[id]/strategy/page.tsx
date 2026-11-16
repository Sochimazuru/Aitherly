import { can } from "@aitherly/core";
import { founder, STRATEGY_SECTIONS } from "@aitherly/module-founder";
import { Strategy as StrategyIcon } from "@/components/icons";
import { Card, EmptyState, Provenance, timeAgo } from "@/components/ui";
import { RunAction } from "@/components/run-action";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { latestRun, isLive } from "@/lib/server/insights";

const LABEL: Record<string, string> = { value_proposition: "Value proposition", positioning: "Positioning", pricing: "Pricing", offer: "Offer design", business_model: "Business model", gtm: "Go to market", launch: "Launch plan", operations: "Operations" };

export default async function Strategy({ params }: { params: Promise<{ ws: string; id: string }> }) {
  const { ws, id } = await params;
  const { principal } = await requireWorkspace(ws);
  const a = await wsTx(principal, "app_founder", (tx) => founder.latestAnalyses(tx, id));
  const run = await latestRun(principal, id, "founder.strategy");
  const have = STRATEGY_SECTIONS.filter((s) => a[`strategy.${s}`]);
  const missing = STRATEGY_SECTIONS.filter((s) => !a[`strategy.${s}`]);
  return (
    <div className="flex flex-col gap-6">
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1"><h2 className="heading-section">Strategy</h2>
          <p className="max-w-[620px] text-[13px] text-muted">The strategist drafts each section from your brief, numbers and the simulated price range. Pricing advice only cites the range your panel produced, never outside market data.</p></div>
        {can(principal, "run.start") && (
          <div className="flex shrink-0 flex-col gap-2 sm:w-[340px]">
            <RunAction ws={ws} endpoint={`/api/v1/w/${ws}/founder/${id}/strategy`} body={missing.length && missing.length < STRATEGY_SECTIONS.length ? { sections: missing } : {}}
              label={missing.length === STRATEGY_SECTIONS.length ? "Draft strategy" : missing.length ? `Draft ${missing.length} missing sections` : "Redraft all sections"} icon={<StrategyIcon size={16} />}
              estimate={`Up to ${(missing.length || STRATEGY_SECTIONS.length) * 2} credits`} title="Business Strategist" initialRunId={run && isLive(run.status) ? run.id : null} />
          </div>
        )}
      </div>
      {have.length ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 stagger">
          {STRATEGY_SECTIONS.map((s) => {
            const x = a[`strategy.${s}`];
            if (!x) return <Card key={s} className="flex flex-col gap-2 border-dashed p-4"><span className="title-card text-muted">{LABEL[s]}</span><span className="caption">Not drafted yet</span></Card>;
            return (
              <Card key={s} className="flex flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2"><span className="title-card">{x.content.title}</span><Provenance kind="ai_generated" /></div>
                <p className="text-[13.5px] leading-6 text-ink-2">{x.content.body}</p>
                <ul className="flex flex-col gap-1.5 border-t border-line pt-3 text-[13px] text-ink-2">{x.content.bullets.map((b: string) => <li key={b} className="flex gap-2"><span className="text-spruce">→</span>{b}</li>)}</ul>
                <span className="caption">Drafted {timeAgo(x.created_at)}</span>
              </Card>
            );
          })}
        </div>
      ) : <EmptyState icon={<StrategyIcon size={18} />} title="No strategy drafted yet" description="Run validation and the buyer panel first for a sharper result. You can still draft now." />}
    </div>
  );
}
