import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@aitherly/core";
import { afterSignIn, publicRoute, reqMeta, setSession } from "@/lib/server/auth-http";

export const POST = publicRoute(z.object({ token: z.string().min(20).max(100), password: z.string().max(256) }), async ({ req, body }) => {
  const s = await auth.resetPassword(body.token, body.password, reqMeta(req));
  return setSession(NextResponse.json({ status: "ok", redirect: afterSignIn(s) }, { headers: { "Cache-Control": "no-store" } }), req, s);
});
