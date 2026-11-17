import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRightIcon, CheckCircle2Icon, CircleIcon, CompassIcon, SearchCheckIcon, UsersIcon, CalculatorIcon, TargetIcon, FileTextIcon,
  PenToolIcon, BotIcon, StampIcon, MessageCircleQuestionIcon, ActivityIcon, CreditCardIcon, SettingsIcon, BellIcon, LightbulbIcon,
} from "lucide-react";
import { design } from "@aitherly/module-design";
import { StatusPill, cx, timeAgo } from "@/components/ui";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { PlaneCta } from "@/components/plane-cta";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { SECTIONS } from "@/lib/sections";
import { dashboardData, isLive, STAGES } from "@/lib/server/insights";

export const metadata: Metadata = { title: "Overview" };

/**
 * The workspace overview, ordered the way a founder works:
 *   1. what you are building and the single most useful next action;
 *   2. anything waiting for you (approvals, agents with a question);
 *   3. stage 1 explore and validate, stage 2 design, stage 3 AI work;
 *   4. workspace administration (credits, billing, settings) and other ventures, folded away.
 * Every figure comes from the workspace's own data; empty workspaces get guidance, never sample content.
 */
export default async function Dashboard({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { user, principal, workspace } = await requireWorkspace(ws);
  if (!workspace.onboarded_at) redirect(`/app/onboarding`);
  const d = await dashboardData(principal);
  const spaces = await wsTx(principal, "app_design", (tx) => design.listSpaces(tx));
  const base = `/app`;
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  // The venture in focus: the one with the most recent activity (ventures arrive ordered by the core listing).
  const current = d.ventures[0];
  const others = d.ventures.slice(1);
  const ventureHref = (id: string, suffix: string) => suffix === "design" ? `${base}/design` : suffix === "growth" ? `${base}/growth` : `${base}/projects/${id}${suffix}`;
  const next = current?.progress.steps.find((s) => !s.done);
  const done = current ? current.progress.steps.filter((s) => s.done).length : 0;

  const attention = [
    ...d.approvals.slice(0, 3).map((a: any) => ({ href: `${base}/approvals`, icon: StampIcon, title: "Approval needed", detail: a.summary as string, tone: "ember" as const })),
    ...d.waitingInput.slice(0, 2).map((r: any) => ({ href: r.thread_id ? `${base}/agents/${r.thread_id}` : `${base}/runs/${r.id}`, icon: MessageCircleQuestionIcon, title: `${r.label} asked you a question`, detail: "Reply so the run can continue", tone: "amber" as const })),
  ];
  const liveRuns = d.runs.filter((r) => isLive(r.status));
  const used14 = d.daily.reduce((s, x) => s + x.credits, 0);
  const maxDay = Math.max(1, ...d.daily.map((x) => x.credits));

  const explore = current ? [
    { key: "validation", icon: SearchCheckIcon, title: "Research the opportunity", body: "Market, competitors, segments and risks" },
    { key: "panel", icon: UsersIcon, title: "Understand your customers", body: "Run a buyer panel on your offer and price" },
    { key: "numbers", icon: CalculatorIcon, title: "Shape pricing and numbers", body: "Price, costs, margins and break-even" },
    { key: "strategy", icon: TargetIcon, title: "Shape your offer", body: "Positioning, pricing and go-to-market" },
    { key: "plan", icon: FileTextIcon, title: "Build a business plan", body: "Bring it together into one plan" },
  ].map((a) => ({ ...a, step: current.progress.steps.find((s) => s.key === a.key)! })) : [];

  return (
    <div className="flex flex-col gap-8">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <span className="eyebrow">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</span>
          <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-[28px]">{greet}, {user.display_name.split(" ")[0]}</h1>
          <p className="text-sm text-muted">{SECTIONS.overview.description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" className="rounded-full"><Link href={`${base}/agents`}><BotIcon data-icon="inline-start" />Start an agent task</Link></Button>
          <span data-tour="start"><PlaneCta href={`${base}/projects?new=1`} label="Start building" /></span>
        </div>
      </header>

      {/* 1. Your workspace */}
      {current ? (
        <section aria-labelledby="ws-current" className="relative overflow-hidden rounded-2xl border border-line bg-surface">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_90%_at_0%_0%,rgb(111_181_154/0.12),transparent)]" />
          <div className="relative grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-10">
            <div className="flex min-w-0 flex-col gap-5">
              <div className="flex flex-col gap-1">
                <span className="eyebrow text-spruce">Current project</span>
                <h2 id="ws-current" className="truncate font-heading text-2xl font-semibold tracking-tight">{current.project.name}</h2>
                <p className="line-clamp-2 text-sm text-muted">{current.project.tagline || "Add a one-line description in the brief."}</p>
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex gap-1.5" aria-label={`Stage: ${current.progress.stage}`}>
                  {STAGES.map((s, i) => (
                    <div key={s} className="flex flex-1 flex-col gap-1.5">
                      <span className={cx("h-1.5 rounded-full transition-colors", i <= current.progress.stageIdx ? "bg-spruce" : "bg-paper-2")} />
                      <span className={cx("hidden text-[11px] sm:block", i === current.progress.stageIdx ? "font-medium text-ink" : "text-faint")}>{s}</span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between text-[12px] text-muted sm:hidden"><span>Stage: <span className="text-ink-2">{current.progress.stage}</span></span></div>
              </div>
              <dl className="grid grid-cols-3 gap-3 border-t border-line pt-4 text-[12px]">
                <div><dt className="text-muted">Steps done</dt><dd className="mono mt-0.5 text-lg text-ink">{done}<span className="text-faint">/{current.progress.steps.length}</span></dd></div>
                <div><dt className="text-muted">Opportunity</dt><dd className="mono mt-0.5 text-lg text-ink">{current.progress.opportunity ?? "–"}{current.progress.opportunity != null && <span className="text-faint">/100</span>}</dd></div>
                <div><dt className="text-muted">Waitlist sign-ups</dt><dd className="mono mt-0.5 text-lg text-ink">{current.progress.subscribers}</dd></div>
              </dl>
            </div>
            <div className="flex flex-col justify-between gap-4 rounded-xl border border-line bg-paper/60 p-4">
              <div className="flex flex-col gap-1">
                <span className="eyebrow">Next step</span>
                {next ? (
                  <><span className="text-[15px] font-medium">{next.label.replace(/ (written|run|entered|drafted|designed|published)$/, "")}</span>
                  <span className="text-[13px] text-muted">{nextDetail(next.key)}</span></>
                ) : (
                  <><span className="text-[15px] font-medium">Every step is complete</span><span className="text-[13px] text-muted">Re-run validation with what you have learned, or publish a new page.</span></>
                )}
              </div>
              <PlaneCta href={next ? ventureHref(current.project.id, next.href) : `${base}/projects/${current.project.id}`} label={next ? "Continue" : "Open venture"} hoverLabel={next ? "Keep the momentum" : "Back to it"} className="w-full justify-center" />
            </div>
          </div>
        </section>
      ) : (
        <section className="relative overflow-hidden rounded-2xl border border-line bg-surface p-6 sm:p-8">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_90%_at_0%_0%,rgb(111_181_154/0.14),transparent)]" />
          <div className="relative flex max-w-xl flex-col gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl border border-line bg-paper"><LightbulbIcon className="size-5 text-spruce" /></span>
            <h2 className="font-heading text-2xl font-semibold tracking-tight">Start your first project.</h2>
            <p className="text-sm text-muted">A venture holds one idea: its brief, research, numbers, designs and launch page. Create one and Aitherly will guide you through each step.</p>
            <div className="mt-2"><PlaneCta href={`${base}/projects?new=1`} label="Start building" /></div>
          </div>
        </section>
      )}

      {/* 2. Needs your attention */}
      {attention.length > 0 && (
        <section aria-labelledby="ws-attention" className="flex flex-col gap-3">
          <h2 id="ws-attention" className="heading-section">Needs your attention</h2>
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {attention.map((a, i) => (
              <li key={i} className="min-w-0">
                <Link href={a.href} className="group flex items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-3 transition-colors hover:border-line-strong hover:bg-surface-2">
                  <span className={cx("flex size-8 shrink-0 items-center justify-center rounded-lg", a.tone === "ember" ? "bg-ember-soft text-ember" : "bg-amber-soft text-amber")}><a.icon className="size-4" /></span>
                  <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-sm font-medium">{a.title}</span><span className="truncate text-[13px] text-muted">{a.detail}</span></span>
                  <ArrowRightIcon className="size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 3. Stages */}
      <div className="grid gap-6 xl:grid-cols-3">
        <StageCard n={1} icon={CompassIcon} title="Explore and validate" href={`${base}/founder`} action="Founder Intelligence">
          {current ? (
            <ul className="flex flex-col">
              {explore.map((a) => (
                <li key={a.key}>
                  <Link href={ventureHref(current.project.id, a.step.href)} className="group flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-surface-2">
                    <a.icon className="size-4 shrink-0 text-muted group-hover:text-ink-2" />
                    <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-[13.5px] font-medium">{a.title}</span><span className="truncate text-[12px] text-muted">{a.body}</span></span>
                    {a.step.done ? <CheckCircle2Icon aria-label="Done" className="size-4 shrink-0 text-spruce" /> : <CircleIcon aria-label="Not started" className="size-4 shrink-0 text-faint" />}
                  </Link>
                </li>
              ))}
            </ul>
          ) : <Empty text="Create a venture to research the market, test a price and build a plan." />}
        </StageCard>

        <StageCard n={2} icon={PenToolIcon} title="Design your product" href={`${base}/design`} action="Open Design">
          {spaces.length ? (
            <ul className="flex flex-col">
              {spaces.slice(0, 5).map((s: any) => (
                <li key={s.id}>
                  <Link href={`${base}/design/${s.id}`} className="group flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-surface-2">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-line bg-paper-2 text-[11px] font-semibold text-ink-2">{String(s.name).slice(0, 1).toUpperCase()}</span>
                    <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-[13.5px] font-medium">{s.name}</span><span className="truncate text-[12px] text-muted">{s.screen_count} {s.screen_count === 1 ? "screen" : "screens"} · {s.platform === "mobile" ? "Mobile" : "Web"} · {timeAgo(s.updated_at)}</span></span>
                    <ArrowRightIcon className="size-4 shrink-0 text-faint opacity-0 transition-opacity group-hover:opacity-100" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : <Empty text="Generate the first screens from your venture brief, then refine them in the editor." />}
        </StageCard>

        <StageCard n={3} icon={BotIcon} title="Manage your AI work" href={`${base}/agents`} action="Open Agents">
          <div className="grid grid-cols-3 gap-2 pb-3">
            <Stat label="Active" value={liveRuns.length} />
            <Stat label="Approvals" value={d.approvals.length} tone={d.approvals.length ? "ember" : undefined} href={`${base}/approvals`} />
            <Stat label="Recent runs" value={d.runs.length} href={`${base}/runs`} />
          </div>
          {d.runs.length ? (
            <ul className="flex flex-col border-t border-line pt-2">
              {d.runs.slice(0, 4).map((r) => (
                <li key={r.id}>
                  <Link href={`${base}/runs/${r.id}`} className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-surface-2">
                    <ActivityIcon className="size-4 shrink-0 text-muted" />
                    <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-[13px] font-medium">{r.label}</span><span className="caption">{timeAgo(r.created_at)}{r.credits_consumed ? ` · ${r.credits_consumed} cr` : ""}</span></span>
                    <StatusPill status={r.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : <Empty text="Ask an agent to research, draft or plan. Runs and their history appear here." />}
        </StageCard>
      </div>

      {/* 4. Workspace administration and other ventures, folded away */}
      <Accordion type="multiple" className="flex flex-col gap-3">
        <AccordionItem value="workspace" className="rounded-2xl border border-line bg-surface px-5">
          <AccordionTrigger className="hover:no-underline">
            <span className="flex items-center gap-3"><span className="mono text-[11px] text-faint">04</span><span className="heading-section">Manage your workspace</span><span className="hidden text-[13px] font-normal text-muted sm:inline">{d.plan.name} plan · {d.bal.available.toLocaleString("en-US")} credits available</span></span>
          </AccordionTrigger>
          <AccordionContent className="pb-5">
            <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="flex flex-col gap-3 rounded-xl border border-line bg-paper/60 p-4">
                <div className="flex items-end justify-between">
                  <div className="flex flex-col"><span className="caption">Credits available</span><span className="mono text-2xl font-semibold tracking-tight">{d.bal.available.toLocaleString("en-US")}</span></div>
                  <div className="text-right text-[12px] text-muted"><div>Held by running work <span className="mono text-ink-2">{d.bal.held}</span></div><div>Used in 14 days <span className="mono text-ink-2">{used14}</span></div></div>
                </div>
                <div className="flex h-12 items-end gap-[3px]" aria-label="Credits used per day, last 14 days">
                  {d.daily.map((x) => <div key={x.day} title={`${x.day}: ${x.credits} credits, ${x.runs} runs`} className={cx("flex-1 rounded-sm", x.credits ? "bg-spruce/80" : "bg-paper-2")} style={{ height: `${Math.max(6, (x.credits / maxDay) * 100)}%` }} />)}
                </div>
              </div>
              <ul className="grid gap-2 sm:grid-cols-2 md:grid-cols-1">
                {[{ href: `${base}/billing`, icon: CreditCardIcon, title: "Billing and usage", body: `${d.plan.name} plan, payments and credit packs` },
                  { href: `${base}/settings`, icon: SettingsIcon, title: "Settings", body: "Workspace, members, integrations and data" },
                  { href: `${base}/notifications`, icon: BellIcon, title: "Notifications", body: "What Aitherly has told you recently" }].map((l) => (
                  <li key={l.href}><Link href={l.href} className="group flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 transition-colors hover:bg-surface-2">
                    <l.icon className="size-4 shrink-0 text-muted" /><span className="flex min-w-0 flex-1 flex-col"><span className="text-[13.5px] font-medium">{l.title}</span><span className="truncate text-[12px] text-muted">{l.body}</span></span>
                    <ArrowRightIcon className="size-4 shrink-0 text-faint" /></Link></li>
                ))}
              </ul>
            </div>
          </AccordionContent>
        </AccordionItem>
        {others.length > 0 && (
          <AccordionItem value="ventures" className="rounded-2xl border border-line bg-surface px-5">
            <AccordionTrigger className="hover:no-underline"><span className="flex items-center gap-3"><span className="heading-section">Other ventures</span><span className="text-[13px] font-normal text-muted">{others.length}</span></span></AccordionTrigger>
            <AccordionContent className="pb-5">
              <ul className="grid gap-2 md:grid-cols-2">
                {others.map(({ project, progress }) => (
                  <li key={project.id}><Link href={`${base}/projects/${project.id}`} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 transition-colors hover:bg-surface-2">
                    <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-[13.5px] font-medium">{project.name}</span><span className="truncate text-[12px] text-muted">Stage: {progress.stage} · {progress.steps.filter((s) => s.done).length}/{progress.steps.length} steps</span></span>
                    <ArrowRightIcon className="size-4 shrink-0 text-faint" /></Link></li>
                ))}
              </ul>
              <Link href={`${base}/projects`} className="mt-3 inline-block text-[13px] text-muted hover:text-ink">All ventures</Link>
            </AccordionContent>
          </AccordionItem>
        )}
      </Accordion>
    </div>
  );
}

function StageCard({ n, icon: Icon, title, href, action, children }: { n: number; icon: typeof CompassIcon; title: string; href: string; action: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col rounded-2xl border border-line bg-surface">
      <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
        <span className="flex size-8 items-center justify-center rounded-lg border border-line bg-paper"><Icon className="size-4 text-spruce" /></span>
        <div className="flex min-w-0 flex-1 flex-col"><span className="mono text-[11px] text-faint">Stage {n}</span><h2 className="truncate text-[14.5px] font-semibold">{title}</h2></div>
        <Link href={href} className="shrink-0 text-[12px] text-muted transition-colors hover:text-ink">{action}</Link>
      </div>
      <div className="flex-1 p-2">{children}</div>
    </section>
  );
}

function Stat({ label, value, tone, href }: { label: string; value: number; tone?: "ember"; href?: string }) {
  const body = (<><span className={cx("mono text-xl font-semibold", tone === "ember" && value ? "text-ember" : "text-ink")}>{value}</span><span className="caption">{label}</span></>);
  return href ? <Link href={href} className="flex flex-col rounded-lg border border-line bg-paper/60 px-3 py-2 transition-colors hover:bg-surface-2">{body}</Link>
    : <div className="flex flex-col rounded-lg border border-line bg-paper/60 px-3 py-2">{body}</div>;
}

function Empty({ text }: { text: string }) {
  return <p className="px-2 py-4 text-[13px] leading-relaxed text-muted">{text}</p>;
}

function nextDetail(k: string) {
  return ({
    brief: "Write the problem, customer and solution in plain words", validation: "Map the market, alternatives, segments and risks",
    numbers: "Enter price and costs to see margins and break-even", panel: "Ask a buyer panel for their first objections",
    strategy: "Draft positioning, pricing and go to market", plan: "Compile a business plan from your work so far",
    design: "Generate the first screens and refine them", launch: "Publish a landing page with an opt-in waitlist",
  } as Record<string, string>)[k] ?? "";
}
