import { notFound } from "next/navigation";
import { PageTitle, Grid, Stat, Panel, Breakdown, Note, fmt } from "@/components/admin/kit";
import { RangePicker } from "@/components/admin/range-picker";
import { adminPage, adminRead, agentInfo, parseRange, type SearchParams } from "@/lib/server/admin";

const TITLES = { founder: "Founder Intelligence", design: "Design Studio", agents: "AI Agents", growth: "Growth" } as const;
type Mod = keyof typeof TITLES;
export async function generateMetadata({ params }: { params: Promise<{ module: string }> }) { const m = (await params).module as Mod; return { title: TITLES[m] ?? "Product" }; }

const ANALYSIS: Record<string, string> = { market: "Market analysis", customer: "Customer insights", competitors: "Competitor research", pricing: "Pricing analysis", strategy: "Strategy" };

export default async function ProductModule({ params, searchParams }: { params: Promise<{ module: string }>; searchParams: Promise<SearchParams> }) {
  const mod = (await params).module as Mod;
  if (!(mod in TITLES)) notFound();
  const a = await adminPage("view");
  const r = parseRange(await searchParams);
  const m = await adminRead(a, `product:${mod}`, (tx, api) => api.modules(tx, r));
  const x = m[mod]; const n = (v: unknown) => Number(v ?? 0);
  return (
    <>
      <PageTitle title={TITLES[mod]} description={`Adoption and usage, ${r.label.toLowerCase()}. Counts only: no customer content is read.`} actions={<RangePicker current={r.key} />} />
      {mod === "founder" && <>
        <Grid>
          <Stat label="Projects created" value={fmt.int(x.projects)} hint={`${fmt.int(x.projects_total)} in total`} />
          <Stat label="Validations completed" value={fmt.int(x.validations_completed)} />
          <Stat label="Advisory board reviews" value={fmt.int(x.board_reviews)} hint={`${fmt.int(x.buyer_panels)} buyer panels run`} />
          <Stat label="Business plans" value={fmt.int(x.plans)} hint={`${fmt.int(x.returning_workspaces)} workspaces came back on 2+ days`} />
        </Grid>
        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-2">
          <Panel title="Runs by specialist"><Breakdown items={Object.entries(x.runs_by_agent ?? {}).map(([k, v]) => [agentInfo(k).name, n(v)] as [string, number]).sort((p, q) => q[1] - p[1])} /></Panel>
          <Panel title="Saved outputs">
            <Breakdown items={([...Object.entries(x.analyses ?? {}).map(([k, v]) => [ANALYSIS[k] ?? k, n(v)]), ["Competitors mapped", n(x.competitors)], ["Numbers versions", n(x.numbers_versions)], ["Buyer panels (pricing studies)", n(x.buyer_panels)]] as [string, number][]).filter(([, v]) => v > 0)} empty="No saved outputs in this period." />
          </Panel>
        </div>
      </>}
      {mod === "design" && <>
        <Grid>
          <Stat label="Design spaces" value={fmt.int(x.spaces)} />
          <Stat label="Screens created" value={fmt.int(x.screens)} hint={`${fmt.int(x.runs)} generation runs`} />
          <Stat label="Visual edits" value={fmt.int(x.edits)} hint={`${fmt.int(x.returning_users)} people edited on 2+ days`} />
          <Stat label="Failed generations" value={fmt.int(x.failed_runs)} tone={n(x.failed_runs) > 0 ? "warn" : undefined} hint={`${fmt.int(x.exports)} exports · ${fmt.int(x.design_systems_updated)} design systems updated`} />
        </Grid>
        <div className="overflow-hidden rounded-xl border"><Panel title="Screen versions by source"><Breakdown items={Object.entries(x.versions_by_source ?? {}).map(([k, v]) => [k, n(v)] as [string, number])} empty="No screen versions in this period." /></Panel></div>
      </>}
      {mod === "agents" && <>
        <Grid>
          <Stat label="Agent launches" value={fmt.int(x.launches)} hint={`${fmt.int(x.teams)} teams set up`} />
          <Stat label="Tasks created" value={fmt.int(x.tasks_created)} hint={`${fmt.int(x.tasks_done)} completed`} />
          <Stat label="Approvals decided" value={fmt.int(x.approvals_decided)} />
          <Stat label="Hand-offs" value={fmt.int(x.handoffs)} hint={`${fmt.int(x.handoffs_accepted)} accepted · ${fmt.int(x.repeat_users)} repeat users`} />
        </Grid>
        <div className="overflow-hidden rounded-xl border"><Panel title="Most used specialists" description="All modules"><Breakdown items={(x.top_agents ?? []).map((t: any) => [agentInfo(t.agent_key).name, n(t.runs)] as [string, number])} /></Panel></div>
      </>}
      {mod === "growth" && <>
        <Grid>
          <Stat label="Landing pages" value={fmt.int(x.landing_pages)} hint={`${fmt.int(x.published_artifacts)} published or updated`} />
          <Stat label="Waitlist sign-ups" value={fmt.int(x.waitlist_signups)} hint={`${fmt.int(x.form_submissions)} form submissions`} />
          <Stat label="Outreach drafts" value={fmt.int(x.outreach_drafts)} />
          <Stat label="Drafts marked as sent" value={fmt.int(x.outreach_marked_sent)} hint="Founders send outreach themselves" />
        </Grid>
        <Note>Growth covers landing pages, waitlists and outreach drafts. Aitherly does not scrape leads or send outreach automatically, so there is nothing else to report here.</Note>
      </>}
    </>
  );
}
