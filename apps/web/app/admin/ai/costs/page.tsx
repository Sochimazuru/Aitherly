import { PageTitle, Grid, Stat, Panel, Breakdown, DataTable, Note, fmt } from "@/components/admin/kit";
import { TrendBars } from "@/components/admin/charts";
import { RangePicker } from "@/components/admin/range-picker";
import { ExportLink } from "@/components/admin/actions";
import { adminPage, adminRead, agentInfo, featureLabel, parseRange, sp1, type SearchParams } from "@/lib/server/admin";

export const metadata = { title: "AI costs" };

export default async function AiCosts({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const a = await adminPage("view");
  const sp = await searchParams; const r = parseRange(sp);
  const { ai, k } = await adminRead(a, "ai_costs", async (tx, api) => ({ ai: await api.ai(tx, r), k: (await api.exec(tx, r)).period }));
  const t = ai.totals ?? {}; const n = (v: unknown) => Number(v ?? 0);
  const cost = n(t.cost_usd_micros);
  const perRun = n(t.runs) ? cost / n(t.runs) : null;
  const perSuccess = n(ai.succeeded_runs) ? cost / n(ai.succeeded_runs) : null;
  const perActive = n(ai.active_workspaces) ? cost / n(ai.active_workspaces) : null;
  const perPaying = n(ai.paying_workspaces) ? cost / n(ai.paying_workspaces) : null;
  const revenue = n(k.revenue_usd_cents) * 1e4; // cents → micros
  const budget = ai.budget;
  return (
    <>
      <PageTitle title="AI costs" description="What serving customers costs in model spend. Provider-reported charges and price-table estimates are shown separately; nothing here is an invoice."
        actions={<><RangePicker current={r.key} />{a.permissions.has("export") && <ExportLink report="ai-costs" params={{ range: r.key, from: sp1(sp.from), to: sp1(sp.to) }} />}</>} />
      <Grid>
        <Stat label="AI spend" value={fmt.usdMicros(cost)} hint={`${fmt.usdMicros(t.cost_provider_reported)} provider-reported · ${fmt.usdMicros(t.cost_estimated)} estimated`} />
        <Stat label="Cost per active customer" value={perActive == null ? "–" : fmt.usdMicros(perActive)} hint={`${fmt.int(ai.active_workspaces)} workspaces ran AI in the period`} />
        <Stat label="Cost per run" value={perRun == null ? "–" : fmt.usdMicros(perRun, 4)} hint={`Per successful run ${perSuccess == null ? "–" : fmt.usdMicros(perSuccess, 4)}`} />
        <Stat label="AI spend vs revenue" value={revenue > 0 ? fmt.pct(cost, revenue) : "–"} hint={revenue > 0 ? `Revenue ${fmt.usdCents(k.revenue_usd_cents)}` : "No confirmed revenue in period"} />
      </Grid>
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-3">
        <Panel title="Daily spend" className="lg:col-span-2">{(ai.series ?? []).some((x: any) => n(x.cost_usd_micros) > 0) ? <TrendBars data={ai.series} days={r.days} format="usdMicros" series={[{ key: "cost_usd_micros", label: "Spend" }]} /> : <Note>No priced model calls in this period{n(t.mock_calls) ? ` (${fmt.int(t.mock_calls)} offline mock calls cost nothing)` : ""}.</Note>}</Panel>
        <Panel title="This month's platform budget">
          {budget ? <dl className="grid grid-cols-2 gap-y-2 text-[13px]">
            <dt className="text-muted-foreground">Limit</dt><dd className="text-right tabular-nums">{fmt.usdMicros(budget.limit_micros)}</dd>
            <dt className="text-muted-foreground">Spent</dt><dd className="text-right tabular-nums">{fmt.usdMicros(budget.spent_micros)} ({fmt.pct(n(budget.spent_micros), n(budget.limit_micros))})</dd>
            <dt className="text-muted-foreground">Reserved by running work</dt><dd className="text-right tabular-nums">{fmt.usdMicros(budget.reserved_micros)}</dd>
          </dl> : <Note>No platform budget row for this month yet (created on the first real model call).</Note>}
          <p className="mt-3 text-xs text-muted-foreground">Cost per paying customer: {perPaying == null ? "–" : fmt.usdMicros(perPaying)} across {fmt.int(ai.paying_workspaces)} paying workspaces. {fmt.int(t.calls_without_cost)} real calls had no cost data.</p>
        </Panel>
        <Panel title="By workflow (feature)"><Breakdown items={(ai.by_feature ?? []).map((x: any) => [featureLabel(x.feature), n(x.cost_usd_micros)] as [string, number])} format={(v) => fmt.usdMicros(v)} /></Panel>
        <Panel title="By specialist"><Breakdown items={(ai.by_agent ?? []).map((x: any) => [agentInfo(x.agent_key === "direct" ? null : x.agent_key).name, n(x.cost_usd_micros)] as [string, number])} format={(v) => fmt.usdMicros(v)} /></Panel>
        <Panel title="By model"><Breakdown items={(ai.by_model ?? []).map((x: any) => [x.model, n(x.cost_usd_micros)] as [string, number])} format={(v) => fmt.usdMicros(v)} /></Panel>
      </div>
      <div className="overflow-hidden rounded-xl border"><Panel title="Most expensive workspaces" flush>
        <DataTable rows={ai.by_workspace ?? []} rowKey={(x: any) => x.workspace_id} minWidth={560} empty="No model usage in this period." columns={[
          { key: "w", label: "Workspace", render: (x: any) => x.name },
          { key: "p", label: "Plan", render: (x: any) => x.plan ?? "–" },
          { key: "c", label: "Calls", align: "right", render: (x: any) => fmt.int(x.calls) },
          { key: "$", label: "Spend", align: "right", render: (x: any) => fmt.usdMicros(x.cost_usd_micros) },
        ]} />
      </Panel></div>
      <div className="overflow-hidden rounded-xl border"><Panel title="Model prices in use" description="Price table used for estimates when the provider does not report cost" flush>
        <DataTable rows={ai.model_prices ?? []} rowKey={(x: any) => `${x.provider}-${x.model}`} minWidth={560} empty="No prices recorded." columns={[
          { key: "m", label: "Model", render: (x: any) => <span className="font-mono text-xs">{x.provider}/{x.model}</span> },
          { key: "i", label: "Input / 1M tokens", align: "right", render: (x: any) => `$${x.input}` },
          { key: "o", label: "Output / 1M tokens", align: "right", render: (x: any) => `$${x.output}` },
          { key: "s", label: "Source", render: (x: any) => x.source ?? "–" },
        ]} />
      </Panel></div>
    </>
  );
}
