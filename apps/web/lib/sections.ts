/**
 * One source for how every signed-in section introduces itself: its navigation group (the breadcrumb root), title,
 * icon (the same Lucide icon as the sidebar) and one sentence on what the page actually does. Pages spread
 * `intro("key")` into <PageHeader>, so titles and explanations stay consistent and specific.
 */
import {
  LayoutDashboardIcon, FolderIcon, BriefcaseIcon, LightbulbIcon, PaletteIcon, MessageSquareIcon, WorkflowIcon, UsersIcon,
  ListChecksIcon, ActivityIcon, TrendingUpIcon, ClipboardCheckIcon, CircleUserIcon, CreditCardIcon, BellIcon, SettingsIcon, ShieldIcon,
  UploadCloudIcon, HistoryIcon, LibraryBigIcon, GraduationCapIcon, FileTextIcon, LoaderIcon, type LucideIcon,
} from "lucide-react";
import type { Crumb } from "@/components/ui";

type Group = "Workspace" | "Build a business" | "AI Agents" | "Your account" | "Blueprint" | "Academy";
interface SectionIntro { group: Group; groupHref?: string; title: string; icon: LucideIcon; description: string }

export const SECTIONS = {
  bpNew: { group: "Blueprint", groupHref: "/dashboard", title: "New blueprint", icon: UploadCloudIcon, description: "Upload a reference video or paste a link, and get the production plan behind it." },
  bpJob: { group: "Blueprint", groupHref: "/dashboard", title: "Taking it apart", icon: LoaderIcon, description: "Your video is being analysed. You can leave this page; it keeps going." },
  bpView: { group: "Blueprint", groupHref: "/dashboard", title: "Blueprint", icon: FileTextIcon, description: "The production package: structure, characters, shots, prompts, voiceover and edit notes." },
  bpHistory: { group: "Blueprint", groupHref: "/dashboard", title: "History", icon: HistoryIcon, description: "Every breakdown and blueprint you've made. Re-download a package or delete a video at any time." },
  bpLibrary: { group: "Blueprint", groupHref: "/dashboard", title: "Library", icon: LibraryBigIcon, description: "Ready blueprints, analysed once and shared with everyone. Student Pro opens them all; otherwise unlock one for half a credit." },
  bpAcademy: { group: "Academy", title: "Cohort dashboard", icon: GraduationCapIcon, description: "Seats, this month's usage per student and the curriculum collections your cohort works from." },
  bpBilling: { group: "Your account", title: "Credits & Billing", icon: CreditCardIcon, description: "Your plan, your blueprint credits, and buying more in naira with Paystack." },
  overview: { group: "Workspace", title: "Overview", icon: LayoutDashboardIcon, description: "Where your business stands and what to do next." },
  projects: { group: "Workspace", title: "Projects", icon: FolderIcon, description: "Each project is one business idea with its own brief, research, designs and launch page. Open one to keep building it." },
  project: { group: "Build a business", title: "Project Overview", icon: BriefcaseIcon, description: "The business in one place: its brief, the assumptions you are testing, progress and the next step." },
  founder: { group: "Build a business", title: "Founder Intelligence", icon: LightbulbIcon, description: "Research the opportunity, validate the idea, work out the numbers and strategy, and keep what you learn." },
  design: { group: "Build a business", title: "Design Studio", icon: PaletteIcon, description: "Turn a project into real screens: set the brand, generate screens, preview them and refine saved versions." },
  agents: { group: "AI Agents", groupHref: "/app/agents", title: "Agent Workspace", icon: MessageSquareIcon, description: "Ask one specialist or the whole team for help, and follow each conversation and its results." },
  workflows: { group: "AI Agents", groupHref: "/app/agents", title: "Workflows", icon: WorkflowIcon, description: "Coordinate several specialists in stages towards one outcome. You see the steps and the credit estimate before it starts." },
  specialists: { group: "AI Agents", groupHref: "/app/agents", title: "Specialists", icon: UsersIcon, description: "Browse the AI specialists available to your workspace, see what each one does and what it costs, and switch them on or off." },
  tasks: { group: "AI Agents", groupHref: "/app/agents", title: "Tasks", icon: ListChecksIcon, description: "Follow-up work your agents proposed or you assigned, from to-do to done." },
  activity: { group: "AI Agents", groupHref: "/app/agents", title: "Activity", icon: ActivityIcon, description: "Every agent run in this workspace: what ran, its result, the credits it used and anything it is waiting for." },
  growth: { group: "Build a business", title: "Growth", icon: TrendingUpIcon, description: "Reach your first customers: landing pages, a consented waitlist and personal outreach you send yourself." },
  approvals: { group: "Build a business", title: "Approvals", icon: ClipboardCheckIcon, description: "Agents stop here before anything consequential, such as publishing or messaging. Nothing happens until an owner or admin decides." },
  profile: { group: "Your account", title: "Profile", icon: CircleUserIcon, description: "Your name and title as your team sees them." },
  billing: { group: "Your account", title: "Billing & Usage", icon: CreditCardIcon, description: "Your plan, the credits you have, where they went, and buying more." },
  notifications: { group: "Your account", title: "Notifications", icon: BellIcon, description: "Runs, approvals, sign-ups, credits and team changes that need your attention." },
  settings: { group: "Your account", title: "Settings", icon: SettingsIcon, description: "Workspace name, members and invitations, AI keys and data controls." },
  security: { group: "Your account", title: "Security", icon: ShieldIcon, description: "How you sign in, where you are signed in, and your account's security history." },
} satisfies Record<string, SectionIntro>;

export type SectionKey = keyof typeof SECTIONS;

/** Header props for a section: breadcrumb (group → optional parents → page), icon, title and description. */
export function intro(key: SectionKey, opts: { parents?: Crumb[]; title?: string; description?: string } = {}) {
  const s: SectionIntro = SECTIONS[key];
  const crumbs: Crumb[] = [{ label: s.group, href: s.groupHref }, ...(opts.parents ?? []), { label: opts.title ?? s.title }];
  return { crumbs, icon: s.icon, title: opts.title ?? s.title, description: opts.description ?? s.description };
}

/** Shared phrase for the difference people ask about most. */
export const SPECIALIST_VS_WORKFLOW = {
  specialist: "One expert, one task. Ask a specialist a focused question and get one deliverable back.",
  workflow: "Several specialists in stages, with a quality check at the end. Use it for an outcome bigger than one task.",
  cost: "Credits are held when work starts and you pay only for what it used. Publishing or messaging always waits for your approval.",
};
