import type { NextRequest } from "next/server";
import { z } from "zod";
import { auth, AppError } from "@aitherly/core";
import { accountRoute } from "@/lib/server/auth-http";

/** Disconnect Google or GitHub. Refused if it would leave no way to sign in. */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  return accountRoute(z.object({}), async ({ token }) => {
    if (provider !== "google" && provider !== "github") throw new AppError("not_found", "Unknown provider");
    return auth.disconnect(token, provider);
  })(req);
}
