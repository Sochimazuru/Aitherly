import { PageTitle, Panel, DataTable, Grid, Stat, Breakdown, Note, fmt } from "@/components/admin/kit";
import { TrendBars } from "@/components/admin/charts";
import { RangePicker } from "@/components/admin/range-picker";
import { ExportLink } from "@/components/admin/actions";
import { adminPage, adminRead, featureLabel, parseRange, sp1, type SearchParams } from "@/lib/server/admin";

export const metadata = { title: "Credits and usage" };

export default async function Credits({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const a = await adminPage("view");
  const sp = await searchParams; const r = parseRange(sp);
  const c = await adminRead(a, "credits", (tx, api) => api.credits(tx, r));
  const issued = Object.entries(c.issued_by_bucket ?? {}).map(([k, v]) => [k, Number(v)] as [string, number]);
  const issuedTotal = issued.reduce((s, [, v]) => s + v, 0);
  const resv = Object.entries(c.reservations ?? {}).map(([k, v]) => [k.replace(":-", "").replace(":", " · "), Number(v)] as [string, number]);
  const top: any[] = c.top_consumers ?? [];
  return (
    <>
      <PageTitle title="Credits and usage" description="Read from the credit ledger, the source of truth for every balance. Holds, settlements and releases follow the existing reservation rules."
        actions={<><RangePicker current={r.key} />{a.permissions.has("export") && <ExportLink report="credits" params={{ range: r.key, from: sp1(sp.from), to: sp1(sp.to) }} />}</>} />
      <Grid>
        <Stat label="Credits issued" value={fmt.int(issuedTotal)} hint={issued.map(([k, v]) => `${k} ${fmt.int(v)}`).join(" · ") || "None in period"} />
        <Stat label="Credits consumed" value={fmt.int(c.consumed)} hint={`${fmt.int(c.expired)} expired · ${fmt.int(c.adjusted)} adjusted`} />
        <Stat label="Unspent now" value={fmt.int(c.remaining)} hint={`${fmt.int(c.held)} held by running work`} />
        <Stat label="Admin grants in period" value={fmt.int(c.admin_granted)} hint="Promotional adjustments, all audited" />
      </Grid>
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-3">
        <Panel title="Monthly consumption" description="Last 12 months" className="lg:col-span-2">
          {(c.monthly ?? []).length ? <TrendBars data={c.monthly} xKey="month" days={365} series={[{ key: "issued", label: "Issued" }, { key: "consumed", label: "Consumed", color: "var(--chart-4)" }]} /> : <Note>No ledger activity yet.</Note>}
        </Panel>
        <Panel title="Consumption by plan"><Breakdown items={Object.entries(c.by_plan ?? {}).map(([k, v]) => [k, Number(v)] as [string, number])} empty="No credits consumed in this period." /></Panel>
        <Panel title="Credits by feature" description="Charged on model usage"><Breakdown items={(c.by_feature ?? []).map((x: any) => [featureLabel(x.feature), Number(x.credits)] as [string, number])} /></Panel>
        <Panel title="Reservations" description="Holds by outcome">
          <Breakdown items={resv} empty="No reservations in this period." />
          <Note>{fmt.int(c.failed_runs_released)} failed runs released their hold in full; {fmt.int(c.failed_runs_charged)} failed runs still charged for work done before failing.</Note>
        </Panel>
        <Panel title="Recent adjustments" flush>
          <DataTable rows={c.adjustments ?? []} minWidth={360} rowKey={(x: any, i) => `${x.at}-${i}`} empty="No adjustments in this period." columns={[
            { key: "a", label: "When", render: (x: any) => fmt.dateTime(x.at) },
            { key: "m", label: "Memo", render: (x: any) => <span className="line-clamp-1">{x.memo}</span> },
            { key: "n", label: "Credits", align: "right", render: (x: any) => `${x.amount > 0 ? "+" : ""}${x.amount}` },
          ]} />
        </Panel>
      </div>
      <div className="overflow-hidden rounded-xl border"><Panel title="Fastest consumers" description="Workspaces using the most credits in the period, against their monthly allowance" flush>
        <DataTable rows={top} rowKey={(x: any) => x.workspace_id} minWidth={720} empty="No credits consumed in this period." columns={[
          { key: "w", label: "Workspace", render: (x: any) => x.name },
          { key: "p", label: "Plan", render: (x: any) => x.plan ?? "–" },
          { key: "c", label: "Consumed", align: "right", render: (x: any) => fmt.int(x.consumed) },
          { key: "a", label: "Allowance / month", align: "right", render: (x: any) => fmt.int(x.monthly_credits) },
          { key: "r", label: "Share of allowance", align: "right", render: (x: any) => { const pct = x.monthly_credits ? (Number(x.consumed) / Number(x.monthly_credits)) * (30 / r.days) * 100 : null; return <span className={pct != null && pct > 150 ? "text-ember" : undefined}>{pct == null ? "–" : `${pct.toFixed(0)}% / mo pace`}</span>; } },
          { key: "v", label: "Available now", align: "right", render: (x: any) => fmt.int(x.available) },
        ]} />
      </Panel></div>
      <Note>To change a customer's balance, open their profile under Users and use Adjust credits: it writes a grant or adjust entry to the ledger with your reason and identity.</Note>
    </>
  );
}
