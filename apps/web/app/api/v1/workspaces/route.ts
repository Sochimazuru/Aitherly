import type { NextRequest } from "next/server";
import { z } from "zod";
import { AppError, createWorkspace, listUserWorkspaces } from "@aitherly/core";
import { authUser, errorResponse, json } from "@/lib/server/api";

export async function GET(req: NextRequest) {
  try {
    const u = await authUser(req);
    if (!u) throw new AppError("unauthenticated", "Sign in to continue");
    return json(await listUserWorkspaces(u.user_id));
  } catch (e) { return errorResponse(e); }
}

export async function POST(req: NextRequest) {
  try {
    const u = await authUser(req);
    if (!u) throw new AppError("unauthenticated", "Sign in to continue");
    if (req.headers.get("sec-fetch-site") !== "same-origin") throw new AppError("bad_origin", "Cross-site request refused");
    const { name } = z.object({ name: z.string().trim().min(1).max(80) }).parse(await req.json());
    const ws = await createWorkspace(u.user_id, name, "team", "starter");
    return json({ ...ws, redirect: `/w/${ws.slug}/onboarding` }, 201);
  } catch (e) { return errorResponse(e); }
}
