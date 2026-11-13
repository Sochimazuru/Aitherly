import { NextResponse } from "next/server";
import { z } from "zod";
import { auth, SESSION_COOKIE } from "@aitherly/core";
import { accountRoute } from "@/lib/server/auth-http";

export const POST = accountRoute(z.object({ confirm: z.literal("DELETE") }), async ({ token }) => {
  await auth.requestDeletion(token);
  const res = NextResponse.json({ status: "ok", redirect: "/" });
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  res.cookies.set("aitherly_ws", "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
});
