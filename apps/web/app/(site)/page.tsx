import type { Metadata } from "next";
import Link from "next/link";
import { UploadCloudIcon, ScissorsIcon, FileTextIcon, SparklesIcon, CheckIcon, MinusIcon } from "lucide-react";
import { getUser } from "@/lib/server/auth";
import { Header } from "@/components/header";
import { PlaneCta } from "@/components/plane-cta";
import { CallToAction } from "@/components/cta";
import { FullWidthDivider } from "@/components/full-width-divider";
import { Reveal } from "@/components/ui/reveal";
import { LazyVideo } from "@/components/site/lazy-video";

// Copy: docs/New_version/03-WEBSITE-COPY.md (verbatim; wording changes are the owner's).
export const metadata: Metadata = {
  title: { absolute: "Aitherly Blueprint: the plan behind any video, in naira" },
  description: "Upload any video and get the full production plan behind it: the script skeleton, the character bible, and scene-by-scene prompts for Veo, Kling, Hailuo or CapCut. Ship yours in 2–3 takes instead of 10.",
};
export const dynamic = "force-dynamic";

const HEADLINE = "Every great video has a plan. Now you can see it.";
const PILLARS = [
  { title: "The plan, not just a prompt", body: "Free tools hand you a prompt and wish you luck. You get the full production package: script skeleton, character bible, shot list, per-platform prompts, voiceover spec, edit notes." },
  { title: "Why it holds attention", body: "We map the hook, the open loops and the pacing, not just what's on screen. You see why the video keeps people watching, then pour in your own topic." },
  { title: "Made for here", body: "Naira pricing, Paystack checkout, folktale and Nollywood-recap templates, WhatsApp delivery. No dollar card. No guesswork about which tool does what." },
];
const STEPS = [
  { icon: UploadCloudIcon, title: "Upload or link.", body: "Upload an mp4, mov or mkv, or paste a link to a video you have the right to analyze." },
  { icon: ScissorsIcon, title: "We take it apart.", body: "Shot by shot: the cuts, the characters, the pacing, the sound, and why it keeps people watching." },
  { icon: FileTextIcon, title: "You get the blueprint.", body: "A full production package in PDF, Markdown and JSON, with copy-paste prompts for your generator." },
  { icon: SparklesIcon, title: "You make it yours.", body: "Swap in your topic and script, generate in 2–3 takes, publish." },
];
const COLS = ["Free Gemini / ChatGPT", "Video-to-prompt sites", "vidIQ / 1of10", "Doing it manually", "Aitherly Blueprint"];
const ROWS: [string, string[]][] = [
  ["What you get", ["A text description", "One generic prompt", "Ideas + analytics", "Trial and error", "The full production package"]],
  ["Why it retains viewers", ["No", "No", "Partial", "You guess", "Yes: retention anatomy"]],
  ["Character bible for consistency", ["No", "No", "No", "Painful", "Yes"]],
  ["Prompts per platform", ["Generic", "Generic", "No", "—", "Veo, Kling, Hailuo, CapCut, ElevenLabs"]],
  ["Voiceover + edit notes", ["No", "No", "No", "—", "Yes"]],
  ["Naira payments, no dollar card", ["—", "—", "No (USD)", "—", "Yes (Paystack)"]],
  ["Library of ready blueprints", ["No", "No", "No", "No", "Yes: analyzed once, reused by all"]],
  ["Built into academy courses", ["No", "No", "No", "No", "Yes"]],
];

function Cell({ v, ours }: { v: string; ours?: boolean }) {
  if (v === "No") return <span className="inline-flex items-center gap-1 text-faint"><MinusIcon className="size-3.5" aria-hidden />No</span>;
  return <span className={ours ? "font-medium text-spruce-ink" : "text-muted-foreground"}>{ours && v.startsWith("Yes") && <CheckIcon className="mr-1 inline size-3.5 text-spruce" aria-hidden />}{v}</span>;
}

export default async function Home() {
  const signedIn = !!(await getUser());
  const start = signedIn ? "/dashboard" : "/login?mode=new";
  return (
    <>
      <div className="sticky top-0 z-50 px-3 pt-3 md:pt-4"><Header signedIn={signedIn} /></div>

      <section className="relative -mt-[76px] overflow-hidden pt-[76px]" aria-label="Aitherly Blueprint">
        <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
        <div aria-hidden="true" className="hero-orb hero-orb-a" style={{ width: 720, height: 720, left: "-12%", top: "-28%" }} />
        <div aria-hidden="true" className="hero-orb hero-orb-b" style={{ width: 620, height: 620, right: "-14%", top: "8%" }} />
        <div className="relative mx-auto flex max-w-6xl flex-col items-center px-5 pt-16 pb-16 text-center sm:px-8 md:pt-24 md:pb-24">
          <span className="word-in mb-6 inline-flex items-center gap-2 rounded-full border border-spruce/30 bg-spruce/10 px-3.5 py-1.5 text-spruce-ink text-xs">
            <span className="live-dot size-1.5 rounded-full bg-spruce" />New: blueprint your first video free
          </span>
          <h1 className="max-w-4xl font-heading font-semibold text-[2.6rem] leading-[1.04] tracking-[-0.035em] sm:text-6xl lg:text-[4.5rem]">
            {HEADLINE.split(" ").map((w, i, all) => <span key={i}><span className="word-in" style={{ animationDelay: `${60 + i * 45}ms` }}>{w}</span>{i < all.length - 1 ? " " : ""}</span>)}
          </h1>
          <p className="word-in mt-6 max-w-2xl text-balance text-base text-muted-foreground leading-relaxed sm:text-lg" style={{ animationDelay: "420ms" }}>
            Upload any video and get the full production plan behind it: the script skeleton, the character bible, and scene-by-scene prompts for Veo, Kling, Hailuo or CapCut. Ship yours in 2–3 takes instead of 10.
          </p>
          <div className="word-in mt-9 flex flex-col items-center gap-3 sm:flex-row" style={{ animationDelay: "520ms" }}>
            <PlaneCta href={start} label="Start blueprinting" hoverLabel="Let's make it happen." size="lg" />
            <Link href="/sample" className="inline-flex h-12 items-center gap-2 rounded-full border px-6 text-sm font-medium text-foreground transition-colors hover:bg-secondary">See a sample blueprint</Link>
          </div>
          <p className="word-in mt-10 text-[13px] text-muted-foreground" style={{ animationDelay: "600ms" }} data-testid="trust-bar">
            Built for Nigerian creators · Pay in naira · No dollar card needed · Works with the tools you already use
          </p>
        </div>
      </section>

      <section className="relative mx-auto max-w-6xl border-x px-5 pt-4 pb-16 sm:px-8 lg:pb-24" aria-label="A remake made from an Aitherly blueprint">
        <Reveal className="overflow-hidden rounded-2xl border bg-card shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9)]">
          <LazyVideo src="/media/spring-remake.mp4" poster="/media/spring-remake-poster.jpg" className="block aspect-video w-full bg-black" eager testId="remake-video"
            label="Split screen: on top, three shots from Spring by Blender Studio; below, the same shots rebuilt with AI from an Aitherly blueprint" />
        </Reveal>
        <p className="mt-3 text-[13px] text-muted-foreground">
          Top: <em>Spring</em> by Blender Studio (CC BY 4.0, studio.blender.org). Below: the same shots rebuilt from an Aitherly blueprint with an open-source AI video model.
        </p>
      </section>

      <section className="relative mx-auto max-w-6xl border-x px-5 py-24 sm:px-8 lg:py-32">
        <FullWidthDivider position="top" />
        <Reveal className="flex max-w-3xl flex-col gap-5">
          <h2 className="font-heading font-semibold text-3xl tracking-tight md:text-5xl">Your credits are burning on guesswork.</h2>
          <p className="text-muted-foreground leading-relaxed">Regenerating the same scene four times to fix a face. Rationing credits like fuel. Searching YouTube for how the big faceless channels actually do it. Every one of those is a plan you didn&apos;t have.</p>
          <p className="text-muted-foreground leading-relaxed">Aitherly Blueprint turns any reference video into that plan (structure, characters, pacing and prompts), so every credit you spend gets you closer to the finished video.</p>
        </Reveal>
        <div className="mt-14 grid grid-cols-1 gap-4 md:grid-cols-3">
          {PILLARS.map((p, i) => (
            <Reveal key={p.title} delay={i * 80} className="flex flex-col gap-3 rounded-2xl border bg-card p-6">
              <h3 className="font-heading font-semibold text-lg">{p.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{p.body}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section id="how-it-works" className="relative mx-auto max-w-6xl scroll-mt-24 border-x px-5 py-24 sm:px-8 lg:py-32">
        <FullWidthDivider position="top" />
        <Reveal className="max-w-2xl"><h2 className="font-heading font-semibold text-3xl tracking-tight md:text-5xl">From reference video to finished video, in four moves.</h2></Reveal>
        <ol className="mt-14 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <Reveal key={s.title} delay={i * 80} className="flex flex-col gap-3 rounded-2xl border bg-card p-6">
              <span className="flex items-center gap-3"><span className="mono text-xs text-spruce">0{i + 1}</span><s.icon className="size-5 text-spruce" aria-hidden /></span>
              <h3 className="font-heading font-semibold text-lg">{s.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{s.body}</p>
            </Reveal>
          ))}
        </ol>
        <Reveal className="mt-12 overflow-hidden rounded-2xl border bg-card shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9)]">
          <LazyVideo src="/media/blueprint-demo.mp4" poster="/media/blueprint-demo-poster.jpg" className="block aspect-video w-full"
            label="Demo: a TikTok link pasted in the Aitherly dashboard, the analysis running stage by stage, and the finished blueprint" />
        </Reveal>
        <p className="mt-3 text-[13px] text-muted-foreground">Demo with sample results: a TikTok link becomes a full blueprint.</p>
        <div className="mt-10"><PlaneCta href={start} label="Start blueprinting" hoverLabel="Let's make it happen." /></div>
      </section>

      <section className="relative mx-auto max-w-6xl border-x px-5 py-24 sm:px-8 lg:py-32">
        <FullWidthDivider position="top" />
        <Reveal className="max-w-3xl"><h2 className="font-heading font-semibold text-3xl tracking-tight md:text-5xl">Free tools give you a description. We give you a production.</h2></Reveal>
        <div className="mt-12 overflow-x-auto rounded-2xl border">
          <table className="w-full min-w-[860px] text-left text-sm" data-testid="comparison">
            <thead><tr className="border-b bg-card"><th className="p-4 font-medium text-muted-foreground"><span className="sr-only">Feature</span></th>
              {COLS.map((c, i) => <th key={c} scope="col" className={`p-4 font-medium ${i === COLS.length - 1 ? "bg-spruce/10 text-spruce-ink" : "text-muted-foreground"}`}>{c}</th>)}</tr></thead>
            <tbody>{ROWS.map(([label, vals]) => (
              <tr key={label} className="border-b last:border-0"><th scope="row" className="p-4 font-medium text-foreground">{label}</th>
                {vals.map((v, i) => <td key={i} className={`p-4 ${i === vals.length - 1 ? "bg-spruce/5" : ""}`}><Cell v={v} ours={i === vals.length - 1} /></td>)}</tr>))}</tbody>
          </table>
        </div>
        <p className="mt-5 max-w-3xl text-sm text-muted-foreground">Free chatbots can describe a video. If a description is all you need, use one. Come back when you&apos;re ready to ship.</p>
      </section>

      <CallToAction signedIn={signedIn} />
    </>
  );
}
