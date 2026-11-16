import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { PageTitle, Grid, Panel, Stat, Breakdown, Note, fmt, change } from "@/components/admin/kit";
import { TrendBars, TrendArea } from "@/components/admin/charts";
import { RangePicker } from "@/components/admin/range-picker";
import { adminPage, adminRead, parseRange, type SearchParams } from "@/lib/server/admin";
import { evaluateAlerts } from "@/lib/server/admin-alerts";

export const metadata = { title: "Executive overview" };

export default async function ExecutiveOverview({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const a = await adminPage("view");
  const r = parseRange(await searchParams);
  const { d, pc, health } = await adminRead(a, "executive", async (tx, api) => ({ d: await api.exec(tx, r), pc: await api.planChanges(tx, r), health: await api.health(tx) }));
  const p = d.period, q = d.previous, s = d.state;
  const alerts = evaluateAlerts(health).filter((x) => x.firing);
  const n = (v: unknown) => Number(v ?? 0);
  const failRate = n(p.runs) ? n(p.runs_failed) / n(p.runs) : 0;
  const arppu = n(p.paying_workspaces) ? n(p.revenue_usd_cents) / n(p.paying_workspaces) : null;
  const revenueByCurrency = Object.entries(p.revenue_by_currency ?? {}) as [string, number][];

  return (
    <>
      <PageTitle title="Executive overview" description={`How Aitherly is doing, ${r.label.toLowerCase()}. Payment environment: ${d.payment_mode}. Changes compare with the previous period of the same length.`}
        actions={<RangePicker current={r.key} />} />

      {alerts.length > 0 && (
        <Link href="/admin/system/alerts" className="flex items-center justify-between gap-3 rounded-xl border border-ember/40 bg-ember/10 px-4 py-3 text-sm">
          <span><span className="font-medium text-ember">{alerts.length} {alerts.length === 1 ? "alert needs" : "alerts need"} attention:</span> <span className="text-foreground/85">{alerts.map((x) => x.label).join(" · ")}</span></span>
          <ArrowRightIcon className="size-4 shrink-0 text-ember" />
        </Link>
      )}

      <section aria-label="Headline metrics" className="flex flex-col gap-3">
        <Grid>
          <Stat label="Revenue (catalogue USD)" value={fmt.usdCents(p.revenue_usd_cents)} delta={change(n(p.revenue_usd_cents), n(q.revenue_usd_cents))} hint="Confirmed payments only" />
          <Stat label="Monthly recurring revenue" value={fmt.usdCents(s.mrr_usd_cents)} hint={`ARR ${fmt.usdCents(n(s.mrr_usd_cents) * 12)} at current plans`} />
          <Stat label="Active subscriptions" value={fmt.int(s.active_subscriptions)} hint={`${fmt.int(s.past_due)} past due`} tone={n(s.past_due) > 0 ? "warn" : undefined} />
          <Stat label="New users" value={fmt.int(p.new_users)} delta={change(n(p.new_users), n(q.new_users))} hint={`${fmt.int(s.users)} registered in total`} />
          <Stat label="Active users" value={fmt.int(p.active_users)} delta={change(n(p.active_users), n(q.active_users))} hint={`${fmt.int(p.returning_users)} returning`} />
          <Stat label="DAU · WAU · MAU" value={`${fmt.int(s.dau)} · ${fmt.int(s.wau)} · ${fmt.int(s.mau)}`} hint="Signed-in activity, demo accounts excluded" />
          <Stat label="AI runs" value={fmt.int(p.runs)} delta={change(n(p.runs), n(q.runs))} hint={`${fmt.pct(n(p.runs_succeeded), n(p.runs))} succeeded`} />
          <Stat label="AI cost" value={fmt.usdMicros(p.ai_cost_usd_micros)} delta={change(n(p.ai_cost_usd_micros), n(q.ai_cost_usd_micros))} hint="Real model calls, platform and estimated" />
        </Grid>
      </section>

      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-2">
        <Panel title="Revenue" description="Daily confirmed payments in catalogue USD">
          {d.series?.some((x: any) => n(x.revenue_usd_cents) > 0) ? <TrendBars data={d.series} series={[{ key: "revenue_usd_cents", label: "Revenue" }]} days={r.days} format="usdCents" />
            : <Note>No confirmed payments in this period{d.payment_mode !== "live" ? " (payments are not in live mode in this environment)" : ""}.</Note>}
        </Panel>
        <Panel title="Sign-ups and AI runs" description="New registrations and runs started per day">
          {d.series?.length ? <TrendArea data={d.series} series={[{ key: "signups", label: "Sign-ups" }, { key: "runs", label: "AI runs" }]} days={r.days} /> : <Note>Select a range of up to 400 days to see daily series.</Note>}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-2 xl:grid-cols-3">
        <Panel title="Revenue detail">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
            <dt className="text-muted-foreground">Payments</dt><dd className="text-right tabular-nums">{fmt.int(p.payments)}</dd>
            <dt className="text-muted-foreground">New subscriptions</dt><dd className="text-right tabular-nums">{fmt.int(p.new_subscriptions)}</dd>
            <dt className="text-muted-foreground">Renewals</dt><dd className="text-right tabular-nums">{fmt.int(p.renewals)}</dd>
            <dt className="text-muted-foreground">Credit top-ups</dt><dd className="text-right tabular-nums">{fmt.int(p.topups)}</dd>
            <dt className="text-muted-foreground">Upgrades · downgrades</dt><dd className="text-right tabular-nums">{fmt.int(pc.upgrades)} · {fmt.int(pc.downgrades)}</dd>
            <dt className="text-muted-foreground">Expansion · contraction</dt><dd className="text-right tabular-nums">{fmt.usdCents(pc.expansion_usd_cents)} · {fmt.usdCents(pc.contraction_usd_cents)}</dd>
            <dt className="text-muted-foreground">Cancellations</dt><dd className="text-right tabular-nums">{fmt.int(p.cancellations)}</dd>
            <dt className="text-muted-foreground">Avg per paying customer</dt><dd className="text-right tabular-nums">{arppu == null ? "–" : fmt.usdCents(arppu)}</dd>
          </dl>
          {revenueByCurrency.length > 0 && <Note>Collected: {revenueByCurrency.map(([c, v]) => fmt.minor(v, c)).join(" · ")} before refunds ({fmt.int(p.refunds_minor)} minor units refunded).</Note>}
        </Panel>
        <Panel title="Users by plan" description="Personal workspace plan of each registered user">
          <Breakdown items={Object.entries(s.users_by_plan ?? {}).map(([k, v]) => [k, Number(v)] as [string, number]).sort((x, y) => y[1] - x[1])} empty="No registered users yet." />
        </Panel>
        <Panel title="Product activity" description={r.label}>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
            <dt className="text-muted-foreground">Projects created</dt><dd className="text-right tabular-nums">{fmt.int(p.projects_created)}</dd>
            <dt className="text-muted-foreground">Active workspaces</dt><dd className="text-right tabular-nums">{fmt.int(p.active_workspaces)}</dd>
            <dt className="text-muted-foreground">Founder Intelligence runs</dt><dd className="text-right tabular-nums">{fmt.int(p.founder_runs)}</dd>
            <dt className="text-muted-foreground">Design Studio runs</dt><dd className="text-right tabular-nums">{fmt.int(p.design_runs)}</dd>
            <dt className="text-muted-foreground">AI Agents runs</dt><dd className="text-right tabular-nums">{fmt.int(p.agent_runs)}</dd>
            <dt className="text-muted-foreground">Completed · failed</dt><dd className={failRate > 0.2 ? "text-right tabular-nums text-ember" : "text-right tabular-nums"}>{fmt.int(p.runs_succeeded)} · {fmt.int(p.runs_failed)}</dd>
            <dt className="text-muted-foreground">Repeat users (2+ days)</dt><dd className="text-right tabular-nums">{fmt.int(p.repeat_users)}</dd>
            <dt className="text-muted-foreground">Credits consumed</dt><dd className="text-right tabular-nums">{fmt.int(p.credits_consumed)}</dd>
          </dl>
        </Panel>
      </div>
      <Note>Revenue is counted from payments the server verified with the provider, in the active payment mode only, valued at the catalogue USD price. Users exclude demo accounts. Active means a sign-in, a tracked product event or an AI run in the period.</Note>
    </>
  );
}
