import type { Metadata } from "next";
import { billing } from "@aitherly/core";
import { Badge, Card, PageHeader } from "@/components/ui";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { ConfirmCheckout } from "./confirm";

export const metadata: Metadata = { title: "Demo checkout" };

/** Stand-in for a payment provider's hosted checkout. Nothing is charged. */
export default async function DemoCheckout({ params, searchParams }: { params: Promise<{ ws: string }>; searchParams: Promise<{ session?: string; plan?: string; topup?: string }> }) {
  const { ws } = await params;
  const sp = await searchParams;
  const { principal } = await requireWorkspace(ws);
  const plans = await wsTx(principal, "app_billing", (tx) => billing.plans(tx));
  const topups = await wsTx(principal, "app_billing", (tx) => billing.topups(tx));
  const plan = plans.find((p) => p.key === sp.plan);
  const topup = topups.find((t: any) => t.key === sp.topup);
  const what = plan ? `${plan.name} plan` : topup ? topup.name : null;
  return (
    <div className="mx-auto flex max-w-lg flex-col gap-6">
      <PageHeader eyebrow="Mock payment provider" title="Demo checkout" description="This page stands in for a real provider. Confirming sends a signed mock webhook to Aitherly, which grants credits once even if the webhook is delivered twice." />
      <Card className="flex flex-col gap-4 p-5">
        <div className="flex items-center justify-between"><span className="title-card">{what ?? "Unknown item"}</span><Badge tone="ember">Not charged</Badge></div>
        <p className="text-[13px] text-ink-2">{plan ? `${plan.monthly_credits.toLocaleString("en-US")} credits a month. Shown price $${(plan.price_cents / 100).toFixed(0)} is demo configuration.` : topup ? `${topup.credits} credits${topup.expires_days ? `, expiring after ${topup.expires_days} days` : ""}.` : "This checkout link is not valid."}</p>
        <p className="mono text-[11.5px] text-faint">session {sp.session}</p>
        {what && sp.session && <ConfirmCheckout ws={ws} session={sp.session} plan={sp.plan} topup={sp.topup} />}
      </Card>
    </div>
  );
}
