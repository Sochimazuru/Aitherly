import type { Metadata } from "next";
import { SolutionPage, SurfaceCard } from "@/components/site/solution-page";

export const metadata: Metadata = { title: "Design Studio", description: "Generate product screens from your brief and refine them in a visual editor with full version history." };

export default function Page() {
  return <SolutionPage s={{
    key: "design-studio",
    eyebrow: "Design Studio",
    title: "See the product before you commit to building it.",
    body: "Generate screens from the venture brief, then shape layout and copy in a visual editor. Every save is a version, so you can explore freely and always go back.",
    aside: <SurfaceCard title="Onboarding flow" rows={[
      { label: "Welcome", value: "v4" },
      { label: "Pick a time", value: "v2" },
      { label: "Confirm booking", value: "Generating", tone: "live" },
      { label: "Desktop and mobile", value: "Both" },
    ]} />,
    features: [
      { title: "Screens from the brief", body: "The studio reads the problem, customer and solution you already wrote, so first drafts start in the right place." },
      { title: "Visual editing", body: "Select an element and change its text, spacing or style directly. Edits apply to real markup, not a flat image." },
      { title: "Versions and restore", body: "Each save creates a version with a summary of what changed. Open any earlier version and restore it." },
      { title: "Desktop and mobile", body: "Preview every screen at both sizes before you share it." },
      { title: "Safe previews", body: "Screens render in a sandboxed frame with a strict content policy, isolated from your account." },
      { title: "Part of the venture", body: "Screens live next to the brief, the evidence and the plan, so the whole team sees the same product." },
    ],
    stepsTitle: "From brief to clickable screens.",
    steps: [
      { title: "Create a design space", body: "Pick the venture and the flow you want to explore, such as onboarding or checkout." },
      { title: "Generate screens", body: "The studio drafts a set of screens from your brief. Generation runs as a tracked run, with its cost shown up front." },
      { title: "Refine in the editor", body: "Adjust copy and layout, or ask for a targeted change to one element." },
      { title: "Save and restore", body: "Keep the versions that work and restore the ones you miss." },
    ],
    boundaries: [
      "Generated screens are a strong starting point that you refine, not a finished design.",
      "Previews cannot run untrusted scripts against your workspace.",
      "Nothing is published until you choose to publish it.",
    ],
  }} />;
}
