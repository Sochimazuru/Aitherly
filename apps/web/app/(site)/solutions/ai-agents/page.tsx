import type { Metadata } from "next";
import { SolutionPage, SurfaceCard } from "@/components/site/solution-page";

export const metadata: Metadata = { title: "AI Agents", description: "Delegate structured work to AI agents, follow every step live and approve anything consequential before it happens." };

export default function Page() {
  return <SolutionPage s={{
    key: "ai-agents",
    eyebrow: "AI Agents",
    title: "Delegate the work. Keep the decisions.",
    body: "Agents take on research, planning and drafting against your venture's context. You see every step as it runs, what it costs, and you approve anything that would act on your behalf.",
    aside: <SurfaceCard title="Launch plan run" rows={[
      { label: "Read the brief", value: "Done" },
      { label: "Rank assumptions", value: "Done" },
      { label: "Draft the plan", value: "Running", tone: "live" },
      { label: "Publish page", value: "Needs approval", tone: "off" },
    ]} />,
    features: [
      { title: "Conversations with context", body: "Each thread knows the venture it belongs to, so you do not re-explain the business every time." },
      { title: "Live, step by step", body: "Runs stream their progress. You can leave and return; the event history is kept." },
      { title: "Approvals before action", body: "Consequential tools pause the run and ask. You see what will happen and decide." },
      { title: "Transparent credits", body: "A run reserves credits before it starts, charges for the steps it completed and releases the rest." },
      { title: "Cancel and retry", body: "Stop a run at any point and retry it when you are ready. A run that resumes after a pause replays finished steps instead of paying for them again." },
      { title: "Bring your own key", body: "Connect your own provider key on eligible plans. If that key fails, the run fails clearly; it never falls back to ours silently." },
    ],
    stepsTitle: "What delegating looks like.",
    steps: [
      { title: "Ask in a thread", body: "Describe the outcome you want, such as a launch plan for the next four weeks." },
      { title: "Review the estimate", body: "See which agent will run and the credits it reserves before anything starts." },
      { title: "Follow along", body: "Watch steps complete, read partial output and inspect any tool call." },
      { title: "Approve what matters", body: "When the agent wants to publish or change something, it waits in your approvals inbox." },
    ],
    boundaries: [
      "Agents never send email or messages to contacts.",
      "Agents cannot publish anything without an approval from someone allowed to give it.",
      "A failing workspace key fails the run instead of quietly using platform credits.",
    ],
  }} />;
}
