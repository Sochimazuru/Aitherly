import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { agentsService } from "@aitherly/module-agents";
export const GET = route({ action: "project.read" }, async ({ principal }) => wsTx(principal, "app_agents", (tx) => agentsService.team(tx)));
