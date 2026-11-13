import { z } from "zod";
import { auth } from "@aitherly/core";
import { publicRoute, reqMeta } from "@/lib/server/auth-http";

const Body = z.object({ email: z.string().max(254), password: z.string().max(256), name: z.string().max(80), acceptTerms: z.boolean() });
/** Always answers "check your email", whether or not the address already has an account. */
export const POST = publicRoute(Body, ({ req, body }) => auth.register(body, reqMeta(req)));
