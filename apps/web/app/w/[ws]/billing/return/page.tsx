import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { requireWorkspace } from "@/lib/server/auth";
import { VerifyPayment } from "./verify-payment";

export const metadata: Metadata = { title: "Payment status" };

/**
 * Where the payment provider sends the customer back. Arriving here proves nothing: the page
 * asks the server, which asks the provider, whether the payment succeeded.
 */
export default async function PaymentReturn({ params, searchParams }: { params: Promise<{ ws: string }>; searchParams: Promise<{ reference?: string; trxref?: string }> }) {
  const { ws } = await params;
  const sp = await searchParams;
  await requireWorkspace(ws);
  const reference = sp.reference ?? sp.trxref ?? "";
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6">
      <PageHeader title="Payment status" description="We confirm every payment directly with the payment provider before your plan or credits change." />
      <VerifyPayment ws={ws} reference={reference} />
    </div>
  );
}
