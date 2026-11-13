import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@aitherly/core";
import { afterSignIn, publicRoute, reqMeta, setSession } from "@/lib/server/auth-http";

const Body = z.object({ token: z.string().min(20).max(100), kind: z.enum(["signup", "email", "oauth"]).default("signup") });
/** Confirms an emailed link. Sign-up and OAuth sign-up links sign the user in; email changes do not. */
export const POST = publicRoute(Body, async ({ req, body }) => {
  if (body.kind === "email") return { ...(await auth.confirmEmailChange(body.token)), redirect: "/app/settings/security" };
  const s = body.kind === "oauth" ? await auth.confirmOAuthSignup(body.token, reqMeta(req)) : await auth.verifyEmail(body.token, reqMeta(req));
  return setSession(NextResponse.json({ status: "ok", redirect: afterSignIn(s) }, { headers: { "Cache-Control": "no-store" } }), req, s);
});
