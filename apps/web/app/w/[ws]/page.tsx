import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Stamp, ChatCircleDots, Calculator, Megaphone, UsersThree, Lightbulb, PencilSimpleLine, Sparkle } from "@/components/icons";
import { Badge, ButtonLink, Card, CardHeader, EmptyState, Meter, PageHeader, Section, StatusPill, cx, timeAgo } from "@/components/ui";
import { requireWorkspace } from "@/lib/server/auth";
import { dashboardData, STAGES } from "@/lib/server/insights";
import { serviceFacts } from "@/lib/server/site-facts";

export const metadata: Metadata = { title: "Overview" };

export default async function Dashboard({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { user, principal, workspace } = await requireWorkspace(ws);
  if (!workspace.onboarded_at) redirect(`/app/onboarding`);
  const d = await dashboardData(principal);
  const base = `/app`;
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  type Action = { href: string; icon: React.ReactNode; title: string; detail: string; tone: "ember" | "amber" | "neutral" };
  const actions: Action[] = [];
  for (const a of d.approvals.slice(0, 3)) actions.push({ href: `${base}/approvals`, icon: <Stamp size={16} />, title: "Approval needed", detail: a.summary, tone: "ember" });
  for (const r of d.waitingInput.slice(0, 2)) actions.push({ href: r.thread_id ? `${base}/agents/${r.thread_id}` : `${base}/runs/${r.id}`, icon: <ChatCircleDots size={16} />, title: `${r.label} asked you a question`, detail: "Reply so the run can continue", tone: "amber" });
  for (const v of d.ventures) {
    const next = v.progress.steps.find((s) => !s.done);
    if (!next) continue;
    const href = next.href === "design" ? `${base}/design` : next.href === "growth" ? `${base}/growth` : `${base}/projects/${v.project.id}${next.href}`;
    const icon = next.key === "numbers" ? <Calculator size={16} /> : next.key === "panel" ? <UsersThree size={16} /> : next.key === "launch" ? <Megaphone size={16} /> : next.key === "design" ? <PencilSimpleLine size={16} /> : <Lightbulb size={16} />;
    actions.push({ href, icon, title: `${v.project.name}: ${next.label.toLowerCase()} next`, detail: nextDetail(next.key), tone: "neutral" });
  }
  const readyDrafts = d.drafts.filter((x: any) => x.status === "ready").length;
  if (readyDrafts) actions.push({ href: `${base}/growth`, icon: <Megaphone size={16} />, title: `${readyDrafts} outreach draft${readyDrafts > 1 ? "s" : ""} ready`, detail: "Copy and send them yourself, then mark them as sent", tone: "neutral" });

  const maxDay = Math.max(1, ...d.daily.map((x) => x.credits));
  const used30 = d.daily.reduce((s, x) => s + x.credits, 0);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow={new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} title={`${greet}, ${user.display_name.split(" ")[0]}`}
        description={d.approvals.length ? `${d.approvals.length === 1 ? "One action is" : `${d.approvals.length} actions are`} waiting for an approval before an agent can continue.` : "Nothing is blocked. Here is where each venture stands and what to do next."}
        actions={<><ButtonLink href={`${base}/agents`} variant="secondary"><Sparkle size={16} />Start an agent task</ButtonLink><ButtonLink href={`${base}/projects?new=1`} variant="primary" data-tour="start">New venture</ButtonLink></>} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-6">
          <Section title="Do next" description="Ordered by what unblocks the most work.">
            {actions.length ? (
              <ul className="flex flex-col gap-2 stagger">
                {actions.slice(0, 6).map((a, i) => (
                  <li key={i}>
                    <Link href={a.href} className="group flex items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-3 transition-colors duration-200 hover:border-line-strong hover:bg-surface-2">
                      <span className={cx("flex size-8 shrink-0 items-center justify-center rounded-lg", a.tone === "ember" ? "bg-ember-soft text-ember" : a.tone === "amber" ? "bg-amber-soft text-amber" : "bg-paper-2 text-ink-2")}>{a.icon}</span>
                      <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-sm font-medium">{a.title}</span><span className="truncate text-[13px] text-muted">{a.detail}</span></span>
                      <ArrowRight size={16} className="shrink-0 text-faint transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-ink" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="You are all caught up" description="Every venture has its next step done. Run the buyer panel again with a new price, or publish a page to start collecting sign ups." />}
          </Section>

          <Section title="Ventures" actions={<Link href={`${base}/projects`} className="text-[13px] text-muted hover:text-ink">All ventures</Link>}>
            {d.ventures.length ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 stagger">
                {d.ventures.map(({ project, progress }) => {
                  const done = progress.steps.filter((s) => s.done).length;
                  return (
                    <Link key={project.id} href={`${base}/projects/${project.id}`} className="card group flex flex-col gap-4 p-4 transition-colors duration-200 hover:border-line-strong">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-col gap-0.5"><span className="title-card truncate">{project.name}</span><span className="truncate text-[13px] text-muted">{project.tagline || "No tagline yet"}</span></div>
                        {progress.verdict && <Badge tone={progress.verdict === "Profitable" ? "spruce" : progress.verdict === "Not yet" ? "amber" : "neutral"}>{progress.verdict}</Badge>}
                      </div>
                      <div className="flex flex-col gap-2">
                        <div className="flex gap-1" aria-label={`Stage: ${progress.stage}`}>
                          {STAGES.map((s, i) => <span key={s} title={s} className={cx("h-1 flex-1 rounded-full", i <= progress.stageIdx ? "bg-spruce" : "bg-paper-2")} />)}
                        </div>
                        <div className="flex items-center justify-between text-[12px] text-muted"><span>Stage: <span className="text-ink-2">{progress.stage}</span></span><span className="mono">{done}/{progress.steps.length} steps</span></div>
                      </div>
                      <dl className="grid grid-cols-3 gap-2 border-t border-line pt-3 text-[12px]">
                        <div><dt className="text-muted">Opportunity</dt><dd className="mono text-ink">{progress.opportunity ?? "–"}{progress.opportunity != null && <span className="text-faint">/100</span>}</dd></div>
                        <div><dt className="text-muted">Panel buys</dt><dd className="mono text-ink">{progress.buyRate != null ? `${Math.round(progress.buyRate * 100)}%` : "–"}</dd></div>
                        <div><dt className="text-muted">Sign ups</dt><dd className="mono text-ink">{progress.subscribers}</dd></div>
                      </dl>
                    </Link>
                  );
                })}
              </div>
            ) : <EmptyState icon={<Lightbulb size={18} />} title="No ventures yet" description="A venture holds one idea: its brief, numbers, research, designs and launch page." action={<ButtonLink href={`${base}/projects?new=1`} variant="primary">Create your first venture</ButtonLink>} />}
          </Section>
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title="Credits" meta={`${d.plan.name} plan`} actions={<Link href={`${base}/billing`} className="text-[12px] text-muted hover:text-ink">Details</Link>} />
            <div className="flex flex-col gap-4 p-4">
              <div className="flex items-end justify-between">
                <div className="flex flex-col"><span className="caption">Available</span><span className="mono text-2xl font-semibold tracking-tight">{d.bal.available.toLocaleString("en-US")}</span></div>
                <div className="text-right text-[12px] text-muted"><div>Held by running work <span className="mono text-ink-2">{d.bal.held}</span></div><div>Used in 14 days <span className="mono text-ink-2">{used30}</span></div></div>
              </div>
              <div className="flex h-14 items-end gap-[3px]" aria-label="Credits used per day, last 14 days">
                {d.daily.map((x) => <div key={x.day} title={`${x.day}: ${x.credits} credits, ${x.runs} runs`} className={cx("flex-1 rounded-sm", x.credits ? "bg-spruce/80" : "bg-paper-2")} style={{ height: `${Math.max(6, (x.credits / maxDay) * 100)}%` }} />)}
              </div>
              <Meter value={d.bal.remaining - d.bal.available} max={Math.max(1, d.bal.remaining)} label="Credits held" />
            </div>
          </Card>

          <Card>
            <CardHeader title="Recent agent activity" actions={<Link href={`${base}/runs`} className="text-[12px] text-muted hover:text-ink">All runs</Link>} />
            {d.runs.length ? (
              <ul className="divide-y divide-line">
                {d.runs.slice(0, 7).map((r) => (
                  <li key={r.id}>
                    <Link href={`${base}/runs/${r.id}`} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-2">
                      <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-[13px] font-medium">{r.label}</span><span className="caption">{timeAgo(r.created_at)}{r.credits_consumed ? ` · ${r.credits_consumed} cr` : ""}</span></span>
                      <StatusPill status={r.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <div className="p-4"><EmptyState compact title="No runs yet" description="Agent runs appear here with live status." /></div>}
          </Card>
          {!serviceFacts().aiLive && <p className="caption px-1">AI results in this environment come from offline test responders, not a live model. They are marked AI generated wherever they appear.</p>}
        </div>
      </div>
    </div>
  );
}

function nextDetail(k: string) {
  return ({
    brief: "Write the problem, customer and solution in plain words", validation: "Map the market, alternatives, segments and risks",
    numbers: "Enter price and costs to see margins and break-even", panel: "Ask simulated buyers for their first objections",
    strategy: "Draft positioning, pricing and go to market", plan: "Compile a business plan with a computed verdict",
    design: "Generate the first screens and refine them", launch: "Publish a landing page with an opt-in waitlist",
  } as Record<string, string>)[k] ?? "";
}
