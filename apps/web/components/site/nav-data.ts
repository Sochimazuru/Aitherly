/** Shared public-site navigation data (plain module so server and client components can both import it). */
export const SOLUTIONS = [
  { href: "/solutions/founder-intelligence", label: "Founder Intelligence", body: "Validate the idea and the numbers" },
  { href: "/solutions/design-studio", label: "Design Studio", body: "Turn the idea into real screens" },
  { href: "/solutions/ai-agents", label: "AI Agents", body: "Delegate structured work, stay in control" },
  { href: "/solutions/growth", label: "Growth", body: "Landing pages, waitlists, first outreach" },
];
export const CTA_GRADIENT = { background: "linear-gradient(to bottom, #2B2B2B, #101010)" };

/** Aitherly's official social accounts (owner-supplied). Do not add accounts that are not listed here. */
export const SOCIAL = [
  { id: "x", name: "X", handle: "@theAitherly", href: "https://x.com/theAitherly" },
  { id: "instagram", name: "Instagram", handle: "@theaitherly", href: "https://www.instagram.com/theaitherly/" },
  { id: "linkedin", name: "LinkedIn", handle: "Aitherly", href: "https://www.linkedin.com/company/146974590" },
] as const;
