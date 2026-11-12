import { billing, can } from "@aitherly/core";
import { founder } from "@aitherly/module-founder";
import { UsersThree, Info } from "@/components/icons";
import { Badge, Card, CardHeader, EmptyState, Provenance, Section, cx, timeAgo } from "@/components/ui";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { latestRun, isLive } from "@/lib/server/insights";
import { PanelLauncher } from "./launcher";

export default async function Panel({ params }: { params: Promise<{ ws: string; id: string }> }) {
  const { ws, id } = await params;
  const { principal } = await requireWorkspace(ws);
  const panel = await wsTx(principal, "app_founder", (tx) => founder.latestPanel(tx, id));
  const numbers = await wsTx(principal, "app_founder", (tx) => founder.latestNumbers(tx, id));
  const plan = await wsTx(principal, "app_billing", (tx) => billing.currentPlan(tx));
  const run = await latestRun(principal, id, "founder.buyer_panel");
  const s = panel?.summary?.content;
  const pts = panel?.pricing?.points;
  const lo = s ? Math.min(...panel!.answers.map((a: any) => Number(a.price_too_cheap))) : 0;
  const hi = s ? Math.max(...panel!.answers.map((a: any) => Number(a.price_too_expensive))) : 1;
  const pos = (v: number) => `${((v - lo) / (hi - lo || 1)) * 100}%`;
  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-start gap-3 rounded-xl border border-slate/20 bg-slate-soft px-4 py-3 text-[13px] text-slate">
        <Info size={18} className="mt-0.5 shrink-0" />
        <p><span className="font-semibold">Simulated buyers are not customers.</span> Each answer comes from a persona card dealt from your segments and answered by a model (mock in this build). Use the panel to find objections and a price range to test, then confirm with real people.</p>
      </div>
      {can(principal, "run.start") && <PanelLauncher ws={ws} projectId={id} defaultPrice={numbers?.spec?.price ?? 25} maxSize={plan.quotas.panel_size_max ?? 20} planName={plan.name} liveRunId={run && isLive(run.status) ? run.id : null} />}
      {!s ? <EmptyState icon={<UsersThree size={18} />} title="No panel yet" description="Run a panel of 10 or 20 simulated buyers first. Each persona costs 1 credit." /> : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <Card className="flex flex-col gap-1 p-4 md:col-span-1"><span className="caption">Would buy</span><span className="mono text-3xl font-semibold tracking-tight">{Math.round(s.buy_rate * 100)}%</span><span className="caption">{s.buys} of {s.answered} personas · upper bound</span><Provenance kind="simulated" className="mt-1 self-start" /></Card>
            <Card className="flex flex-col gap-1 p-4"><span className="caption">Purchases in month one</span><span className="mono text-3xl font-semibold tracking-tight">{s.purchases_first_month}</span><span className="caption">from yes answers</span></Card>
            <Card className="flex flex-col gap-1 p-4"><span className="caption">Price tested</span><span className="mono text-3xl font-semibold tracking-tight">${Number(s.price).toFixed(2)}</span><span className="caption">seed {s.seed} · {timeAgo(panel!.summary.created_at)}</span></Card>
            <Card className="flex flex-col gap-1 p-4"><span className="caption">Invalid answers dropped</span><span className="mono text-3xl font-semibold tracking-tight">{s.invalid}</span><span className="caption">validated before tallying</span></Card>
          </div>

          {pts && (
            <Card>
              <CardHeader title="Price range to test" meta={`Van Westendorp, ${panel!.pricing.n} answers${panel!.pricing.dropped ? `, ${panel!.pricing.dropped} dropped` : ""}`} actions={<div className="flex gap-1.5"><Provenance kind="calculated" /><Provenance kind="simulated" /></div>} />
              <div className="flex flex-col gap-6 p-5">
                <div className="relative mx-6 h-16">
                  <div className="absolute inset-x-0 top-7 h-1.5 rounded-full bg-paper-2" />
                  {pts.PMC != null && pts.PME != null && <div className="absolute top-7 h-1.5 rounded-full bg-spruce/70" style={{ left: pos(pts.PMC), width: `calc(${pos(pts.PME)} - ${pos(pts.PMC)})` }} />}
                  {(["PMC", "OPP", "IPP", "PME"] as const).map((k, i) => pts[k] != null && (
                    <div key={k} className={cx("absolute flex -translate-x-1/2 flex-col items-center gap-1", i % 2 ? "top-5" : "top-0")} style={{ left: pos(pts[k]) }}>
                      {i % 2 === 0 && <span className="mono whitespace-nowrap text-[11px] text-muted">{k} ${pts[k].toFixed(2)}</span>}
                      <span className={cx("h-4 w-0.5 rounded", k === "OPP" ? "bg-ink" : "bg-spruce")} />
                      {i % 2 === 1 && <span className="mono whitespace-nowrap text-[11px] text-muted">{k} ${pts[k].toFixed(2)}</span>}
                    </div>))}
                  {s.price && <div className="absolute top-5 -translate-x-1/2" style={{ left: pos(Number(s.price)) }} title="Your price"><span className="block size-3 rounded-full border-2 border-surface bg-ember shadow" /></div>}
                </div>
                <p className="text-[13px] text-ink-2">Acceptable range <span className="mono font-medium text-ink">${pts.PMC?.toFixed(2)} to ${pts.PME?.toFixed(2)}</span>. The orange dot is your current price. PMC and PME bound the range; OPP is where as many say too cheap as too expensive.</p>
              </div>
            </Card>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card><CardHeader title="Buy rate by segment" actions={<Provenance kind="simulated" />} />
              <ul className="flex flex-col gap-3 p-4">{s.by_segment.map((g: any) => (
                <li key={g.key} className="flex flex-col gap-1"><div className="flex justify-between text-[13px]"><span className="text-ink-2">{g.key} <span className="caption">({g.n})</span></span><span className="mono">{Math.round(g.buy_rate * 100)}%</span></div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-paper-2"><div className="hatch h-full rounded-full bg-slate/60" style={{ width: `${g.buy_rate * 100}%` }} /></div></li>))}</ul></Card>
            <Card><CardHeader title="Why people said no" actions={<Provenance kind="simulated" />} />
              <ul className="flex flex-col gap-2 p-4">{s.reasons_no.map((g: any) => <li key={g.key} className="flex items-center justify-between text-[13px]"><Badge tone="slate">{g.key}</Badge><span className="mono text-muted">{g.n}</span></li>)}</ul>
              <p className="caption px-4 pb-4">{s.caveat}</p></Card>
          </div>

          <Section title="Answers" description="Every row is a simulated persona, not a person.">
            <div className="card max-h-[520px] overflow-auto">
              <table className="w-full min-w-[760px] text-[13px]">
                <thead className="sticky top-0 bg-surface-2"><tr className="border-b border-line text-left text-[12px] text-muted"><th className="px-4 py-2 font-medium">Persona</th><th className="px-2 font-medium">Segment</th><th className="px-2 font-medium">Answer</th><th className="px-4 font-medium">In their words</th></tr></thead>
                <tbody className="divide-y divide-line">{panel!.answers.map((a: any) => (
                  <tr key={a.id}><td className="px-4 py-2.5"><span className="font-medium">{a.name}</span> <span className="caption">{a.code} · {a.age}</span></td><td className="px-2 text-ink-2">{a.segment}<div className="caption">{a.behaviour}</div></td>
                    <td className="px-2">{a.buys ? <Badge tone="spruce">Buys</Badge> : <Badge>Passes · {a.reason_code}</Badge>}</td><td className="px-4 text-ink-2">{a.reason}{a.would_change_my_mind && <div className="caption">Would change: {a.would_change_my_mind}</div>}</td></tr>))}</tbody>
              </table>
            </div>
          </Section>
        </>
      )}
    </div>
  );
}
