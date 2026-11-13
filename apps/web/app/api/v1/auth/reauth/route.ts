import { z } from "zod";
import { auth } from "@aitherly/core";
import { accountRoute, reqMeta } from "@/lib/server/auth-http";

export const POST = accountRoute(z.object({ password: z.string().max(256) }), ({ req, body, token }) => auth.reauthenticate(token, body.password, reqMeta(req)));
