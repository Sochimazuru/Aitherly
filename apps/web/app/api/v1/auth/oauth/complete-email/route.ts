import { z } from "zod";
import { auth } from "@aitherly/core";
import { publicRoute, reqMeta } from "@/lib/server/auth-http";

/** Provider gave no verified email (e.g. a private GitHub address): verify one before the account exists. */
export const POST = publicRoute(z.object({ email: z.string().max(254) }), ({ req, body }) =>
  auth.oauthSubmitEmail(req.cookies.get(auth.OAUTH_PENDING_COOKIE)?.value, body.email, reqMeta(req)));
