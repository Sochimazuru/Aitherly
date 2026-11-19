import type { Metadata } from "next";
import Link from "next/link";
import { can } from "@aitherly/core";
import { blueprint } from "@aitherly/module-blueprint";
import { Card, EmptyState, KeyValue, PageHeader, Section } from "@/components/ui";
import { NewCollection } from "@/components/blueprint/collections";
import { intro } from "@/lib/sections";
import { requireWorkspace, wsTx } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Cohort dashboard" };
export const dynamic = "force-dynamic";

export default async function Academy({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const a = await wsTx(principal, "app_blueprint", (tx) => blueprint.academy(tx));
  if (!a.settings) return (
    <div className="flex flex-col gap-6"><PageHeader {...intro("bpAcademy")} />
      <EmptyState title="This workspace has no academy seats yet" description="Academy seats come with a cohort dashboard, curriculum collections and instructor seats." action={<Link href="/contact?topic=academy" className="text-[13px] font-medium text-spruce underline underline-offset-4">Talk to us</Link>} /></div>);
  const used = a.usage.reduce((s, u) => s + Number(u.blueprints), 0);
  return (
    <div className="flex flex-col gap-8">
      <PageHeader {...intro("bpAcademy")} actions={can(principal, "members.invite") && <Link href="/dashboard/settings#members" className="text-[13px] font-medium text-spruce underline underline-offset-4">Invite students</Link>} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="p-4"><KeyValue label="Seats" value={`${a.usage.length} of ${a.settings.seat_limit}`} hint="Members of this workspace" /></Card>
        <Card className="p-4"><KeyValue label="Blueprints this month" value={used} hint={`${a.settings.monthly_seat_cap} per seat per month`} /></Card>
        <Card className="p-4"><KeyValue label="Collections" value={a.collections.length} hint="Curriculum for your cohort" /></Card>
      </div>
      <Section title="Cohort usage this month">
        <div className="card overflow-x-auto"><table className="w-full min-w-[520px] text-[13px]" data-testid="cohort-table">
          <thead><tr className="border-b border-line text-left text-[12px] text-muted"><th className="px-4 py-2 font-medium">Member</th><th className="px-2 font-medium">Role</th><th className="px-2 text-right font-medium">Blueprints</th><th className="px-4 text-right font-medium">Breakdowns</th></tr></thead>
          <tbody className="divide-y divide-line">{a.usage.map((u) => <tr key={u.user_id}><td className="px-4 py-2"><span className="text-ink">{u.name}</span><div className="caption">{u.email}</div></td><td className="px-2 capitalize">{u.role}</td>
            <td className="px-2 text-right mono">{Number(u.blueprints)} / {a.settings!.monthly_seat_cap}</td><td className="px-4 text-right mono">{u.breakdowns}</td></tr>)}</tbody></table></div>
      </Section>
      <Section title="Curriculum collections" description="Group library blueprints and your own into lessons for the cohort." actions={can(principal, "workspace.update") && <NewCollection ws={ws} />}>
        {a.collections.length ? <ul className="card divide-y divide-line">{a.collections.map((c) => <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3"><span className="flex flex-col"><span className="title-card">{c.name}</span><span className="caption">{c.description}</span></span><span className="caption">{c.items} item{c.items === "1" ? "" : "s"}</span></li>)}</ul>
          : <p className="caption">No collections yet.</p>}
      </Section>
      <p className="caption">Need more seats or pooled credits? <Link href="/contact?topic=academy" className="underline underline-offset-4">Talk to us</Link> — bulk credits from ₦1,300/credit (1,000+).</p>
    </div>
  );
}
