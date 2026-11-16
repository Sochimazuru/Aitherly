import Link from "next/link";
import { PageTitle, Panel, DataTable, StatusPill, Pager, fmt, withParams } from "@/components/admin/kit";
import { RangePicker } from "@/components/admin/range-picker";
import { adminPage, adminRead, agentInfo, pageParams, parseRange, sp1, type SearchParams } from "@/lib/server/admin";

export const metadata = { title: "Workflow monitoring" };
const STATUSES = [["", "All"], ["running", "Running"], ["queued", "Queued"], ["waiting_approval", "Awaiting approval"], ["waiting_input", "Awaiting input"], ["succeeded", "Succeeded"], ["failed", "Failed"], ["cancelled", "Cancelled"]] as const;

export default async function Runs({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const a = await adminPage("view");
  const sp = await searchParams; const r = parseRange(sp);
  const status = sp1(sp.status), agent = sp1(sp.agent);
  const { page, limit, offset } = pageParams(sp, 50);
  const rows = await adminRead(a, "runs", (tx, api) => api.runList(tx, r, { status, agent, limit, offset }));
  return (
    <>
      <PageTitle title="Workflow monitoring" description={agent ? `Runs of ${agentInfo(agent).name}.` : "Every agent run with status, duration and cost. Open a run for its timeline."} actions={<RangePicker current={r.key} />} />
      <div className="flex flex-wrap gap-1.5">{STATUSES.map(([v, l]) => <Link key={v} href={withParams("/admin/ai/runs", sp, { status: v || null, page: null })} className={status === v ? "rounded-full border border-spruce/40 bg-spruce/10 px-3 py-1 text-xs text-spruce" : "rounded-full border px-3 py-1 text-xs text-muted-foreground hover:text-foreground"}>{l}</Link>)}
        {agent && <Link href={withParams("/admin/ai/runs", sp, { agent: null, page: null })} className="rounded-full border px-3 py-1 text-xs text-muted-foreground hover:text-foreground">All specialists ✕</Link>}</div>
      <div className="overflow-hidden rounded-xl border"><Panel flush>
        <DataTable rows={rows} rowKey={(x: any) => x.id} minWidth={980} columns={[
          { key: "a", label: "Specialist", render: (x: any) => <Link href={`/admin/ai/runs/${x.id}`} className="font-medium hover:underline underline-offset-4">{agentInfo(x.agent_key).name}</Link> },
          { key: "s", label: "Status", render: (x: any) => <span className="flex flex-wrap items-center gap-1"><StatusPill status={x.status} />{x.attempt > 1 && <span className="text-xs text-muted-foreground">attempt {x.attempt}</span>}</span> },
          { key: "w", label: "Workspace", render: (x: any) => <span className="flex flex-col"><span>{x.workspace_name ?? "–"}</span><span className="text-xs text-muted-foreground">{x.started_by_email ?? "system"}</span></span> },
          { key: "e", label: "Error", render: (x: any) => (x.error_code ? <span className="text-xs text-ember">{x.error_code}</span> : <span className="text-muted-foreground">–</span>) },
          { key: "c", label: "Credits", align: "right", render: (x: any) => fmt.int(x.credits_consumed) },
          { key: "d", label: "Duration", align: "right", render: (x: any) => fmt.ms(x.duration_ms) },
          { key: "t", label: "Started", render: (x: any) => fmt.dateTime(x.created_at) },
        ]} />
        <Pager page={page} total={Number(rows[0]?.total ?? 0)} size={limit} href={(p) => withParams("/admin/ai/runs", sp, { page: p })} />
      </Panel></div>
    </>
  );
}
