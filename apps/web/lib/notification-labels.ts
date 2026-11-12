/** Mirrors NOTIFICATION_CATEGORIES in @aitherly/core (kept client-safe: no server package import). */
type NotificationCategory = "runs" | "approvals" | "founder" | "design" | "growth" | "projects" | "billing" | "team" | "system";

export const CATEGORY_LABEL: Record<NotificationCategory, string> = {
  runs: "Agent runs", approvals: "Approvals", founder: "Founder", design: "Design", growth: "Growth",
  projects: "Milestones", billing: "Credits", team: "Team", system: "System",
};
export const CATEGORY_HINT: Record<NotificationCategory, string> = {
  runs: "Runs you started: started, finished, failed or stopped",
  approvals: "Decisions waiting for you and the outcome of your requests",
  founder: "Founder analyses that finished",
  design: "Screen generation and exports that are ready",
  growth: "New waitlist sign-ups",
  projects: "Milestones such as a page going live",
  billing: "Low credit balance warnings",
  team: "Invitations, role changes and members leaving",
  system: "Important notices about your workspace",
};
