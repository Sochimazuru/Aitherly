import type { NextRequest } from "next/server";
import { AppError, updateProfile } from "@aitherly/core";
import { ProfileBody } from "@aitherly/contracts";
import { authUser, errorResponse, json } from "@/lib/server/api";

export async function PATCH(req: NextRequest) {
  try {
    const u = await authUser(req);
    if (!u) throw new AppError("unauthenticated", "Sign in to continue");
    if (req.headers.get("sec-fetch-site") !== "same-origin") throw new AppError("bad_origin", "Cross-site request refused");
    const b = ProfileBody.parse(await req.json());
    await updateProfile(u.user_id, b.displayName, b.title);
    return json({ ok: true });
  } catch (e) { return errorResponse(e); }
}
