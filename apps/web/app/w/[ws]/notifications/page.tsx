import type { Metadata } from "next";
import Link from "next/link";
import { listNotifications, NOTIFICATION_CATEGORIES, unreadByCategory, type NotificationCategory } from "@aitherly/core";
import { PageHeader, cx } from "@/components/ui";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { NotificationList } from "./notification-list";
import { CATEGORY_LABEL } from "@/lib/notification-labels";

export const metadata: Metadata = { title: "Notifications" };

export default async function Notifications({ params, searchParams }: { params: Promise<{ ws: string }>; searchParams: Promise<{ category?: string; show?: string }> }) {
  const { ws } = await params;
  const sp = await searchParams;
  const category = (NOTIFICATION_CATEGORIES as readonly string[]).includes(sp.category ?? "") ? (sp.category as NotificationCategory) : null;
  const unreadOnly = sp.show === "unread";
  const { principal } = await requireWorkspace(ws);
  const { items, counts } = await wsTx(principal, "app_core", async (tx) => ({
    items: await listNotifications(tx, principal.userId, { category, unread: unreadOnly, limit: 100 }),
    counts: await unreadByCategory(tx, principal.userId),
  }));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const href = (c: string | null, show = unreadOnly) => {
    const q = new URLSearchParams();
    if (c) q.set("category", c);
    if (show) q.set("show", "unread");
    const s = q.toString();
    return `/app/notifications${s ? `?${s}` : ""}`;
  };
  const chip = (on: boolean) => cx("inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors", on ? "border-white/25 bg-white/10 text-ink" : "border-line text-muted hover:border-line-strong hover:text-ink");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Notifications" description="Runs, approvals, sign-ups, credits and team changes. Email delivery is simulated in this build, so notifications stay in the app." />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Filter by category" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          <Link href={href(null)} className={chip(!category)} aria-current={!category ? "page" : undefined}>All{total > 0 && <span className="mono text-[11px] text-faint">{total}</span>}</Link>
          {NOTIFICATION_CATEGORIES.filter((c) => c !== "system").map((c) => (
            <Link key={c} href={href(c)} className={chip(category === c)} aria-current={category === c ? "page" : undefined}>
              {CATEGORY_LABEL[c]}{counts[c] ? <span className="mono text-[11px] text-faint">{counts[c]}</span> : null}
            </Link>
          ))}
        </nav>
        <div className="flex shrink-0 gap-1.5">
          <Link href={href(category, false)} className={chip(!unreadOnly)}>Everything</Link>
          <Link href={href(category, true)} className={chip(unreadOnly)}>Unread</Link>
        </div>
      </div>
      <NotificationList key={`${category ?? "all"}:${unreadOnly}`} ws={ws} initial={items} unread={total} filtered={!!category || unreadOnly} />
    </div>
  );
}
