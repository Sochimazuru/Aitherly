import { PageTitle, Grid, Stat, Panel, Breakdown, Note, fmt, change } from "@/components/admin/kit";
import { TrendArea } from "@/components/admin/charts";
import { RangePicker } from "@/components/admin/range-picker";
import { adminPage, adminRead, parseRange, type SearchParams } from "@/lib/server/admin";

export const metadata = { title: "Product engagement" };
const EVENT: Record<string, string> = { signup_completed: "Sign-ups completed", onboarding_completed: "Onboarding completed", checkout_started: "Checkouts started", faq_search: "FAQ searches", tour_started: "Product tour started", tour_completed: "Product tour completed", tour_skipped: "Product tour skipped", contact_submitted: "Contact form sent", invitation_accepted: "Invitations accepted" };

export default async function Engagement({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const a = await adminPage("view");
  const r = parseRange(await searchParams);
  const { d, g } = await adminRead(a, "engagement", async (tx, api) => ({ d: await api.exec(tx, r), g: await api.growth(tx, r) }));
  const p = d.period, q = d.previous, s = d.state; const n = (v: unknown) => Number(v ?? 0);
  return (
    <>
      <PageTitle title="Product engagement" description="Signed-in activity from sign-ins, tracked product events and AI runs. Demo accounts are excluded." actions={<RangePicker current={r.key} />} />
      <Grid>
        <Stat label="Daily active users" value={fmt.int(s.dau)} hint={`WAU ${fmt.int(s.wau)} · MAU ${fmt.int(s.mau)}`} />
        <Stat label="Active in period" value={fmt.int(p.active_users)} delta={change(n(p.active_users), n(q.active_users))} hint={`${fmt.int(p.returning_users)} returning`} />
        <Stat label="Stickiness (DAU / MAU)" value={fmt.pct(n(s.dau), n(s.mau))} />
        <Stat label="Sessions started" value={fmt.int(g.engagement?.sessions_started)} hint={`${fmt.int(p.repeat_users)} users ran AI on 2+ days`} />
      </Grid>
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-3">
        <Panel title="Daily activity" className="lg:col-span-2">{(d.series ?? []).length ? <TrendArea data={d.series} days={r.days} series={[{ key: "runs", label: "AI runs" }, { key: "signups", label: "Sign-ups" }]} /> : <Note>No activity.</Note>}</Panel>
        <Panel title="Feature engagement" description="Runs by product area">
          <Breakdown items={[["Founder Intelligence", n(p.founder_runs)], ["Design Studio", n(p.design_runs)], ["AI Agents", n(p.agent_runs)], ["Growth", n(p.growth_runs)]]} />
        </Panel>
        <Panel title="Tracked product events" className="lg:col-span-3">
          <Breakdown items={Object.entries(g.engagement?.events ?? {}).map(([k, v]) => [EVENT[k] ?? k, n(v)] as [string, number]).sort((x, y) => y[1] - x[1])} empty="No tracked events in this period." />
        </Panel>
      </div>
      <Note>Events are first-party and cookie-free: no IP addresses or device identifiers are stored. Per-session duration is not tracked.</Note>
    </>
  );
}
