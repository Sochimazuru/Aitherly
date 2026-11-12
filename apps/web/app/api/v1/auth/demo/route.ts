import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { DemoIdentityProvider, signIn, createWorkspace, listUserWorkspaces, SESSION_COOKIE, SESSION_TTL_DAYS, AppError } from "@aitherly/core";
import { ensurePlatform } from "@aitherly/platform";
import { errorResponse } from "@/lib/server/api";

const Body = z.union([
  z.object({ userId: z.string().uuid() }),
  z.object({ newAccount: z.object({ name: z.string().trim().min(1).max(80), email: z.string().trim().email().max(200) }) }),
]);

/** Development-only demo sign-in. DemoIdentityProvider refuses to exist in production. */
export async function POST(req: NextRequest) {
  try {
    await ensurePlatform();
    if (req.headers.get("sec-fetch-site") && req.headers.get("sec-fetch-site") !== "same-origin") throw new AppError("bad_origin", "Cross-site request refused");
    const idp = new DemoIdentityProvider();
    const body = Body.parse(await req.json());
    const assertion = await idp.verify(body);
    const { token, userId, created } = await signIn(assertion);
    let workspaces = await listUserWorkspaces(userId);
    if (!workspaces.length) {
      await createWorkspace(userId, `${assertion.name.split(" ")[0]}'s workspace`, "personal", "starter");
      workspaces = await listUserWorkspaces(userId);
    }
    const ws = workspaces[0];
    const res = NextResponse.json({ redirect: ws.onboarded_at ? "/app" : "/app/onboarding", created });
    res.cookies.set("aitherly_ws", ws.slug, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 90 });
    res.cookies.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: req.nextUrl.protocol === "https:", path: "/", maxAge: SESSION_TTL_DAYS * 86400 });
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
