import { payments } from "@aitherly/core";
import { route } from "@/lib/server/api";

export const POST = route({ action: "billing.manage" }, async ({ principal }) => payments.cancelSubscription(principal));
