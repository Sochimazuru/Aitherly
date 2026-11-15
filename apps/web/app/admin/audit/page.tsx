import { admin, adminTx } from "@aitherly/core";
import { PageHeader } from "@/components/ui";
import { adminPage } from "@/lib/server/admin";

export default async function AdminAudit() {
  const a = await adminPage();
  const rows = await adminTx(a, "view", "audit", (tx) => admin.audit(tx, 200));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Audit log" description="Admin access and actions, account deletions, cancellations and members joining." />
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-[13px]">
          <thead><tr className="border-b border-line text-left text-[12px] text-muted"><th className="px-4 py-2 font-medium">When</th><th className="px-2 font-medium">Action</th><th className="px-2 font-medium">Actor</th><th className="px-4 font-medium">Target</th></tr></thead>
          <tbody className="divide-y divide-line">{rows.map((r: any, i: number) => (
            <tr key={i}><td className="px-4 py-2 text-muted">{new Date(r.at).toISOString().slice(0, 19).replace("T", " ")}</td><td className="px-2 mono">{r.action}</td><td className="px-2 text-ink-2">{r.actor_kind}{r.actor_id ? ` ${String(r.actor_id).slice(0, 8)}` : ""}</td><td className="px-4 text-ink-2">{r.target_kind ?? ""} {r.target_id ? String(r.target_id).slice(0, 40) : ""}</td></tr>))}</tbody>
        </table>
      </div>
    </div>
  );
}
