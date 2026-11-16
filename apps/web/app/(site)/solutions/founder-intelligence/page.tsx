import type { Metadata } from "next";
import { SolutionPage, SurfaceCard } from "@/components/site/solution-page";

export const metadata: Metadata = { title: "Founder Intelligence", description: "Validate an idea and its numbers before you build: tracked assumptions, a market map, simulated buyer objections and deterministic unit economics." };

export default function Page() {
  return <SolutionPage s={{
    key: "founder-intelligence",
    eyebrow: "Founder Intelligence",
    title: "Know what you are betting on before you build it.",
    body: "Turn an idea into a brief, the brief into assumptions you can test, and the assumptions into numbers you can defend.",
    aside: <SurfaceCard title="Venture readiness" rows={[
      { label: "Brief and assumptions", value: "Done" },
      { label: "Market and competitors", value: "Done" },
      { label: "Unit economics", value: "Done" },
      { label: "Buyer panel", value: "Running", tone: "live" },
    ]} />,
    features: [
      { title: "A structured brief", body: "Problem, customer, solution, market, business model and differentiation in one versioned record that the rest of the workspace builds on." },
      { title: "Tracked assumptions", body: "Every belief becomes an assumption with a category, a confidence level and the evidence you have recorded for it." },
      { title: "Simulated buyer panel", body: "A panel of synthetic buyers reacts to your offer and price, and surfaces the objections worth exploring with real customers." },
      { title: "Unit economics", body: "Margin, customer acquisition cost, payback and lifetime value are calculated from your inputs with deterministic formulas you can inspect." },
      { title: "Market map", body: "Segments, alternatives and positioning gathered into one view you can refine as you learn." },
      { title: "A plan you can act on", body: "A launch plan built from the brief, the evidence and the numbers, with the riskiest assumptions first." },
    ],
    stepsTitle: "A typical afternoon with an idea.",
    steps: [
      { title: "Write or paste the idea", body: "Start from a sentence. Guided onboarding turns it into a first brief you can edit." },
      { title: "Surface the assumptions", body: "Aitherly drafts the beliefs your idea rests on. You keep, edit or discard each one." },
      { title: "Pressure-test with the panel", body: "Simulated buyers raise objections about price, trust and switching costs. Each becomes something to check with a real person." },
      { title: "Check the numbers", body: "Enter price and costs. The calculators show whether the business works and which input matters most." },
    ],
    boundaries: [
      "You decide what to keep, edit or discard at every step.",
      "Calculations only use the inputs you provide; they do not invent figures.",
    ],
  }} />;
}
