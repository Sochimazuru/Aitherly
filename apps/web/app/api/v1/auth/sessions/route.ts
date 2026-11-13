import { z } from "zod";
import { auth } from "@aitherly/core";
import { accountRoute } from "@/lib/server/auth-http";

export const POST = accountRoute(z.object({ action: z.enum(["list", "revoke", "revoke_others"]), id: z.string().uuid().optional() }), async ({ body, token }) => {
  if (body.action === "list") return { sessions: await auth.listSessions(token) };
  return auth.revokeSessions(token, body.action === "revoke_others" ? { others: true } : { id: body.id });
});
