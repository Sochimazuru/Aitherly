"use client";
/**
 * Public site header (Efferd header-2 adapted): Products dropdown, Pricing, FAQ, Contact, Sign in and the primary
 * "Start blueprinting" CTA. Once the page scrolls, the bar settles into a floating rounded panel.
 * The Products menu opens on hover, click and keyboard focus; arrow keys move between items and Escape closes it.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon, FileTextIcon, ScanSearchIcon, LibraryBigIcon, GraduationCapIcon, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/logo";
import { useScroll } from "@/hooks/use-scroll";
import { Button } from "@/components/ui/button";
import { MobileNav } from "@/components/mobile-nav";
import { PlaneCta } from "@/components/plane-cta";

export const products: { label: string; href: string; description: string; icon: LucideIcon }[] = [
  { label: "Blueprint", href: "/#how-it-works", description: "The full production plan behind any video", icon: FileTextIcon },
  { label: "Free Breakdown", href: "/pricing", description: "A shot-by-shot report, no card required", icon: ScanSearchIcon },
  { label: "Sample blueprint", href: "/sample", description: "See exactly what you receive", icon: LibraryBigIcon },
  { label: "For academies", href: "/pricing#academy", description: "Seats, cohort dashboard, curriculum collections", icon: GraduationCapIcon },
];
export const navLinks = [
  { label: "Pricing", href: "/pricing" },
  { label: "FAQ", href: "/faq" },
  { label: "Contact", href: "/contact" },
];

function ProductsMenu() {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);
  const items = () => Array.from(wrap.current?.querySelectorAll<HTMLAnchorElement>("[data-product-item]") ?? []);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { setOpen(false); button.current?.focus(); return; }
    const list = items(); const i = list.indexOf(document.activeElement as HTMLAnchorElement);
    if (e.key === "ArrowDown") { e.preventDefault(); if (!open) setOpen(true); requestAnimationFrame(() => items()[(i + 1) % Math.max(1, items().length)]?.focus()); }
    if (e.key === "ArrowUp") { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus(); }
  };
  const enter = () => { if (closeTimer.current) clearTimeout(closeTimer.current); setOpen(true); };
  const leave = () => { closeTimer.current = setTimeout(() => setOpen(false), 120); };
  return (
    <div ref={wrap} className="relative" onMouseEnter={enter} onMouseLeave={leave} onKeyDown={onKey}
      onBlur={(e) => { if (!wrap.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <Button ref={button} size="sm" variant="ghost" aria-expanded={open} aria-haspopup="true" aria-controls="products-menu"
        onClick={() => setOpen((o) => !o)} className={cn("gap-1 text-muted-foreground hover:text-foreground", open && "text-foreground")}>
        Products<ChevronDownIcon className={cn("size-3.5 transition-transform duration-200", open && "rotate-180")} />
      </Button>
      <div id="products-menu"
        className={cn("absolute left-1/2 top-full z-50 w-[440px] -translate-x-1/2 pt-3 transition-[opacity,transform] duration-200 ease-out",
          open ? "visible translate-y-0 opacity-100" : "invisible -translate-y-1 opacity-0")}>
        <ul className="grid gap-1 rounded-2xl border bg-popover/95 p-2 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.9)] backdrop-blur-md">
          {products.map((p) => (
            <li key={p.href}>
              <Link href={p.href} data-product-item tabIndex={open ? 0 : -1}
                className="group flex items-start gap-3 rounded-xl px-3 py-2.5 outline-none transition-colors hover:bg-secondary focus-visible:bg-secondary">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-background transition-colors group-hover:border-spruce/40 group-focus-visible:border-spruce/40">
                  <p.icon className="size-4 text-spruce" />
                </span>
                <span className="flex flex-col"><span className="text-sm font-medium text-foreground">{p.label}</span><span className="text-[13px] text-muted-foreground">{p.description}</span></span>
              </Link>
            </li>
          ))}
          <li className="mt-1 border-t px-3 pt-2.5 pb-1.5"><Link href="/#how-it-works" data-product-item tabIndex={open ? 0 : -1} className="text-[13px] text-muted-foreground transition-colors hover:text-foreground">How it works, in four moves</Link></li>
        </ul>
      </div>
    </div>
  );
}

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
          <ProductsMenu />
          {navLinks.map((link) => (
            <Button asChild key={link.href} size="sm" variant="ghost" className="text-muted-foreground hover:text-foreground">
              <Link href={link.href}>{link.label}</Link>
            </Button>
          ))}
        </div>
        <div className="hidden items-center gap-2 lg:flex">
          {signedIn ? (
            <PlaneCta href="/dashboard" label="Open dashboard" hoverLabel="Let's make it happen." />
          ) : (
            <>
              <Button asChild size="sm" variant="outline" className="rounded-full px-4"><Link href="/login">Sign in</Link></Button>
              <PlaneCta href="/login?mode=new" label="Start blueprinting" hoverLabel="Let's make it happen." />
            </>
          )}
        </div>
        <MobileNav signedIn={signedIn} />
      </nav>
    </header>
  );
}
