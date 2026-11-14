"use client";
/**
 * Public navigation, following the hero reference: a glass pill cluster (bg-white/10,
 * backdrop-blur-lg) with a separate gradient CTA pill on md+, and on mobile a glass
 * hamburger whose Menu/X icons morph (300 ms), a black/80 blurred backdrop (300 ms fade)
 * and a black/90 drawer that slides in over 500 ms on cubic-bezier(0.16,1,0.3,1), with
 * links staggered by 60 ms and the bottom CTA delayed 300 ms. Body scroll locks while open.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CaretDown, List, X } from "@phosphor-icons/react";
import { Logo, cx } from "@/components/ui";

import { CTA_GRADIENT, SOLUTIONS } from "./nav-data";


export function SiteNav({ signedIn, overlay = false }: { signedIn: boolean; overlay?: boolean }) {
  const [open, setOpen] = useState(false);
  const [solutions, setSolutions] = useState(false);
  const [mobileSolutions, setMobileSolutions] = useState(false);
  const path = usePathname();
  const panel = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const cta = signedIn ? { href: "/app", label: "Open workspace" } : { href: "/login?mode=new", label: "Start building" };
  // On the video hero the brand reads near-black below lg and white from lg up (reference behaviour).
  const flip = overlay ? "text-[#010101] lg:text-white" : "text-white";

  useEffect(() => { setOpen(false); setSolutions(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); toggle.current?.focus(); }
      if (e.key === "Tab" && panel.current) {
        const f = [toggle.current!, ...panel.current.querySelectorAll<HTMLElement>("a,button")];
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    const t = setTimeout(() => panel.current?.querySelector<HTMLElement>("a,button")?.focus(), 80);
    return () => { document.body.style.overflow = ""; document.removeEventListener("keydown", onKey); clearTimeout(t); };
  }, [open]);

  const active = (href: string) => path === href || path.startsWith(href + "/");
  const link = (on: boolean) => cx("rounded-full px-4 py-1.5 text-sm font-medium transition-colors", on ? "bg-white/10 text-white" : "text-white/80 hover:bg-white/10 hover:text-white");
  const mobileItems = [
    { href: "/product", label: "Product" }, { href: "/how-it-works", label: "How it works" },
    { href: "#solutions", label: "Solutions" }, { href: "/pricing", label: "Pricing" }, { href: "/faq", label: "FAQ" }, { href: "/about", label: "About" }, { href: "/contact", label: "Contact" },
  ];

  return (
    <header className={cx("z-30 w-full", overlay ? "relative" : "sticky top-0 border-b border-white/[0.06] bg-paper/85 backdrop-blur-xl")}>
      <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between px-5 py-5 sm:px-8 sm:py-6 lg:px-12">
        <Link href="/" className={cx("relative z-50 transition-colors duration-300", open ? "text-white" : flip)} aria-label="Aitherly home"><Logo size={24} /></Link>

        <div className="hidden items-stretch gap-3 md:flex">
          <nav aria-label="Main" className="flex items-center gap-1 rounded-full bg-white/10 px-1.5 py-1.5 backdrop-blur-lg">
            <Link href="/product" className={link(active("/product"))} aria-current={active("/product") ? "page" : undefined}>Product</Link>
            <Link href="/how-it-works" className={link(active("/how-it-works"))} aria-current={active("/how-it-works") ? "page" : undefined}>How it works</Link>
            <div className="relative" onMouseEnter={() => setSolutions(true)} onMouseLeave={() => setSolutions(false)}>
              <button type="button" aria-expanded={solutions} aria-haspopup="true" onClick={() => setSolutions((s) => !s)} onKeyDown={(e) => e.key === "Escape" && setSolutions(false)}
                className={cx(link(path.startsWith("/solutions")), "flex items-center gap-1")}>
                Solutions<CaretDown className={cx("h-3.5 w-3.5 transition-transform duration-300", solutions && "rotate-180")} />
              </button>
              <div className={cx("absolute left-1/2 top-full w-[320px] -translate-x-1/2 pt-3 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]", solutions ? "visible translate-y-0 opacity-100" : "invisible -translate-y-1 opacity-0")}>
                <div className="rounded-2xl bg-black/90 p-1.5 ring-1 ring-white/10 backdrop-blur-xl">
                  {SOLUTIONS.map((s) => (
                    <Link key={s.href} href={s.href} tabIndex={solutions ? 0 : -1} className="flex flex-col rounded-xl px-3 py-2.5 transition-colors hover:bg-white/10">
                      <span className="text-sm font-medium text-white">{s.label}</span><span className="text-xs text-white/60">{s.body}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
            <Link href="/pricing" className={link(active("/pricing"))} aria-current={active("/pricing") ? "page" : undefined}>Pricing</Link>
            <Link href="/faq" className={link(active("/faq"))} aria-current={active("/faq") ? "page" : undefined}>FAQ</Link>
          </nav>
          {!signedIn && <Link href="/login" className="flex items-center rounded-full bg-white/10 px-5 text-sm font-medium text-white/80 backdrop-blur-lg transition-colors hover:bg-white/15 hover:text-white">Sign in</Link>}
          <Link href={cta.href} style={CTA_GRADIENT} className="flex items-center self-stretch rounded-full px-5 text-sm font-medium text-white transition-opacity hover:opacity-90 active:scale-[0.98]">{cta.label}</Link>
        </div>

        <button ref={toggle} type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="site-drawer" aria-label={open ? "Close menu" : "Open menu"}
          className={cx("relative z-50 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 backdrop-blur-lg md:hidden", open ? "text-white" : flip)}>
          <List className={cx("absolute h-5 w-5 transition-all duration-300", open ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100")} />
          <X className={cx("absolute h-5 w-5 transition-all duration-300", open ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-0 opacity-0")} />
        </button>
      </div>

      {/* Mobile glass overlay + drawer */}
      <div aria-hidden="true" onClick={() => setOpen(false)}
        className={cx("fixed inset-0 z-40 bg-black/80 backdrop-blur-md transition-opacity duration-300 md:hidden", open ? "opacity-100" : "pointer-events-none opacity-0")} />
      {/* Clipping layer: the closed drawer sits off-canvas without widening the page (crawl finding E1). */}
      <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden md:hidden">
      <div ref={panel} id="site-drawer" role="dialog" aria-modal="true" aria-label="Menu" inert={!open}
        className={cx("pointer-events-auto absolute right-0 top-0 flex h-full w-72 flex-col bg-black/90 backdrop-blur-xl transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]", open ? "translate-x-0" : "translate-x-full")}>
        <nav aria-label="Mobile" className="flex flex-col gap-2 overflow-y-auto px-6 pt-24">
          {mobileItems.map((l, i) => {
            const style = { transitionDelay: open ? `${(i + 1) * 60}ms` : "0ms" };
            const cls = cx("flex items-center justify-between rounded-xl px-4 py-3.5 text-base font-medium text-white/80 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-white/10 hover:text-white", open ? "translate-x-0 opacity-100" : "translate-x-6 opacity-0");
            if (l.href === "#solutions") return (
              <div key={l.href} style={style} className={cx("transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]", open ? "translate-x-0 opacity-100" : "translate-x-6 opacity-0")}>
                <button type="button" aria-expanded={mobileSolutions} onClick={() => setMobileSolutions((s) => !s)} className={cx(cls, "w-full translate-x-0 opacity-100")}>
                  Solutions<CaretDown className={cx("h-4 w-4 transition-transform duration-300", mobileSolutions && "rotate-180")} />
                </button>
                {mobileSolutions && <div className="flex flex-col pb-1 pl-4">{SOLUTIONS.map((s) => <Link key={s.href} href={s.href} className="rounded-xl px-4 py-2.5 text-sm text-white/70 hover:bg-white/10 hover:text-white">{s.label}</Link>)}</div>}
              </div>
            );
            return <Link key={l.href} href={l.href} style={style} className={cls} aria-current={active(l.href) ? "page" : undefined}>{l.label}</Link>;
          })}
        </nav>
        <div className={cx("mt-auto flex flex-col gap-2 px-6 pb-10 pt-6 transition-all duration-[400ms] ease-[cubic-bezier(0.16,1,0.3,1)]", open ? "translate-y-0 opacity-100 delay-300" : "translate-y-4 opacity-0")}>
          <Link href={cta.href} style={CTA_GRADIENT} className="flex w-full items-center justify-center rounded-full py-3 text-sm font-medium text-white transition-opacity hover:opacity-90">{cta.label}</Link>
          {!signedIn && <Link href="/login" className="flex w-full items-center justify-center rounded-full bg-white/10 py-3 text-sm font-medium text-white/80">Sign in</Link>}
        </div>
      </div>
      </div>
    </header>
  );
}
