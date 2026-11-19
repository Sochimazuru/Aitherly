import Link from "next/link";
import { Button } from "@/components/ui/button";
import { FullWidthDivider } from "@/components/full-width-divider";
import { DecorIcon } from "@/components/decor-icon";
import { PlaneCta } from "@/components/plane-cta";
import { Reveal } from "@/components/ui/reveal";

/** Final conversion section (Efferd cta-2 adapted): framed, mint glow, the plane CTA and a quiet secondary action. */
export function CallToAction({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <section className="px-5 py-24 sm:px-8 lg:py-32">
      <Reveal className="relative mx-auto flex w-full max-w-3xl flex-col justify-between overflow-visible border-x">
        <FullWidthDivider className="-top-px" />
        <DecorIcon position="top-left" className="size-4" />
        <DecorIcon position="top-right" className="size-4" />
        <div className="relative overflow-hidden border-b px-5 py-14 text-center sm:px-10">
          <div aria-hidden="true" className="cta-glow pointer-events-none absolute inset-0" />
          <h2 className="relative font-heading font-semibold text-3xl tracking-tight md:text-5xl">Stop guessing. Get the plan. Ship the video.</h2>
          <p className="relative mx-auto mt-4 max-w-md text-balance text-muted-foreground text-sm md:text-base">Try the free Breakdown and judge the quality yourself.</p>
        </div>
        <div className="flex flex-col items-center justify-center gap-3 bg-secondary/40 p-5 sm:flex-row">
          <PlaneCta href={signedIn ? "/dashboard" : "/login?mode=new"} label={signedIn ? "Open your dashboard" : "Start blueprinting"} hoverLabel="Let's make it happen." size="lg" />
          <Button asChild variant="outline" className="h-12 rounded-full px-6"><Link href="/sample">See a sample blueprint</Link></Button>
        </div>
        <DecorIcon position="bottom-left" className="size-4" />
        <DecorIcon position="bottom-right" className="size-4" />
        <FullWidthDivider className="-bottom-px" />
      </Reveal>
    </section>
  );
}
