import { route } from "@/lib/server/api";
import { agentsService } from "@aitherly/module-agents";
export const GET = route({ action: "project.read" }, async () => agentsService.registry());
