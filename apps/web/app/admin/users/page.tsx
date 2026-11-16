import Link from "next/link";
import { PageTitle, Panel, DataTable, Pager, StatusPill, fmt, withParams } from "@/components/admin/kit";
import { RangePicker } from "@/components/admin/range-picker";
import { ExportLink } from "@/components/admin/actions";
import { adminPage, adminRead, pageParams, parseRange, sp1, type SearchParams } from "@/lib/server/admin";

export const metadata = { title: "Users and customers" };
const STATUSES = [["", "All"], ["active", "Active"], ["unverified", "Unverified"], ["suspended", "Suspended"], ["deleting", "Deletion requested"], ["demo", "Demo"]] as const;
const SORTS = [["", "Newest"], ["last_seen", "Last seen"], ["runs", "Most runs"], ["credits", "Most credits"], ["email", "Email"]] as const;

export default async function Users({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const a = await adminPage("view_people");
  const sp = await searchParams;
  const allTime = !sp1(sp.range) && !sp1(sp.from);
  const r = parseRange(sp);
  const q = sp1(sp.q).slice(0, 100), status = sp1(sp.status), plan = sp1(sp.plan), sort = sp1(sp.sort);
  const { page, limit, offset } = pageParams(sp, 50);
  const rows = await adminRead(a, "users", (tx, api) => api.userList(tx, { q, status, plan, from: allTime ? null : r.from, to: allTime ? null : r.to, sort, limit, offset }));
  const total = Number(rows[0]?.total ?? 0);
  return (
    <>
      <PageTitle title="Users and customers" description="Every account with plan, balance and activity. Workspace content, passwords and tokens are never shown here."
        actions={<>{a.permissions.has("export") && <ExportLink report="users" params={{ q, status, plan, range: allTime ? "12m" : r.key, from: sp1(sp.from), to: sp1(sp.to) }} />}</>} />
      <form className="flex flex-wrap items-center gap-2" method="get">
        <input name="q" defaultValue={q} placeholder="Search name, email or user ID" aria-label="Search users" className="h-8 w-64 rounded-md border bg-background px-2.5 text-xs" />
        <select name="status" defaultValue={status} aria-label="Status" className="h-8 rounded-md border bg-background px-2 text-xs">{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <input name="plan" defaultValue={plan} placeholder="Plan" aria-label="Plan" className="h-8 w-28 rounded-md border bg-background px-2.5 text-xs" />
        <select name="sort" defaultValue={sort} aria-label="Sort" className="h-8 rounded-md border bg-background px-2 text-xs">{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        {!allTime && <input type="hidden" name="range" value={sp1(sp.range)} />}
        <button type="submit" className="h-8 rounded-md border px-3 text-xs hover:bg-secondary">Apply</button>
        {(q || status || plan || sort) && <Link href="/admin/users" className="text-xs text-muted-foreground underline-offset-4 hover:underline">Clear</Link>}
      </form>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>Registered:</span>
        <Link href={withParams("/admin/users", sp, { range: null, from: null, to: null, page: null })} className={allTime ? "text-foreground underline underline-offset-4" : "hover:text-foreground"}>All time</Link>
        <RangePicker current={allTime ? "" : r.key} />
      </div>
      <div className="overflow-hidden rounded-xl border">
        <Panel flush>
          <DataTable rows={rows} rowKey={(u) => String(u.id)} minWidth={980} columns={[
            { key: "user", label: "User", render: (u) => <Link href={`/admin/users/${u.id}`} className="flex flex-col hover:underline underline-offset-4"><span className="font-medium">{u.display_name || "No name"}</span><span className="text-xs text-muted-foreground">{u.email}</span></Link> },
            { key: "joined", label: "Registered", render: (u) => fmt.date(u.created_at as string) },
            { key: "status", label: "Status", render: (u) => <div className="flex flex-wrap gap-1">{u.suspended ? <StatusPill status="suspended" /> : u.deletion_requested ? <StatusPill status="deleting" /> : <StatusPill status={u.verified ? "active" : "unverified"} />}{u.is_demo && <StatusPill status="demo" />}</div> },
            { key: "plan", label: "Plan", render: (u) => (u.plans as string) ?? "–" },
            { key: "ws", label: "Workspaces", align: "right", render: (u) => fmt.int(u.workspaces as number) },
            { key: "credits", label: "Credits", align: "right", render: (u) => fmt.int(u.credits_available as number) },
            { key: "runs", label: "AI runs", align: "right", render: (u) => fmt.int(u.runs_total as number) },
            { key: "pay", label: "Last payment", render: (u) => (u.last_payment_status ? <StatusPill status={u.last_payment_status as string} /> : <span className="text-muted-foreground">–</span>) },
            { key: "seen", label: "Last seen", render: (u) => <span className="text-muted-foreground">{fmt.dateTime(u.last_seen as string)}</span> },
          ]} />
          <Pager page={page} total={total} size={limit} href={(p) => withParams("/admin/users", sp, { page: p })} />
        </Panel>
      </div>
    </>
  );
}
