"use client";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * Fades content up as it scrolls into view. One shared IntersectionObserver, no scroll
 * listeners. Content already on screen at load is never hidden, so there is no flash and no
 * layout shift; with reduced motion the CSS shows everything immediately.
 */
let observer: IntersectionObserver | null = null;
function io() {
  observer ??= new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { (e.target as HTMLElement).dataset.reveal = "shown"; observer!.unobserve(e.target); }
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  return observer;
}

export function Reveal({ children, className, as: Tag = "div", delay = 0 }: { children: ReactNode; className?: string; as?: "div" | "section" | "li"; delay?: number }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return; // already visible: leave it alone
    el.dataset.reveal = "pending";
    io().observe(el);
    return () => io().unobserve(el);
  }, []);
  return <Tag ref={ref as never} className={className} style={delay ? { transitionDelay: `${delay}ms` } : undefined}>{children}</Tag>;
}
