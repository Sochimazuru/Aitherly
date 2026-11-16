"use client";
/**
 * Public site header (Efferd header-2 adapted): a full-width bar that, once the page scrolls, settles into a floating
 * rounded panel. Focused navigation, Sign in, and the primary "Start building" CTA. Every link is a real route.
 */
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/logo";
import { useScroll } from "@/hooks/use-scroll";
import { Button } from "@/components/ui/button";
import { MobileNav } from "@/components/mobile-nav";
import { PlaneCta } from "@/components/plane-cta";

export const navLinks = [
  { label: "Product", href: "/product" },
  { label: "Founder Intelligence", href: "/solutions/founder-intelligence" },
  { label: "Design", href: "/solutions/design-studio" },
  { label: "Agents", href: "/solutions/ai-agents" },
  { label: "Pricing", href: "/pricing" },
  { label: "Contact", href: "/contact" },
];

export function Header({ signedIn = false }: { signedIn?: boolean }) {
  const scrolled = useScroll(10);
  return (
    <header
      className={cn(
        "sticky top-0 z-50 mx-auto w-full max-w-6xl border-transparent border-b md:rounded-xl md:border md:transition-all md:duration-300 md:ease-out",
        scrolled && "border-border bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/60 md:top-3 md:max-w-5xl md:shadow-[0_10px_40px_-12px_rgb(0_0_0/0.8)]",
      )}
    >
      <nav className={cn("flex h-16 w-full items-center justify-between px-4 md:h-14 md:transition-all md:ease-out", scrolled && "md:px-3")} aria-label="Main">
        <Link className="rounded-md p-1.5 text-foreground transition-colors hover:bg-secondary" href="/" aria-label="Aitherly home">
          <Logo size={22} />
        </Link>
        <div className="hidden items-center gap-1 lg:flex">
          {navLinks.map((link) => (
            <Button asChild key={link.href} size="sm" variant="ghost" className="text-muted-foreground hover:text-foreground">
              <Link href={link.href}>{link.label}</Link>
            </Button>
          ))}
        </div>
        <div className="hidden items-center gap-2 lg:flex">
          {signedIn ? (
            <PlaneCta href="/app" label="Open workspace" hoverLabel="Back to building" />
          ) : (
            <>
              <Button asChild size="sm" variant="ghost"><Link href="/login">Sign in</Link></Button>
              <PlaneCta href="/login?mode=new" />
            </>
          )}
        </div>
        <MobileNav signedIn={signedIn} />
      </nav>
    </header>
  );
}
