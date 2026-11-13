import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { demoAuthEnabled } from "@aitherly/config";
import { withTx } from "@aitherly/db";
import { timeAgo } from "@/components/ui";

export const metadata: Metadata = { title: "Development mailbox", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Development-only view of captured account email (nothing is sent locally). 404 elsewhere. */
export default async function DevMail() {
  if (!demoAuthEnabled()) notFound();
  const rows = await withTx({ role: "app_auth" }, (tx) => tx.many<{ id: string; to_email: string; subject: string; text_body: string; created_at: string; status: string }>(
    "SELECT id, to_email, subject, text_body, created_at, status FROM core.email_outbox ORDER BY created_at DESC LIMIT 50"));
  const linkify = (t: string) => t.split(/(https?:\/\/\S+)/g).map((p, i) => (/^https?:\/\//.test(p) ? <a key={i} href={p} className="break-all text-ink underline underline-offset-4">{p}</a> : <span key={i}>{p}</span>));
  return (
    <main id="main" className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-12">
      <div className="flex flex-col gap-1"><h1 className="heading-page">Development mailbox</h1><p className="text-sm text-muted">Account emails captured locally. No email provider is connected in this environment, so nothing was sent.</p></div>
      {rows.length === 0 && <p className="caption">No messages yet.</p>}
      <ul className="flex flex-col gap-3">
        {rows.map((m) => (
          <li key={m.id} className="card flex flex-col gap-2 p-4" data-testid="dev-mail">
            <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="text-sm font-medium text-ink">{m.subject}</span><span className="caption">{m.to_email} · {timeAgo(m.created_at)}</span></div>
            <p className="whitespace-pre-wrap text-[13px] leading-6 text-ink-2">{linkify(m.text_body)}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
