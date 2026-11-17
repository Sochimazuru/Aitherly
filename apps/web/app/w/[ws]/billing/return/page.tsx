import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { intro } from "@/lib/sections";
import { requireWorkspace } from "@/lib/server/auth";
import { VerifyPayment } from "./verify-payment";

export const metadata: Metadata = { title: "Payment status" };

type CallbackValue = string | string[] | undefined;

/**
 * Paystack can append callback parameters to the URL that already contains our
 * reference. Next.js represents repeated query keys as string[]. Accept the
 * callback only when every supplied reference agrees, rather than forwarding
 * an array to the verification API or guessing between conflicting values.
 */
function paymentReference(reference: CallbackValue, trxref: CallbackValue): string {
  const values = [reference, trxref]
    .flatMap((value) => (Array.isArray(value) ? value : value ? [value] : []))
    .filter((value): value is string => typeof value === "string" && value.length > 0);
  const unique = [...new Set(values)];
  if (unique.length !== 1 || !/^[A-Za-z0-9._=-]{6,100}$/.test(unique[0]!)) return "";
  return unique[0]!;
}

/**
 * Where the payment provider sends the customer back. Arriving here proves nothing: the page
 * asks the server, which asks the provider, whether the payment succeeded.
 */
export default async function PaymentReturn({
  params,
  searchParams,
}: {
  params: Promise<{ ws: string }>;
  searchParams: Promise<{ reference?: CallbackValue; trxref?: CallbackValue }>;
}) {
  const { ws } = await params;
  const sp = await searchParams;
  await requireWorkspace(ws);
  const reference = paymentReference(sp.reference, sp.trxref);
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6">
      <PageHeader {...intro("billing", { parents: [{ label: "Billing & Usage", href: "/app/billing" }], title: "Payment status", description: "We confirm every payment directly with the payment provider before your plan or credits change." })} />
      <VerifyPayment ws={ws} reference={reference} />
    </div>
  );
}
