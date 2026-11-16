import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { PageTitle, Panel, DataTable, StatusPill, Breakdown, NoData, Note, fmt } from "@/components/admin/kit";
import { SuspendControl, CreditAdjust } from "@/components/admin/actions";
import { adminPage, adminRead, agentInfo, featureLabel } from "@/lib/server/admin";

export const metadata = { title: "User profile" };

export default async function UserProfile({ params }: { params: Promise<{ id: string }> }) {
  const a = await adminPage("view_people");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await adminRead(a, `user:${id}`, (tx, api) => api.userDetail(tx, id));
  if (!d) notFound();
  const acc = d.account;
  const ws: any[] = d.workspaces ?? [];
  return (
    <>
      <Link href="/admin/users" className="inline-flex w-fit items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"><ArrowLeftIcon className="size-3.5" />All users</Link>
      <PageTitle title={acc.display_name || acc.email} description={<span className="flex flex-wrap items-center gap-2"><span>{acc.email}</span>
        {acc.suspended_at ? <StatusPill status="suspended" /> : <StatusPill status={acc.verified_at ? "active" : "unverified"} />}{acc.is_demo && <StatusPill status="demo" />}{acc.deletion_requested_at && <StatusPill status="deleting" />}</span>}
        actions={a.permissions.has("manage_users") && !acc.is_demo ? <SuspendControl userId={acc.id} email={acc.email} suspended={!!acc.suspended_at} /> : undefined} />

      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-3">
        <Panel title="1. Account">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">
            <dt className="text-muted-foreground">User ID</dt><dd className="truncate font-mono text-xs">{acc.id}</dd>
            <dt className="text-muted-foreground">Registered</dt><dd>{fmt.dateTime(acc.created_at)}</dd>
            <dt className="text-muted-foreground">Email verified</dt><dd>{acc.verified_at ? fmt.date(acc.verified_at) : "No"}</dd>
            <dt className="text-muted-foreground">Sign-in methods</dt><dd>{[...(acc.sign_in_methods ?? []), acc.has_password ? "password" : null].filter(Boolean).join(", ") || "–"}</dd>
            <dt className="text-muted-foreground">Last seen</dt><dd>{fmt.dateTime(acc.last_seen)}</dd>
            <dt className="text-muted-foreground">Active sessions</dt><dd>{fmt.int(acc.active_sessions)}</dd>
            {acc.suspended_at && <><dt className="text-muted-foreground">Suspended</dt><dd className="text-ember">{fmt.dateTime(acc.suspended_at)} · {acc.suspended_reason}</dd></>}
            {acc.deletion_requested_at && <><dt className="text-muted-foreground">Deletion requested</dt><dd>{fmt.date(acc.deletion_requested_at)}</dd></>}
          </dl>
        </Panel>
        <Panel title="6. AI usage" description="All time, by feature" className="lg:col-span-2">
          <Breakdown items={(d.ai_usage ?? []).map((u: any) => [`${featureLabel(u.feature)} · ${fmt.int(u.calls)} calls · ${fmt.usdMicros(u.cost_usd_micros)}`, Number(u.credits)] as [string, number])} format={(n) => `${fmt.int(n)} credits`} empty="No AI usage recorded." />
        </Panel>
      </div>

      <Panel title="2. Workspaces and 3. subscriptions" flush className="overflow-hidden rounded-xl border">
        {ws.length ? <div className="divide-y">{ws.map((w) => (
          <div key={w.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex min-w-0 flex-col gap-1 text-[13px]">
              <span className="font-medium">{w.name} <span className="text-xs font-normal text-muted-foreground">· {w.kind} · {w.role} · {fmt.int(w.members)} {w.members === 1 ? "member" : "members"}</span></span>
              <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">Plan {w.plan ?? "–"}
                {w.subscription ? <><StatusPill status={w.subscription.status} /> {w.subscription.provider} {w.subscription.mode} · renews {fmt.date(w.subscription.next_payment_at ?? w.subscription.period_end)}{w.subscription.cancelled_at ? ` · cancelled ${fmt.date(w.subscription.cancelled_at)}` : ""}</> : "· no paid subscription"}</span>
              <span className="text-xs text-muted-foreground">Credits: {fmt.int(w.balance?.available)} available · {fmt.int(w.balance?.held)} held by running work</span>
            </div>
            {a.permissions.has("adjust_credits") && w.role === "owner" && <CreditAdjust workspaceId={w.id} workspaceName={w.name} available={Number(w.balance?.available ?? 0)} />}
          </div>))}</div> : <NoData>No workspace membership.</NoData>}
      </Panel>

      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border xl:grid-cols-2">
        <Panel title="4. Payments" flush>
          <DataTable rows={d.payments ?? []} minWidth={560} rowKey={(p: any) => p.reference} empty="No payments." columns={[
            { key: "ref", label: "Reference", render: (p: any) => <Link className="font-mono text-xs hover:underline" href={`/admin/payments/${encodeURIComponent(p.reference)}`}>{p.reference}</Link> },
            { key: "item", label: "For", render: (p: any) => `${p.kind} ${p.plan_key ?? p.topup_key ?? ""}` },
            { key: "amt", label: "Amount", align: "right", render: (p: any) => fmt.minor(p.amount_minor, p.currency) },
            { key: "st", label: "Status", render: (p: any) => <span className="flex gap-1"><StatusPill status={p.status} />{p.mode === "test" && <StatusPill status="test" />}</span> },
            { key: "at", label: "Date", render: (p: any) => fmt.date(p.created_at) },
          ]} />
        </Panel>
        <Panel title="5. Credit ledger" description="Latest 100 entries across owned workspaces" flush>
          <DataTable rows={d.ledger ?? []} minWidth={520} rowKey={(l: any, i) => `${l.at}-${i}`} empty="No ledger entries." columns={[
            { key: "at", label: "When", render: (l: any) => <span className="text-muted-foreground">{fmt.dateTime(l.at)}</span> },
            { key: "k", label: "Kind", render: (l: any) => <StatusPill status={l.kind} /> },
            { key: "m", label: "Memo", render: (l: any) => <span className="line-clamp-1">{String(l.memo ?? "").replace(/\b(?:founder|agents|design|growth)\.[a-z_]+\b/g, (k: string) => agentInfo(k).name)}</span> },
            { key: "a", label: "Credits", align: "right", render: (l: any) => <span className={l.amount > 0 ? "text-spruce" : undefined}>{l.amount > 0 ? "+" : ""}{l.amount}</span> },
          ]} />
        </Panel>
        <Panel title="7. Projects" flush>
          <DataTable rows={d.projects ?? []} minWidth={420} rowKey={(p: any) => p.id} empty="No projects." columns={[
            { key: "n", label: "Project", render: (p: any) => p.name },
            { key: "s", label: "Stage", render: (p: any) => <StatusPill status={p.archived ? "archived" : p.stage} /> },
            { key: "c", label: "Created", render: (p: any) => fmt.date(p.created_at) },
          ]} />
        </Panel>
        <Panel title="8. Agent runs" description="Latest 50 started by this user" flush>
          <DataTable rows={d.runs ?? []} minWidth={480} rowKey={(r: any) => r.id} empty="No runs." columns={[
            { key: "a", label: "Specialist", render: (r: any) => <Link className="hover:underline" href={`/admin/ai/runs/${r.id}`}>{agentInfo(r.agent_key).name}</Link> },
            { key: "s", label: "Status", render: (r: any) => <StatusPill status={r.status} /> },
            { key: "c", label: "Credits", align: "right", render: (r: any) => fmt.int(r.credits_consumed) },
            { key: "t", label: "Started", render: (r: any) => fmt.dateTime(r.created_at) },
          ]} />
        </Panel>
      </div>
      <Panel title="9. Account activity and 10. support events" description="Audit trail entries where this user acted or was the target" flush className="overflow-hidden rounded-xl border">
        <DataTable rows={d.events ?? []} minWidth={480} rowKey={(e: any, i) => `${e.at}-${i}`} empty="No recorded events." columns={[
          { key: "at", label: "When", render: (e: any) => fmt.dateTime(e.at) },
          { key: "a", label: "Event", render: (e: any) => <span className="font-mono text-xs">{e.action}</span> },
          { key: "b", label: "By", render: (e: any) => e.actor_kind },
        ]} />
      </Panel>
      <Note>Personal data shown is limited to what support needs. Every view of this page is recorded in the audit log.</Note>
    </>
  );
}
