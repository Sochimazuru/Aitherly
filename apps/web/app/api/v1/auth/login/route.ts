import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@aitherly/core";
import { afterSignIn, publicRoute, reqMeta, setSession } from "@/lib/server/auth-http";

const Body = z.object({ email: z.string().max(254), password: z.string().max(256), returnTo: z.string().max(200).optional() });
export const POST = publicRoute(Body, async ({ req, body }) => {
  const s = await auth.login(body, reqMeta(req));
  const returnTo = body.returnTo && /^\/(app|dashboard)(\/[A-Za-z0-9/_-]*)?$/.test(body.returnTo) ? body.returnTo : "/app";
  return setSession(NextResponse.json({ redirect: afterSignIn(s, returnTo) }, { headers: { "Cache-Control": "no-store" } }), req, s);
});
