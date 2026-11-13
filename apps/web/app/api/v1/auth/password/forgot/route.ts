import { z } from "zod";
import { auth } from "@aitherly/core";
import { publicRoute, reqMeta } from "@/lib/server/auth-http";

/** Same response for every address. */
export const POST = publicRoute(z.object({ email: z.string().max(254) }), ({ req, body }) => auth.requestPasswordReset(body.email, reqMeta(req)));
