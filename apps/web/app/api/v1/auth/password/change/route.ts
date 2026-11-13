import { z } from "zod";
import { auth } from "@aitherly/core";
import { accountRoute, reqMeta } from "@/lib/server/auth-http";

export const POST = accountRoute(z.object({ current: z.string().max(256).optional(), next: z.string().max(256) }), ({ req, body, token }) => auth.changePassword(token, body, reqMeta(req)));
