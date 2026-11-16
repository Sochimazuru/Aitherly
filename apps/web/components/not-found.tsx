import Link from "next/link";
import { HomeIcon, LayoutDashboardIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Logo } from "@/components/logo";

/** Branded 404 (Efferd not-found-2 adapted). Works for public visitors and signed-in users alike. */
export function NotFoundPage() {
  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden px-5">
      <div aria-hidden="true" className="hero-orb hero-orb-a" style={{ width: 560, height: 560, left: "50%", top: "10%", marginLeft: -280 }} />
      <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
      <Link href="/" aria-label="Aitherly home" className="absolute top-6 left-6 text-foreground"><Logo /></Link>
      <Empty className="relative">
        <EmptyHeader>
          <EmptyTitle className="mask-b-from-20% mask-b-to-80% font-extrabold font-heading text-8xl sm:text-9xl">404</EmptyTitle>
          <EmptyDescription className="-mt-6 text-balance text-foreground/80">
            This page isn&apos;t available. The link may be out of date, or it belongs to a workspace you are not a member of.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button asChild><Link href="/"><HomeIcon data-icon="inline-start" />Go home</Link></Button>
            <Button asChild variant="outline"><Link href="/app"><LayoutDashboardIcon data-icon="inline-start" />Open my workspace</Link></Button>
          </div>
        </EmptyContent>
      </Empty>
    </div>
  );
}
