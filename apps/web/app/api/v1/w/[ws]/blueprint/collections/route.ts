import { z } from "zod";
import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { blueprint } from "@aitherly/module-blueprint";

export const POST = route({ action: "workspace.update", body: z.object({ name: z.string().min(1).max(120), description: z.string().max(1000).optional() }) },
  async ({ principal, body }) => wsTx(principal, "app_blueprint", (tx) => blueprint.createCollection(tx, principal, body.name, body.description)));
