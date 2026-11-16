import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { PageTitle, Panel, DataTable, StatusPill, Note, fmt } from "@/components/admin/kit";
import { adminPage, adminRead } from "@/lib/server/admin";

export const metadata = { title: "Transaction" };

export default async function PaymentDetail({ params }: { params: Promise<{ reference: string }> }) {
  const a = await adminPage("view_finance");
  const ref = decodeURIComponent((await params).reference).slice(0, 120);
  const d = await adminRead(a, `payment:${ref}`, (tx, api) => api.paymentDetail(tx, ref));
  if (!d) notFound();
  const p = d.payment;
  const rows: [string, React.ReactNode][] = [
    ["Reference", <span key="r" className="font-mono text-xs">{p.reference}</span>], ["Provider", `${p.provider} (${p.mode})`], ["Provider transaction", p.provider_txn_id ?? "–"],
    ["Customer", <span key="c">{d.workspace?.name ?? "–"} · {p.customer_email ?? "–"}</span>], ["For", `${p.kind} · ${p.plan_key ?? p.topup_key ?? "–"}`],
    ["Charged", fmt.minor(p.amount_minor, p.currency)], ["Catalogue price", p.price_currency ? fmt.minor(p.price_amount_minor, p.price_currency) : "–"],
    ["Exchange rate", p.fx_rate ? `${p.fx_rate} (${p.fx_provider ?? "–"}, fetched ${fmt.dateTime(p.fx_fetched_at)})` : "–"], ["Fees", p.fees_minor != null ? fmt.minor(p.fees_minor, p.currency) : "–"],
    ["Method", p.channel ?? "–"], ["Status", <StatusPill key="s" status={p.status} />], ["Failure reason", p.failure_reason ?? "–"],
    ["Initialised", fmt.dateTime(p.created_at)], ["Verified by server", p.verified_at ? fmt.dateTime(p.verified_at) : "Not verified"], ["Paid", fmt.dateTime(p.paid_at)],
    ["Refunded", Number(p.refunded_minor) ? fmt.minor(p.refunded_minor, p.currency) : "–"],
    ["Credits granted", d.grant ? `${d.grant.amount} (${d.grant.bucket}), ${d.grant.remaining} unspent` : "None"],
  ];
  return (
    <>
      <Link href="/admin/payments" className="inline-flex w-fit items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"><ArrowLeftIcon className="size-3.5" />Payments</Link>
      <PageTitle title={fmt.minor(p.amount_minor, p.currency)} description={<span className="flex flex-wrap items-center gap-2"><span className="font-mono">{p.reference}</span><StatusPill status={p.status} />{p.mode !== "live" && <StatusPill status={p.mode} />}</span>} />
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-2">
        <Panel title="Transaction"><dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">{rows.map(([k, v]) => [<dt key={`${k}t`} className="text-muted-foreground">{k}</dt>, <dd key={`${k}d`} className="min-w-0 break-words">{v}</dd>])}</dl></Panel>
        <div className="flex flex-col gap-px bg-border">
          <Panel title="Webhook events" description="Provider notifications that named this reference" flush>
            <DataTable rows={d.webhooks ?? []} minWidth={420} rowKey={(w: any) => w.event_id} empty="No webhook events recorded for this reference." columns={[
              { key: "t", label: "Event", render: (w: any) => w.type },
              { key: "r", label: "Received", render: (w: any) => fmt.dateTime(w.received_at) },
              { key: "o", label: "Outcome", render: (w: any) => (w.processed_at ? w.outcome ?? "processed" : <StatusPill status="unprocessed" />) },
            ]} />
          </Panel>
          <Panel title="Verification history" description="Audit events for this payment" flush>
            <DataTable rows={d.audit ?? []} minWidth={360} rowKey={(e: any, i) => `${e.at}-${i}`} empty="No audit events." columns={[
              { key: "a", label: "When", render: (e: any) => fmt.dateTime(e.at) },
              { key: "e", label: "Event", render: (e: any) => <span className="font-mono text-xs">{e.action}</span> },
              { key: "b", label: "By", render: (e: any) => e.actor_kind },
            ]} />
          </Panel>
          <Panel title="Refunds" flush>
            <DataTable rows={d.refunds ?? []} minWidth={360} rowKey={(x: any, i) => `${x.created_at}-${i}`} empty="No refunds." columns={[
              { key: "a", label: "Amount", render: (x: any) => fmt.minor(x.amount_minor, p.currency) },
              { key: "s", label: "Status", render: (x: any) => <StatusPill status={x.status} /> },
              { key: "c", label: "Credits reversed", align: "right", render: (x: any) => fmt.int(x.credits_reversed) },
              { key: "d", label: "Requested", render: (x: any) => fmt.date(x.created_at) },
            ]} />
          </Panel>
        </div>
      </div>
      <Note>Payment state comes from the server's verification with Paystack and from signed webhooks, never from the browser callback. This page is read-only.</Note>
    </>
  );
}
