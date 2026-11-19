import { z } from "zod";
import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { blueprint } from "@aitherly/module-blueprint";

export const GET = route({ action: "project.read" }, async ({ principal, params }) => wsTx(principal, "app_blueprint", (tx) => blueprint.collectionItems(tx, params.id)));
export const POST = route({ action: "workspace.update", body: z.object({ libraryId: z.string().uuid().optional(), blueprintId: z.string().uuid().optional() }) },
  async ({ principal, params, body }) => { await wsTx(principal, "app_blueprint", (tx) => blueprint.addToCollection(tx, params.id, body)); return { added: true }; });
