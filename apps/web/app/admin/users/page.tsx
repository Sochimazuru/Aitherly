import { admin, adminTx } from "@aitherly/core";
import { Badge, PageHeader, buttonClass } from "@/components/ui";
import { adminPage } from "@/lib/server/admin";

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const a = await adminPage();
  const { q = "", page = "0" } = await searchParams;
  const off = Math.max(0, Number(page) || 0) * 50;
  const rows = await adminTx(a, "view", "users", (tx) => admin.users(tx, q.slice(0, 100), 50, off));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Users" description="Accounts, verification, plans and last activity. Workspace content is not shown here." />
      <form className="flex gap-2"><input name="q" defaultValue={q} placeholder="Search by email or name" className="h-9 max-w-sm flex-1 rounded-lg border border-line bg-surface px-3 text-[13px] text-ink outline-none focus:border-line-strong" aria-label="Search users" /><button className={buttonClass("secondary", "md")} type="submit">Search</button></form>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[860px] text-[13px]">
          <thead><tr className="border-b border-line text-left text-[12px] text-muted"><th className="px-4 py-2 font-medium">User</th><th className="px-2 font-medium">Joined</th><th className="px-2 font-medium">Status</th><th className="px-2 font-medium">Plans</th><th className="px-2 text-right font-medium">Workspaces</th><th className="px-2 font-medium">Tour</th><th className="px-4 font-medium">Last seen</th></tr></thead>
          <tbody className="divide-y divide-line">{rows.map((u: any) => (
            <tr key={u.id}><td className="px-4 py-2"><div className="text-ink">{u.display_name}</div><div className="caption">{u.email}</div></td><td className="px-2 text-muted">{new Date(u.created_at).toISOString().slice(0, 10)}</td>
              <td className="px-2"><div className="flex flex-wrap gap-1">{u.verified ? <Badge tone="spruce">verified</Badge> : <Badge tone="amber">unverified</Badge>}{u.is_demo && <Badge>demo</Badge>}{u.deletion_requested && <Badge tone="ember">deleting</Badge>}</div></td>
              <td className="px-2 text-ink-2">{u.plans ?? "–"}</td><td className="px-2 text-right mono">{u.workspaces}</td><td className="px-2 text-muted">{u.tour_status}</td><td className="px-4 text-muted">{u.last_seen ? new Date(u.last_seen).toISOString().slice(0, 16).replace("T", " ") : "–"}</td></tr>))}</tbody>
        </table>
      </div>
      <div className="flex gap-3 text-[13px]">{off > 0 && <a className="underline" href={`?q=${encodeURIComponent(q)}&page=${Number(page) - 1}`}>Previous</a>}{rows.length === 50 && <a className="underline" href={`?q=${encodeURIComponent(q)}&page=${Number(page) + 1}`}>Next</a>}</div>
    </div>
  );
}
