import type { Metadata } from "next";
import { billing, can, getWorkspace, listAudit, listInvitations, listMembers, ROLE_LABEL } from "@aitherly/core";
import { PROVIDER_LABEL } from "@aitherly/infra";
import { Card, CardHeader, PageHeader, Section, timeAgo } from "@/components/ui";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { WorkspaceName, Members, Invitations, Providers } from "./settings-client";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const w = await wsTx(principal, "app_core", (tx) => getWorkspace(tx));
  const members = await wsTx(principal, "app_core", (tx) => listMembers(tx));
  const invitations = can(principal, "members.invite") ? await wsTx(principal, "app_core", (tx) => listInvitations(tx)) : [];
  const keys = await wsTx(principal, "app_core", (tx) => tx.many("SELECT provider, last4, status, default_model, verified_at FROM core.ai_provider_setting ORDER BY provider"));
  const plan = await wsTx(principal, "app_billing", (tx) => billing.currentPlan(tx));
  const audit = can(principal, "audit.read") ? await wsTx(principal, "app_core", (tx) => listAudit(tx, 40)) : [];
  const names = new Map(members.map((m: any) => [m.user_id, m.display_name]));
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Settings" description={`Workspace ${w.slug} · your role: ${ROLE_LABEL[principal.role]}`} />
      <WorkspaceName ws={ws} name={w.name} canEdit={can(principal, "workspace.update")} />
      <Members ws={ws} me={principal.userId} canManage={can(principal, "members.manage")} members={members.map((m: any) => ({ id: m.user_id, name: m.display_name, email: m.email, title: m.title, role: m.role, since: m.created_at }))} />
      {can(principal, "members.invite") && <Invitations ws={ws} initial={invitations.map((i: any) => ({ id: i.id, email: i.email, role: i.role, created_at: i.created_at }))} />}
      <Providers ws={ws} active={w.settings?.aiProvider ?? "platform"} labels={PROVIDER_LABEL} planAllows={plan.byok} planName={plan.name} canManage={can(principal, "ai.manage")}
        keys={keys.map((k: any) => ({ provider: k.provider, last4: k.last4, status: k.status, model: k.default_model, verified_at: k.verified_at }))} />
      {audit.length > 0 && (
        <Section title="Audit log" description="Insert-only. Every consequential action in this workspace is recorded.">
          <Card>
            <CardHeader title="Recent events" meta="Latest 40" />
            <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
              {audit.map((e: any) => (
                <li key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-2 text-[12.5px]">
                  <span className="mono text-ink">{e.action}</span>
                  <span className="text-muted">{e.actor_kind === "user" ? names.get(e.actor_id) ?? "A former member" : e.actor_kind}</span>
                  {e.target_kind && <span className="caption">{e.target_kind}</span>}
                  <span className="caption ml-auto">{timeAgo(e.at)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      )}
    </div>
  );
}
