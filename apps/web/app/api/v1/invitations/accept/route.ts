import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@aitherly/core";
import { accountRoute } from "@/lib/server/auth-http";

/** Accepts a workspace invitation for the signed-in user (verified email must match the invitation). */
export const POST = accountRoute(z.object({ token: z.string().min(10).max(100) }), async ({ token, body }) => {
  const slug = await auth.acceptInvitation(token, body.token);
  const res = NextResponse.json({ status: "joined", redirect: `/w/${slug}` });
  res.cookies.set("aitherly_ws", slug, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 90 });
  return res;
});
