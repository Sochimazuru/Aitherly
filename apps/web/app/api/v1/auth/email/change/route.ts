import { z } from "zod";
import { auth } from "@aitherly/core";
import { accountRoute, reqMeta } from "@/lib/server/auth-http";

export const POST = accountRoute(z.object({ email: z.string().max(254) }), ({ req, body, token }) => auth.requestEmailChange(token, body.email, reqMeta(req)));
