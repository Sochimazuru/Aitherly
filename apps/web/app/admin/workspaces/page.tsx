import { admin, adminTx } from "@aitherly/core";
import { PageHeader } from "@/components/ui";
import { adminPage } from "@/lib/server/admin";

export default async function AdminWorkspaces() {
  const a = await adminPage();
  const rows = await adminTx(a, "view", "workspaces", (tx) => admin.workspaces(tx, 200));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Workspaces" description="Plan, members, ventures, credits and AI cost in the last 30 days." />
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[820px] text-[13px]">
          <thead><tr className="border-b border-line text-left text-[12px] text-muted"><th className="px-4 py-2 font-medium">Workspace</th><th className="px-2 font-medium">Plan</th><th className="px-2 font-medium">Subscription</th><th className="px-2 text-right font-medium">Members</th><th className="px-2 text-right font-medium">Ventures</th><th className="px-2 text-right font-medium">Credits 30d</th><th className="px-4 text-right font-medium">AI cost 30d</th></tr></thead>
          <tbody className="divide-y divide-line">{rows.map((w: any) => (
            <tr key={w.id}><td className="px-4 py-2"><div className="text-ink">{w.name}</div><div className="caption">{w.slug} · {new Date(w.created_at).toISOString().slice(0, 10)}</div></td><td className="px-2">{w.plan}</td><td className="px-2 text-muted">{w.subscription ?? "–"}</td>
              <td className="px-2 text-right mono">{w.members}</td><td className="px-2 text-right mono">{w.ventures}</td><td className="px-2 text-right mono">{w.credits_30d}</td><td className="px-4 text-right mono">${(Number(w.ai_cost_usd_micros_30d) / 1e6).toFixed(2)}</td></tr>))}</tbody>
        </table>
      </div>
    </div>
  );
}
