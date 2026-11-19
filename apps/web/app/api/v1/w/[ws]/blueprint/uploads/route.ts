import { z } from "zod";
import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { blueprint } from "@aitherly/module-blueprint";

/** Step 1 of an upload: validates the file and returns a one-path signed upload URL (the file never passes through Vercel). */
export const POST = route({ action: "run.start", body: z.object({ filename: z.string().min(3).max(200), size: z.number().int().positive(), title: z.string().max(200).optional() }) },
  async ({ principal, body }) => wsTx(principal, "app_blueprint", (tx) => blueprint.createUpload(tx, principal, body)));
