import type { Metadata } from "next";
import { SiteHeader, Container } from "@/components/site/marketing";
import { BlueprintViewer } from "@/components/blueprint/viewer";
import { PlaneCta } from "@/components/plane-cta";
import sample from "@/lib/sample-blueprint.json";

export const metadata: Metadata = { title: { absolute: "Sample blueprint · Aitherly Blueprint" }, description: "See exactly what a blueprint contains: retention anatomy, scenes, character bible, platform prompts, voiceover and edit notes." };

/** A real blueprint (pipeline p5) produced from Aitherly's own synthetic test video, worker/tests/fixtures/golden-90.mp4 (no third-party content). */
export default function SamplePage() {
  return (
    <>
      <SiteHeader />
      <Container className="flex flex-col gap-8 pb-24 pt-14 sm:pt-20">
        <div className="flex max-w-3xl flex-col gap-4">
          <h1 className="font-heading font-semibold text-[2.4rem] leading-[1.06] tracking-tight sm:text-6xl">Sample blueprint</h1>
          <p className="text-muted-foreground leading-relaxed">This is what you receive. We made it with Aitherly Blueprint from our own short test video, so every scene, character and prompt below is real output. A full-length reference video gets the same treatment in more depth.</p>
        </div>
        <BlueprintViewer payload={sample} kind="blueprint" links={{}} storageKey="sample" />
        <div><PlaneCta href="/login?mode=new" label="Start blueprinting" hoverLabel="Let's make it happen." size="lg" /></div>
      </Container>
    </>
  );
}
