import type { Metadata } from "next";
import Link from "next/link";
import { billing, can, getWorkspace, listAudit, listInvitations, listMembers, listUserWorkspaces, notificationPreferences, POLICY, ROLE_LABEL, SESSION_TTL_DAYS } from "@aitherly/core";
import { PROVIDER_LABEL } from "@aitherly/infra";
import { Badge, Card, CardHeader, Credits, KeyValue, Meter, PageHeader, Section, timeAgo } from "@/components/ui";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { ProfileForm } from "../profile/profile-form";
import { NotificationPrefs } from "./notification-prefs";
import { WorkspaceName, Members, Invitations, Providers } from "./settings-client";
import { serviceFacts, paymentsBadge } from "@/lib/server/site-facts";
import { ReplayTourButton } from "@/components/shell/replay-tour-button";

export const metadata: Metadata = { title: "Settings" };

const SECTIONS = [
  ["general", "General"], ["profile", "Profile"], ["workspace", "Workspace"], ["team", "Team and permissions"], ["notifications", "Notifications"],
  ["usage", "Usage and plan"], ["ai", "AI provider configuration"], ["security", "Security"], ["help", "Help"], ["integrations", "Integrations"],
] as const;

function integrations() {
  const f = serviceFacts();
  return [
    { name: "AI models", on: f.aiLive, body: f.aiLive ? "Models reached through OpenRouter (zero data retention) power every AI task. Add your own OpenRouter key under AI provider configuration." : "Offline test responders answer AI tasks in this environment." },
    { name: "Account email", on: f.emailLive, body: f.emailLive ? "Verification, password reset, invitations and security emails are delivered by Resend." : "Account emails are captured locally in this environment." },
    { name: "Payments", on: f.payments !== "simulated", body: f.payments === "live" ? "Plans and top-ups are paid through Paystack." : f.payments === "test" ? "Paystack in test mode: no real card is charged." : "Checkout is simulated in this environment." },
    { name: "Sign in with Google and GitHub", on: f.oauth.google || f.oauth.github, body: [f.oauth.google && "Google", f.oauth.github && "GitHub"].filter(Boolean).join(" and ") ? `${[f.oauth.google && "Google", f.oauth.github && "GitHub"].filter(Boolean).join(" and ")} sign-in is available. Connect methods in Security.` : "Provider sign-in is not configured in this environment." },
    { name: "Published pages", on: true, body: `Landing pages are served at ${f.siteHost}. Custom domains are not supported yet.` },
  ];
}

const ACTION_GROUPS: { label: string; actions: string[] }[] = [
  { label: "View the workspace", actions: ["workspace.read"] },
  { label: "Create and run work", actions: ["run.start"] },
  { label: "Approve agent actions", actions: ["approval.decide"] },
  { label: "Invite and manage members", actions: ["members.invite", "members.manage"] },
  { label: "Manage AI keys", actions: ["ai.manage"] },
  { label: "Billing and plan", actions: ["billing.manage"] },
];

export default async function Settings({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal, user } = await requireWorkspace(ws);
  const d = await wsTx(principal, "app_core", async (tx) => ({
    w: await getWorkspace(tx),
    members: await listMembers(tx),
    invitations: can(principal, "members.invite") ? await listInvitations(tx) : [],
    keys: await tx.many("SELECT provider, last4, status, default_model, verified_at FROM core.ai_provider_setting ORDER BY provider"),
    audit: can(principal, "audit.read") ? await listAudit(tx, 40) : [],
    prefs: await notificationPreferences(tx, principal.userId),
  }));
  const b = await wsTx(principal, "app_billing", async (tx) => ({ plan: await billing.currentPlan(tx), bal: await billing.balance(tx) }));
  const workspaces = await listUserWorkspaces(user.user_id);
  const { w, members } = d;
  const names = new Map(members.map((m: any) => [m.user_id, m.display_name]));
  const roles = ["owner", "admin", "member", "viewer"] as const;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" description={`${w.name} · your role: ${ROLE_LABEL[principal.role]}`} />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="-mx-1 flex gap-1 overflow-x-auto px-1 lg:sticky lg:top-6 lg:flex-col lg:self-start lg:overflow-visible">
          {SECTIONS.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="shrink-0 rounded-lg px-3 py-1.5 text-[13px] text-muted transition-colors hover:bg-surface-2 hover:text-ink">{label}</a>
          ))}
        </nav>

        <div className="flex min-w-0 flex-col gap-10">
          <div id="general" className="scroll-mt-6">
            <Section title="General" description="The basics of this workspace.">
              <Card className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-3">
                <KeyValue label="Workspace" value={w.name} />
                <KeyValue label="Address" value={<span className="mono">{w.slug}</span>} hint="Used in links and the local site host" />
                <KeyValue label="Your role" value={ROLE_LABEL[principal.role]} />
              </Card>
            </Section>
          </div>

          <div id="profile" className="scroll-mt-6">
            <Section title="Profile" description={user.is_demo ? "This is a demo account. A real identity provider will replace demo sign-in later." : "How you appear to your team."}>
              <ProfileForm name={user.display_name} title={user.title ?? ""} email={user.email} />
            </Section>
          </div>

          <div id="workspace" className="flex scroll-mt-6 flex-col gap-4">
            <WorkspaceName ws={ws} name={w.name} canEdit={can(principal, "workspace.update")} />
            <Card>
              <CardHeader title="Your workspaces" meta="Switching keeps you signed in" />
              <ul className="divide-y divide-line">
                {workspaces.map((x) => (
                  <li key={x.workspace_id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                    <span className="flex items-center gap-2">{x.name}{x.slug === w.slug && <Badge tone="spruce">Current</Badge>}</span>
                    <span className="flex items-center gap-3"><span className="caption">{ROLE_LABEL[x.role]} · {x.plan_key}</span>
                      {x.slug !== w.slug && <a href={`/api/v1/workspaces/select?slug=${encodeURIComponent(x.slug)}&next=/app`} className="font-medium text-ink underline-offset-4 hover:underline">Switch</a>}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <div id="team" className="flex scroll-mt-6 flex-col gap-4">
            <Members ws={ws} me={principal.userId} canManage={can(principal, "members.manage")} members={members.map((m: any) => ({ id: m.user_id, name: m.display_name, email: m.email, title: m.title, role: m.role, since: m.created_at }))} />
            {can(principal, "members.invite") && <Invitations ws={ws} emailLive={serviceFacts().emailLive} initial={d.invitations.map((i: any) => ({ id: i.id, email: i.email, role: i.role, created_at: i.created_at }))} />}
            <Card className="overflow-x-auto">
              <CardHeader title="What each role can do" meta="Enforced on the server and in the database" />
              <table className="w-full min-w-[520px] text-[13px]">
                <thead><tr className="text-left text-[12px] text-faint"><th scope="col" className="px-4 py-2 font-medium">Permission</th>{roles.map((r) => <th key={r} scope="col" className="px-3 py-2 text-center font-medium">{ROLE_LABEL[r]}</th>)}</tr></thead>
                <tbody className="divide-y divide-line">
                  {ACTION_GROUPS.map((g) => (
                    <tr key={g.label}><th scope="row" className="px-4 py-2.5 text-left font-normal text-ink-2">{g.label}</th>
                      {roles.map((r) => { const ok = g.actions.every((a) => (POLICY[r] as ReadonlySet<string>).has(a)); return <td key={r} className="px-3 py-2.5 text-center">{ok ? <span className="text-spruce" aria-label="Allowed">●</span> : <span className="text-faint" aria-label="Not allowed">–</span>}</td>; })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>

          <div id="notifications" className="scroll-mt-6">
            <Section title="Notifications" description="Choose what reaches your notification centre. In-app and email preferences are separate.">
              <NotificationPrefs ws={ws} initial={d.prefs} />
            </Section>
          </div>

          <div id="usage" className="scroll-mt-6">
            <Section title="Usage and plan" description={paymentsBadge() ?? "Your plan, credit balance and recent usage."}>
              <Card className="flex flex-col gap-4 p-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <KeyValue label="Plan" value={b.plan.name} hint={`${b.plan.monthly_credits} credits each month`} />
                  <KeyValue label="Available" value={<Credits value={b.bal.available} />} hint={`${b.bal.held} held by running work`} />
                  <KeyValue label="Bring your own key" value={b.plan.byok ? "Included" : "Not on this plan"} />
                </div>
                <Meter value={Math.min(b.bal.available, b.plan.monthly_credits)} max={Math.max(b.plan.monthly_credits, 1)} label="Credits available against the monthly allowance" />
                <Link href="/app/billing" className="self-start text-[13px] font-medium text-ink underline underline-offset-4">Open usage and billing</Link>
              </Card>
            </Section>
          </div>

          <div id="ai" className="scroll-mt-6">
            <Providers ws={ws} aiLive={serviceFacts().aiLive} active={w.settings?.aiProvider ?? "platform"} labels={PROVIDER_LABEL} planAllows={b.plan.byok} planName={b.plan.name} canManage={can(principal, "ai.manage")}
              keys={d.keys.map((k: any) => ({ provider: k.provider, last4: k.last4, status: k.status, model: k.default_model, verified_at: k.verified_at }))} />
          </div>

          <div id="security" className="flex scroll-mt-6 flex-col gap-4">
            <Section title="Security" description="How this workspace is protected.">
              <Card className="grid grid-cols-1 gap-px overflow-hidden bg-line sm:grid-cols-2">
                {[
                  ["Session", `Signed in as ${user.email}. Sessions last ${SESSION_TTL_DAYS} days, are stored as hashed tokens and can be revoked from Security.`],
                  ["Sign-in", "Email and password (Argon2id), Google or GitHub. Accounts are never merged by matching email addresses."],
                  ["Workspace isolation", "Row-level security in Postgres scopes every query to this workspace."],
                  ["Approvals", "Consequential agent actions wait for someone allowed to approve them."],
                  ["Provider keys", "Envelope encrypted at rest. Only the last four characters are ever shown."],
                  ["Published pages", "Served from a separate origin with a strict content policy."],
                  ["Cross-site requests", "Changes are only accepted from this site's own origin."],
                ].map(([t, body]) => <div key={t} className="flex flex-col gap-1 bg-surface p-4"><span className="text-sm font-medium text-ink">{t}</span><span className="text-[13px] text-muted">{body}</span></div>)}
              </Card>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Link href="/app/settings/security" className="rounded-lg bg-ink px-3 py-1.5 text-[13px] font-medium text-paper hover:opacity-90" data-testid="open-security">Sign-in methods, password and sessions</Link>
                <form action="/api/v1/auth/signout" method="post"><button type="submit" className="rounded-lg border border-line px-3 py-1.5 text-[13px] font-medium text-ink hover:bg-surface-2">Sign out of this device</button></form>
              </div>
            </Section>
            {d.audit.length > 0 && (
              <Card>
                <CardHeader title="Audit log" meta="Insert-only · latest 40" />
                <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
                  {d.audit.map((e: any) => (
                    <li key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-2 text-[12.5px]">
                      <span className="mono text-ink">{e.action}</span>
                      <span className="text-muted">{e.actor_kind === "user" ? names.get(e.actor_id) ?? "A former member" : e.actor_kind}</span>
                      {e.target_kind && <span className="caption">{e.target_kind}</span>}
                      <span className="caption ml-auto">{timeAgo(e.at)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>

          <div id="help" className="scroll-mt-6">
            <Section title="Help" description="Answers to common questions, and the guided tour of the workspace.">
              <Card className="flex flex-wrap items-center gap-3 p-4">
                <ReplayTourButton />
                <Link href="/faq" className="text-[13px] text-ink-2 underline underline-offset-4 hover:text-ink">Help and FAQ</Link>
                <Link href="/contact?topic=support" className="text-[13px] text-ink-2 underline underline-offset-4 hover:text-ink">Contact support</Link>
              </Card>
            </Section>
          </div>

          <div id="integrations" className="scroll-mt-6">
            <Section title="Integrations" description="The services this workspace uses.">
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {integrations().map((i) => (
                  <li key={i.name} className="card flex flex-col gap-2 p-4">
                    <div className="flex items-center justify-between gap-2"><span className="text-sm font-medium text-ink">{i.name}</span><Badge tone={i.on ? "spruce" : "neutral"}>{i.on ? "Connected" : "Off"}</Badge></div>
                    <p className="text-[13px] text-muted">{i.body}</p>
                  </li>
                ))}
              </ul>
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}
