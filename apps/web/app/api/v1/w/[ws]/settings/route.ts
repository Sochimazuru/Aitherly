import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { z } from "zod";
import { updateWorkspace } from "@aitherly/core";

export const PATCH = route({ action: "workspace.update", body: z.object({ name: z.string().trim().min(1).max(80).optional(), onboarded: z.boolean().optional(), boardLenses: z.array(z.enum(["economics", "contrarian", "craft", "risk", "customer"])).min(2).max(5).optional() }) },
  async ({ principal, body }) => {
    await wsTx(principal, "app_core", (tx) => updateWorkspace(tx, principal, { name: body.name, onboarded: body.onboarded, settings: body.boardLenses ? { boardLenses: body.boardLenses } : undefined }));
    return { ok: true };
  });
