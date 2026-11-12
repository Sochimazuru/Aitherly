import type { Metadata } from "next";
import Link from "next/link";
import { Bell } from "@/components/icons";
import { listNotifications } from "@aitherly/core";
import { EmptyState, PageHeader, cx, timeAgo } from "@/components/ui";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { MarkAllRead } from "./mark-read";

export const metadata: Metadata = { title: "Notifications" };

const TONE: Record<string, string> = { "run.succeeded": "bg-spruce", "run.failed": "bg-danger", "run.cancelled": "bg-faint", "approval.requested": "bg-ember", "growth.signup": "bg-slate" };

export default async function Notifications({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const items = await wsTx(principal, "app_core", (tx) => listNotifications(tx, principal.userId, 100));
  const unread = items.filter((n: any) => !n.read_at).length;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Notifications" description="Finished runs, approvals that need a decision and new waitlist sign ups. Email delivery is a mock adapter in this build, so these stay in the app."
        actions={unread > 0 && <MarkAllRead ws={ws} />} />
      {items.length ? (
        <ul className="card divide-y divide-line">
          {items.map((n: any) => (
            <li key={n.id}>
              <Link href={n.link ? `/w/${ws}${n.link}` : `/w/${ws}`} className={cx("flex items-start gap-3 px-4 py-3 transition-colors hover:bg-surface-2", !n.read_at && "bg-surface-2/60")}>
                <span className={cx("mt-1.5 size-2 shrink-0 rounded-full", TONE[n.kind] ?? "bg-faint", n.read_at && "opacity-40")} />
                <span className="flex min-w-0 flex-1 flex-col"><span className={cx("text-sm", n.read_at ? "text-ink-2" : "font-medium text-ink")}>{n.title}</span><span className="text-[13px] text-muted">{n.body}</span></span>
                <span className="caption shrink-0">{timeAgo(n.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <EmptyState icon={<Bell size={18} />} title="Nothing yet" description="You will hear about finished runs and approvals here." />}
    </div>
  );
}
