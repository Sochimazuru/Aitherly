import { z } from "zod";
import { auth } from "@aitherly/core";
import { accountRoute } from "@/lib/server/auth-http";

/** Saves the signed-in user's product-tour progress (status and step). Scoped to the session's user. */
export const POST = accountRoute(
  z.object({ status: z.enum(["pending", "in_progress", "completed", "skipped"]), step: z.number().int().min(0).max(50) }),
  async ({ token, body }) => auth.setTourState(token, body),
);
