import { z } from "zod";
import { auth } from "@aitherly/core";
import { publicRoute, reqMeta } from "@/lib/server/auth-http";

export const POST = publicRoute(z.object({ email: z.string().max(254) }), ({ req, body }) => auth.resendVerification(body.email, reqMeta(req)));
