import Link from "next/link";
import { PageTitle, Panel, DataTable, Pager, Note, fmt, withParams } from "@/components/admin/kit";
import { RangePicker } from "@/components/admin/range-picker";
import { ExportLink } from "@/components/admin/actions";
import { adminPage, adminRead, pageParams, parseRange, sp1, type SearchParams } from "@/lib/server/admin";

export const metadata = { title: "Audit log" };
const QUICK = [["", "Everything"], ["admin.", "Admin activity"], ["admin.access_denied", "Denied admin access"], ["auth.", "Sign-in and account"], ["billing.", "Billing"], ["member.", "Team"]] as const;

export default async function Audit({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const a = await adminPage("view");
  const sp = await searchParams; const allTime = !sp1(sp.range) && !sp1(sp.from); const r = parseRange(sp);
  const action = sp1(sp.action).slice(0, 60), actor = sp1(sp.actor).slice(0, 100);
  const { page, limit, offset } = pageParams(sp, 100);
  const rows = await adminRead(a, "audit", (tx, api) => api.auditSearch(tx, { action, actor, from: allTime ? null : r.from, to: allTime ? null : r.to, limit, offset }));
  return (
    <>
      <PageTitle title="Audit log" description="Append-only record of sensitive events: admin views and actions, exports, sign-ins, billing and team changes. Entries cannot be edited or deleted from here."
        actions={<>{!allTime && <RangePicker current={r.key} />}{a.permissions.has("export") && <ExportLink report="audit" params={{ action, actor, range: allTime ? "12m" : r.key }} />}</>} />
      <div className="flex flex-wrap gap-1.5">{QUICK.map(([v, l]) => <Link key={v} href={withParams("/admin/audit", sp, { action: v || null, page: null })} className={action === v ? "rounded-full border border-spruce/40 bg-spruce/10 px-3 py-1 text-xs text-spruce" : "rounded-full border px-3 py-1 text-xs text-muted-foreground hover:text-foreground"}>{l}</Link>)}
        {allTime && <Link href={withParams("/admin/audit", sp, { range: "7d" })} className="rounded-full border px-3 py-1 text-xs text-muted-foreground hover:text-foreground">Filter by date</Link>}</div>
      <form method="get" className="flex flex-wrap items-center gap-2">
        <input name="actor" defaultValue={actor} placeholder="Actor email or ID" aria-label="Actor" className="h-8 w-56 rounded-md border bg-background px-2.5 text-xs" />
        <input name="action" defaultValue={action} placeholder="Action starts with…" aria-label="Action" className="h-8 w-48 rounded-md border bg-background px-2.5 text-xs" />
        <button type="submit" className="h-8 rounded-md border px-3 text-xs hover:bg-secondary">Filter</button>
      </form>
      <div className="overflow-hidden rounded-xl border"><Panel flush>
        <DataTable rows={rows} rowKey={(e: any) => String(e.id)} minWidth={980} columns={[
          { key: "t", label: "When", render: (e: any) => <span className="whitespace-nowrap text-muted-foreground">{fmt.dateTime(e.at)}</span> },
          { key: "a", label: "Action", render: (e: any) => <span className={e.action === "admin.access_denied" ? "font-mono text-xs text-ember" : "font-mono text-xs"}>{e.action}</span> },
          { key: "b", label: "Actor", render: (e: any) => e.actor_email ?? `${e.actor_kind}${e.actor_id ? ` · ${String(e.actor_id).slice(0, 8)}` : ""}` },
          { key: "g", label: "Target", render: (e: any) => <span className="text-xs text-muted-foreground">{e.target_kind ?? "–"}{e.target_id ? ` · ${String(e.target_id).slice(0, 40)}` : ""}</span> },
          { key: "d", label: "Context", render: (e: any) => (e.data ? <span className="line-clamp-2 font-mono text-[11px] text-muted-foreground">{JSON.stringify(e.data)}</span> : "–") },
        ]} />
        <Pager page={page} total={Number(rows[0]?.total ?? 0)} size={limit} href={(p) => withParams("/admin/audit", sp, { page: p })} />
      </Panel></div>
      <Note>Context is shown for admin events only. Workspace activity details stay private to each workspace.</Note>
    </>
  );
}
