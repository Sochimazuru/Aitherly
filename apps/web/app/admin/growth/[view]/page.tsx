import { notFound } from "next/navigation";
import { PageTitle, Grid, Stat, Panel, Breakdown, Note, fmt } from "@/components/admin/kit";
import { TrendArea } from "@/components/admin/charts";
import { RangePicker } from "@/components/admin/range-picker";
import { ExportLink } from "@/components/admin/actions";
import { adminPage, adminRead, parseRange, sp1, type SearchParams } from "@/lib/server/admin";

const TITLES = { acquisition: "Acquisition", conversion: "Conversion", retention: "Retention" } as const;
type View = keyof typeof TITLES;
export async function generateMetadata({ params }: { params: Promise<{ view: string }> }) { return { title: TITLES[(await params).view as View] ?? "Growth" }; }

function Funnel({ steps }: { steps: [string, number][] }) {
  const top = Math.max(1, steps[0]?.[1] ?? 1);
  return (
    <ol className="flex flex-col gap-2">
      {steps.map(([label, v], i) => (
        <li key={label} className="grid grid-cols-[minmax(0,180px)_1fr_auto] items-center gap-3 text-[13px]">
          <span className="truncate text-foreground/85">{label}</span>
          <span className="h-6 rounded bg-secondary"><span className="flex h-6 items-center rounded bg-spruce/25 px-2 text-[11px] text-spruce" style={{ width: `${Math.max(2, (v / top) * 100)}%` }}>{fmt.pct(v, top, 0)}</span></span>
          <span className="w-24 text-right tabular-nums text-muted-foreground">{fmt.int(v)}{i > 0 && steps[i - 1][1] > 0 ? ` · ${fmt.pct(v, steps[i - 1][1], 0)}` : ""}</span>
        </li>
      ))}
    </ol>
  );
}

export default async function GrowthView({ params, searchParams }: { params: Promise<{ view: string }>; searchParams: Promise<SearchParams> }) {
  const view = (await params).view as View;
  if (!(view in TITLES)) notFound();
  const a = await adminPage("view");
  const sp = await searchParams; const r = parseRange(sp);
  const { g, d } = await adminRead(a, `growth:${view}`, async (tx, api) => ({ g: await api.growth(tx, r), d: await api.exec(tx, r) }));
  const acq = g.acquisition ?? {}, act = g.activation ?? {}, ret = g.retention ?? {}; const n = (v: unknown) => Number(v ?? 0);
  const rate = (x: any) => (x && n(x.eligible) ? fmt.pct(n(x.returned), n(x.eligible)) : "–");
  return (
    <>
      <PageTitle title={TITLES[view]} description={`From first-party data, ${r.label.toLowerCase()}. Visitors are counted as page views because Aitherly does not set tracking cookies.`}
        actions={<><RangePicker current={r.key} />{view === "retention" && a.permissions.has("export") && <ExportLink report="retention" params={{ range: r.key, from: sp1(sp.from), to: sp1(sp.to) }} />}</>} />
      {view === "acquisition" && <>
        <Grid>
          <Stat label="New registrations" value={fmt.int(acq.signups)} />
          <Stat label="Page views" value={fmt.int(acq.page_views)} />
          <Stat label="Views per registration" value={n(acq.signups) ? (n(acq.page_views) / n(acq.signups)).toFixed(0) : "–"} />
          <Stat label="Campaign-tagged visits" value={fmt.int((acq.campaigns ?? []).reduce((s: number, c: any) => s + n(c.events), 0))} hint="Visits carrying utm_source" />
        </Grid>
        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-3">
          <Panel title="Daily registrations" className="lg:col-span-3">{(d.series ?? []).length ? <TrendArea data={d.series} days={r.days} series={[{ key: "signups", label: "Sign-ups" }]} /> : <Note>No data.</Note>}</Panel>
          <Panel title="Referral sources"><Breakdown items={(acq.referrers ?? []).map((x: any) => [x.source, n(x.views)] as [string, number])} empty="No page views recorded." /></Panel>
          <Panel title="Campaigns"><Breakdown items={(acq.campaigns ?? []).map((x: any) => [x.campaign, n(x.events)] as [string, number])} empty="No visits with campaign tags (utm_source) in this period." /></Panel>
          <Panel title="Top landing pages"><Breakdown items={(acq.landing_pages ?? []).map((x: any) => [x.path, n(x.views)] as [string, number])} empty="No page views recorded." /></Panel>
        </div>
      </>}
      {view === "conversion" && <>
        <div className="overflow-hidden rounded-xl border"><Panel title="Activation funnel" description="People who registered in the period and what they went on to do">
          <Funnel steps={[["Registered", n(act.signed_up)], ["Verified email", n(act.verified)], ["Created a first project", n(act.first_project)], ["Ran Founder Intelligence", n(act.first_founder_run)], ["Completed an AI workflow", n(act.first_completed_run)], ["Became a paying customer", n(act.paid)]]} />
        </Panel></div>
        <Grid>
          <Stat label="Visitors → registrations" value={n(acq.page_views) ? fmt.pct(n(acq.signups), n(acq.page_views), 2) : "–"} hint="Registrations per page view (no visitor IDs are kept)" />
          <Stat label="Registration → first project" value={fmt.pct(n(act.first_project), n(act.signed_up))} />
          <Stat label="Free → paid" value={fmt.pct(n(act.paid), n(act.signed_up))} />
          <Stat label="First design" value={fmt.pct(n(act.first_design), n(act.signed_up))} hint={`${fmt.int(act.first_design)} people generated screens`} />
        </Grid>
        <Note>Trial-to-paid is not shown: Aitherly has no free-trial period, only the Starter plan.</Note>
      </>}
      {view === "retention" && <>
        <Grid>
          <Stat label="Day 1 retention" value={rate(ret.d1)} hint={`${fmt.int(ret.d1?.eligible)} eligible users`} />
          <Stat label="Day 7 retention" value={rate(ret.d7)} hint={`${fmt.int(ret.d7?.eligible)} eligible users`} />
          <Stat label="Day 30 retention" value={rate(ret.d30)} hint={`${fmt.int(ret.d30?.eligible)} eligible users`} />
          <Stat label="Subscription retention" value={fmt.pct(n(ret.subscriptions?.still_active), n(ret.subscriptions?.ever_paid))} hint={`${fmt.int(ret.subscriptions?.still_active)} of ${fmt.int(ret.subscriptions?.ever_paid)} ever paid`} />
        </Grid>
        <div className="overflow-hidden rounded-xl border"><Panel title="Weekly cohorts" description="Share of each week's new users active in each following week (last 8 weeks)" flush>
          {(ret.cohorts ?? []).length ? <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-[13px]">
            <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-4 py-2 font-medium">Week of</th><th className="px-2 text-right font-medium">Users</th>{[1, 2, 3, 4].map((w) => <th key={w} className="px-2 text-center font-medium">Week {w}</th>)}</tr></thead>
            <tbody>{(ret.cohorts as any[]).map((c) => (
              <tr key={c.week} className="border-b last:border-0"><td className="px-4 py-2">{fmt.date(c.week)}</td><td className="px-2 text-right tabular-nums">{c.users}</td>
                {(c.weeks as number[]).map((v, i) => { const future = new Date(c.week).getTime() + (i + 2) * 7 * 864e5 > Date.now(); const p = c.users ? v / c.users : 0;
                  return <td key={i} className="px-2 py-1.5 text-center"><span className="inline-block w-16 rounded px-1 py-0.5 tabular-nums" style={{ background: future ? undefined : `rgb(111 181 154 / ${0.08 + p * 0.6})` }}>{future ? "·" : fmt.pct(v, c.users, 0)}</span></td>; })}</tr>))}</tbody>
          </table></div> : <Note>No new users in the last 8 weeks.</Note>}
        </Panel></div>
        <Note>A user counts as retained on day N if they signed in, used the product or ran AI on or after that day. Users who signed up too recently are not yet eligible.</Note>
      </>}
    </>
  );
}
