import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "@/components/icons";
import { growth } from "@aitherly/module-growth";
import { Card, CardHeader, EmptyState, KeyValue, timeAgo } from "@/components/ui";
import { requireWorkspace, wsTx } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Growth" };

export default async function Growth({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const d = await wsTx(principal, "app_growth", async (tx) => ({
    pages: await growth.listPages(tx), drafts: await growth.listDrafts(tx), entries: await growth.allWaitlistEntries(tx, 200),
  }));
  const published = d.pages.filter((p: any) => p.status === "published").length;
  const subscribed = d.entries.filter((e: any) => e.status === "subscribed");
  const week = subscribed.filter((e: any) => Date.now() - new Date(e.created_at).getTime() < 7 * 86400_000).length;
  const toSend = d.drafts.filter((x: any) => x.status !== "sent_manually").length;
  const stats = [
    { label: "Landing pages", value: d.pages.length, hint: `${published} published`, href: "/app/growth/sites" },
    { label: "On the waitlist", value: subscribed.length, hint: `${week} in the last 7 days`, href: "/app/growth/waitlist" },
    { label: "Outreach drafts", value: toSend, hint: "Waiting for you to send", href: "/app/growth/outreach" },
    { label: "Sent by you", value: d.drafts.length - toSend, hint: "Marked as sent manually", href: "/app/growth/outreach" },
  ];
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="card p-4 transition-colors hover:bg-surface-2">
            <KeyValue label={s.label} value={<span className="metric text-2xl">{s.value}</span>} hint={s.hint} />
          </Link>
        ))}
      </div>
      <div className="flex items-start gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3 text-[13px] text-ink-2">
        <ShieldCheck size={18} className="mt-0.5 shrink-0 text-spruce" />
        <p><span className="font-medium text-ink">What Growth does not do.</span> Aitherly does not collect leads, scrape directories, enrich contacts or send any message. Waitlists only contain people who opted in on your page. Outreach drafts are for you to copy and send yourself.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Recent sign-ups" meta="People who opted in" actions={<Link href="/app/growth/waitlist" className="text-[13px] font-medium text-ink hover:underline">View all</Link>} />
          {subscribed.length ? (
            <ul className="divide-y divide-line">
              {subscribed.slice(0, 6).map((e: any) => (
                <li key={e.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                  <span className="flex min-w-0 flex-col"><span className="truncate text-ink">{e.name || e.email}</span><span className="caption truncate">{e.page_title}</span></span>
                  <span className="caption shrink-0">{timeAgo(e.created_at)}</span>
                </li>
              ))}
            </ul>
          ) : <div className="p-4"><EmptyState compact title="No sign-ups yet" description="Publish a landing page and share it with people you want feedback from." /></div>}
        </Card>
        <Card>
          <CardHeader title="Next steps" />
          <ol className="divide-y divide-line">
            {[
              { done: d.pages.length > 0, title: "Draft a landing page", body: "Starts from your venture brief.", href: "/app/growth/sites" },
              { done: published > 0, title: "Publish it", body: "Publishing needs an approval from an admin or owner.", href: "/app/growth/sites" },
              { done: subscribed.length > 0, title: "Collect consented sign-ups", body: "Share the page link yourself.", href: "/app/growth/waitlist" },
              { done: d.drafts.length > 0, title: "Prepare personal outreach", body: "Drafts for people you already know.", href: "/app/growth/outreach" },
            ].map((s) => (
              <li key={s.title}><Link href={s.href} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2">
                <span className={`flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] ${s.done ? "border-spruce bg-spruce text-black" : "border-line-strong text-faint"}`} aria-hidden="true">{s.done ? "✓" : ""}</span>
                <span className="flex min-w-0 flex-1 flex-col"><span className="text-sm text-ink">{s.title}<span className="sr-only">{s.done ? " (done)" : " (to do)"}</span></span><span className="caption">{s.body}</span></span>
                <ArrowRight size={14} className="text-faint" />
              </Link></li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}
