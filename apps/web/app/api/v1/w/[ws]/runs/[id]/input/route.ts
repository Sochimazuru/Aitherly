import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { provideInput } from "@aitherly/infra";
import { z } from "zod";
export const POST = route({ action: "run.start", body: z.object({ message: z.string().trim().min(1).max(4000) }) }, async ({ principal, params, body }) => {
  await wsTx(principal, "app_runtime", (tx) => provideInput(tx, params.id, body.message, principal.userId)); return { ok: true };
});
