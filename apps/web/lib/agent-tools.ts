/**
 * Customer-facing presentation of agent tools: what each tool does for the founder, in plain words.
 * Tool keys, permissions and behaviour stay in the agent registry; only these labels reach the screen.
 */
import {
  ListPlusIcon, ArrowRightLeftIcon, Share2Icon, SaveIcon, HistoryIcon, UsersIcon, FileSearchIcon, GavelIcon, SwordsIcon,
  MessageSquareQuoteIcon, FileTextIcon, BadgeDollarSignIcon, RocketIcon, MailIcon, WrenchIcon, type LucideIcon,
} from "lucide-react";

export interface ToolInfo { title: string; description: string; icon: LucideIcon }

const TOOLS: Record<string, ToolInfo> = {
  "agents.create_tasks": { title: "Create tasks", description: "Adds the next pieces of work to your team board.", icon: ListPlusIcon },
  "agents.suggest_handoff": { title: "Suggest next step", description: "Recommends which specialist should take the work next.", icon: ArrowRightLeftIcon },
  "design.publish_share": { title: "Share a preview", description: "Publishes a read-only preview link of a design.", icon: Share2Icon },
  "design.save_screen": { title: "Save a screen", description: "Saves a generated screen to your design space.", icon: SaveIcon },
  "design.save_version": { title: "Save a version", description: "Keeps the change as a new version you can restore.", icon: HistoryIcon },
  "founder.deal_personas": { title: "Prepare customer personas", description: "Assembles the panel of customer personas for your offer.", icon: UsersIcon },
  "founder.save_analysis": { title: "Save the analysis", description: "Stores the research and analysis on your venture.", icon: FileSearchIcon },
  "founder.save_board_review": { title: "Record board feedback", description: "Stores each advisor's view of your venture.", icon: GavelIcon },
  "founder.save_competitors": { title: "Map competitors", description: "Saves the alternatives your customers use today.", icon: SwordsIcon },
  "founder.save_panel_answer": { title: "Record customer feedback", description: "Saves each persona's answer to your offer.", icon: MessageSquareQuoteIcon },
  "founder.save_plan": { title: "Prepare business plan", description: "Assembles your work into a business plan.", icon: FileTextIcon },
  "founder.save_pricing_study": { title: "Save pricing study", description: "Stores the price range your panel found acceptable.", icon: BadgeDollarSignIcon },
  "growth.publish_page": { title: "Publish landing page", description: "Publishes your page once you approve it.", icon: RocketIcon },
  "growth.save_drafts": { title: "Save drafts", description: "Saves outreach drafts for you to review and send yourself.", icon: MailIcon },
};

export function toolInfo(key: string): ToolInfo {
  return TOOLS[key] ?? { title: "Save results", description: "Saves the results of this work to your workspace.", icon: WrenchIcon };
}
