import Link from "next/link";
import { PageTitle, Grid, Stat, Panel, DataTable, Breakdown, Note, fmt } from "@/components/admin/kit";
import { RangePicker } from "@/components/admin/range-picker";
import { ExportLink } from "@/components/admin/actions";
import { webPolicyFor } from "@aitherly/infra";
import { adminPage, adminRead, agentInfo, parseRange, sp1, type SearchParams } from "@/lib/server/admin";

const WEB_LABEL = { none: "None", search_only: "Search only", search_and_fetch: "Search and read sources", official_sources_only: "Official sources only" } as const;

export const metadata = { title: "Agent execution" };

export default async function AgentOps({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const a = await adminPage("view");
  const sp = await searchParams; const r = parseRange(sp);
  const d = await adminRead(a, "agent_ops", (tx, api) => api.agents(tx, r));
  const t = d.totals ?? {}; const n = (v: unknown) => Number(v ?? 0);
  const finished = n(t.succeeded) + n(t.failed) + n(t.cancelled);
  const rows = (d.by_agent ?? []).map((x: any) => ({ ...x, info: agentInfo(x.agent_key) }));
  const showTech = sp1(sp.tech) === "1" && a.permissions.has("view_diagnostics");
  return (
    <>
      <PageTitle title="Agent execution" description="What the specialists are doing, how reliably and at what cost. Run inputs and outputs are not shown."
        actions={<><RangePicker current={r.key} />{a.permissions.has("export") && <ExportLink report="agents" params={{ range: r.key, from: sp1(sp.from), to: sp1(sp.to) }} />}</>} />
      <Grid>
        <Stat label="Runs started" value={fmt.int(t.runs)} hint={`${fmt.int(t.queued)} queued · ${fmt.int(t.running)} running`} />
        <Stat label="Success rate" value={fmt.pct(n(t.succeeded), finished)} hint={`${fmt.int(t.succeeded)} succeeded · ${fmt.int(t.failed)} failed · ${fmt.int(t.cancelled)} cancelled`} tone={finished >= 10 && n(t.failed) / finished > 0.2 ? "warn" : undefined} />
        <Stat label="Awaiting people" value={fmt.int(n(t.waiting_approval) + n(t.waiting_input))} hint={`${fmt.int(t.waiting_approval)} approval · ${fmt.int(t.waiting_input)} input`} />
        <Stat label="Avg duration" value={fmt.ms(t.avg_ms)} hint={`Retry rate ${fmt.pct(n(t.retries), n(t.runs))} · queue ${fmt.int(d.queue?.waiting)} waiting`} />
      </Grid>
      <div className="overflow-hidden rounded-xl border"><Panel title="Specialists" flush action={a.permissions.has("view_diagnostics") ? <Link className="text-xs text-muted-foreground underline-offset-4 hover:underline" href={showTech ? "?" : "?tech=1"}>{showTech ? "Hide technical details" : "Technical details"}</Link> : undefined}>
        <DataTable rows={rows} rowKey={(x: any) => x.agent_key} minWidth={showTech ? 1180 : 980} empty="No runs in this period." columns={[
          { key: "n", label: "Specialist", render: (x: any) => <Link href={`/admin/ai/runs?agent=${encodeURIComponent(x.agent_key)}&range=${r.key}`} className="flex flex-col hover:underline underline-offset-4"><span className="font-medium">{x.info.name}</span><span className="line-clamp-1 max-w-[320px] text-xs text-muted-foreground">{x.info.description}</span></Link> },
          { key: "m", label: "Module", render: (x: any) => x.info.module },
          { key: "web", label: "Internet access", render: (x: any) => { const l = webPolicyFor(x.agent_key).accessLevel; return <span className={l === "none" ? "text-muted-foreground" : "text-spruce"}>{WEB_LABEL[l]}</span>; } },
          { key: "r", label: "Runs", align: "right", render: (x: any) => fmt.int(x.runs) },
          { key: "s", label: "Success", align: "right", render: (x: any) => fmt.pct(n(x.succeeded), n(x.succeeded) + n(x.failed) + n(x.cancelled)) },
          { key: "f", label: "Failed", align: "right", render: (x: any) => <span className={n(x.failed) ? "text-ember" : undefined}>{fmt.int(x.failed)}</span> },
          { key: "l", label: "Avg time", align: "right", render: (x: any) => fmt.ms(x.avg_ms) },
          { key: "c", label: "Avg cost", align: "right", render: (x: any) => (n(x.runs) ? fmt.usdMicros(n(x.cost_usd_micros) / n(x.runs), 4) : "–") },
          { key: "cr", label: "Credits", align: "right", render: (x: any) => fmt.int(x.credits) },
          { key: "t", label: "Last run", render: (x: any) => fmt.dateTime(x.last_run) },
          ...(showTech ? [{ key: "k", label: "Registry key", render: (x: any) => <span className="font-mono text-[11px] text-muted-foreground">{x.agent_key}</span> }] : []),
        ]} />
      </Panel></div>
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-3">
        <Panel title="Failure categories"><Breakdown items={(d.errors ?? []).map((x: any) => [x.code, n(x.count)] as [string, number])} empty="No failed runs in this period." /></Panel>
        <Panel title="Runs by plan"><Breakdown items={Object.entries(d.by_plan ?? {}).map(([k, v]) => [k, n(v)] as [string, number])} /></Panel>
        <Panel title="Collaboration">
          <dl className="grid grid-cols-2 gap-y-2 text-[13px]">
            <dt className="text-muted-foreground">Approvals</dt><dd className="text-right tabular-nums">{Object.entries(d.approvals ?? {}).map(([k, v]) => `${v} ${k}`).join(" · ") || "–"}</dd>
            <dt className="text-muted-foreground">Tasks created · done</dt><dd className="text-right tabular-nums">{fmt.int(d.tasks?.created)} · {fmt.int(d.tasks?.done)}</dd>
            <dt className="text-muted-foreground">Hand-offs suggested · accepted</dt><dd className="text-right tabular-nums">{fmt.int(d.handoffs?.suggested)} · {fmt.int(d.handoffs?.accepted)}</dd>
            <dt className="text-muted-foreground">Job queue</dt><dd className="text-right tabular-nums">{fmt.int(d.queue?.waiting)} waiting · {fmt.int(d.queue?.running)} running</dd>
          </dl>
        </Panel>
      </div>
      {showTech && <div className="overflow-hidden rounded-xl border"><Panel title="Deployed registry" description="Restricted technical view" flush>
        <DataTable rows={d.registry ?? []} rowKey={(x: any) => x.key} minWidth={560} columns={[
          { key: "k", label: "Key", render: (x: any) => <span className="font-mono text-xs">{x.key}</span> },
          { key: "n", label: "Name", render: (x: any) => x.display_name },
          { key: "v", label: "Version", align: "right", render: (x: any) => x.version },
          { key: "d", label: "Deployed", render: (x: any) => fmt.dateTime(x.deployed_at) },
        ]} />
      </Panel></div>}
      <Note>Costs are model spend attributed to each run. Credits are what customers were charged.</Note>
    </>
  );
}
