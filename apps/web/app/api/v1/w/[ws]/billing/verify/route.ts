import { z } from "zod";
import { AppError, payments } from "@aitherly/core";
import { withTx } from "@aitherly/db";
import { route } from "@/lib/server/api";

const Body = z.object({ reference: z.string().regex(/^[A-Za-z0-9._=-]{6,100}$/) });

/** Return-page verification: asks the provider directly. The redirect itself proves nothing. */
export const POST = route({ action: "billing.read", body: Body }, async ({ principal, body }) => {
  const owns = await withTx({ role: "app_billing", workspaceId: principal.workspaceId }, (tx) =>
    tx.maybe("SELECT 1 FROM billing.payment WHERE reference = $1", [body.reference]));
  if (!owns) throw new AppError("not_found", "Payment not found");
  return payments.confirmPayment(body.reference, "return");
});
