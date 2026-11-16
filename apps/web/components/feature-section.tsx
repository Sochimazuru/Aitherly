import type React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { DecorIcon } from "@/components/decor-icon";
import { Reveal } from "@/components/ui/reveal";
import { CompassIcon, SearchCheckIcon, SwordsIcon, BadgeDollarSignIcon, FileTextIcon, PenToolIcon, WorkflowIcon, HistoryIcon } from "lucide-react";

type Feature = { title: string; icon: React.ReactNode; description: string; href: string };

/** Capabilities grid (Efferd features-4 adapted). Only capabilities that exist in the product. */
export function FeatureSection({ id }: { id?: string }) {
  return (
    <section id={id} className="mx-auto flex w-full max-w-6xl flex-col gap-14 px-5 py-24 sm:px-8 lg:py-32">
      <Reveal className="mx-auto max-w-2xl space-y-3 text-center">
        <span className="text-spruce text-xs uppercase tracking-[0.18em]">Capabilities</span>
        <h2 className="font-heading font-medium text-3xl tracking-tight md:text-5xl">Everything an idea needs to grow up.</h2>
        <p className="text-muted-foreground text-sm leading-relaxed md:text-base">From the first question about your market to the screens you show your first customers, each step builds on the last.</p>
      </Reveal>
      <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((f, i) => (
          <Reveal key={f.title} className="h-full" delay={(i % 4) * 70}>
            <FeatureCard feature={f} />
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function FeatureCard({ feature, className, ...props }: React.ComponentProps<"a"> & { feature: Feature }) {
  return (
    <Link href={feature.href}
      className={cn(
        "group relative flex h-full flex-col justify-between gap-6 bg-background px-6 pt-8 pb-6 transition-colors duration-300",
        "bg-[radial-gradient(50%_80%_at_25%_0%,rgb(255_255_255/0.06),transparent)] hover:bg-[radial-gradient(60%_90%_at_25%_0%,rgb(111_181_154/0.14),transparent)]",
        className)}
      {...(props as object)}>
      <div className="absolute -inset-y-4 -left-px w-px bg-border" />
      <div className="absolute -inset-y-4 -right-px w-px bg-border" />
      <div className="absolute -inset-x-4 -top-px h-px bg-border" />
      <div className="absolute -right-4 -bottom-px -left-4 h-px bg-border" />
      <DecorIcon className="size-3.5" position="top-left" />
      <div className={cn("relative z-10 flex w-fit items-center justify-center rounded-lg border bg-secondary/40 p-3 transition-colors duration-300 group-hover:border-spruce/40",
        "[&_svg]:size-5 [&_svg]:stroke-[1.5] [&_svg]:text-foreground group-hover:[&_svg]:text-spruce")}>{feature.icon}</div>
      <div className="relative z-10 space-y-2">
        <h3 className="font-heading font-medium text-base text-foreground">{feature.title}</h3>
        <p className="text-muted-foreground text-[13px] leading-relaxed">{feature.description}</p>
      </div>
    </Link>
  );
}

const FEATURES: Feature[] = [
  { title: "Founder Intelligence", icon: <CompassIcon />, href: "/solutions/founder-intelligence", description: "One place to explore an idea, test it and decide what to do next." },
  { title: "Research and validation", icon: <SearchCheckIcon />, href: "/solutions/founder-intelligence", description: "Map the market, the customer segments and the risks before you spend months building." },
  { title: "Competitor exploration", icon: <SwordsIcon />, href: "/solutions/founder-intelligence", description: "See the alternatives your customers already use and where you can win." },
  { title: "Pricing and offer", icon: <BadgeDollarSignIcon />, href: "/solutions/founder-intelligence", description: "Pressure-test a price with a buyer panel and shape an offer people understand." },
  { title: "Business planning", icon: <FileTextIcon />, href: "/solutions/founder-intelligence", description: "Turn your brief, numbers and strategy into a plan you can share and keep improving." },
  { title: "Product design", icon: <PenToolIcon />, href: "/solutions/design-studio", description: "Generate real screens from your brief, then refine them in a visual editor." },
  { title: "AI-assisted work", icon: <WorkflowIcon />, href: "/solutions/ai-agents", description: "Hand research, drafting and planning to agents, and approve anything important." },
  { title: "Run history", icon: <HistoryIcon />, href: "/solutions/ai-agents", description: "Every agent run is recorded, so you can see what was done, when and why." },
];
