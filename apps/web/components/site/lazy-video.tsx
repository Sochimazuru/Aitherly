"use client";
/**
 * Muted, looping product video that downloads only when it nears the viewport (the poster image shows until then), so it
 * never competes with the page's first paint on mobile. Reduced motion: no autoplay; the native controls play it on request.
 *
 * eager: for a video just below the fold. It starts loading well before it scrolls in (so it plays at once) and keeps
 * playing while any part of it is on screen, pausing only once it has fully left, so scrolling past never stutters.
 */
import { useEffect, useRef, useState } from "react";

export function LazyVideo({ src, poster, label, className, eager = false, testId = "demo-video" }:
  { src: string; poster: string; label: string; className?: string; eager?: boolean; testId?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const visible = useRef(false);
  const [load, setLoad] = useState(false);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const el = ref.current; if (!el) return;
    // Loading starts ahead of the video; playback follows actual visibility.
    const preload = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setLoad(true); preload.disconnect(); }
    }, { rootMargin: eager ? "900px 0px" : "200px 0px" });
    const play = new IntersectionObserver((entries) => {
      for (const e of entries) {
        visible.current = e.isIntersecting;
        if (e.isIntersecting) { if (!reduced && el.getAttribute("src")) el.play().catch(() => {}); } else el.pause();
      }
    }, { threshold: eager ? 0 : 0.25 });
    preload.observe(el); play.observe(el);
    return () => { preload.disconnect(); play.disconnect(); };
  }, [reduced, eager]);
  // The video can come into view before its file is attached; start it as soon as it can play, if it is still on screen.
  useEffect(() => {
    const el = ref.current; if (!el || !load || reduced) return;
    const start = () => { if (visible.current) el.play().catch(() => {}); };
    el.addEventListener("canplay", start);
    start();
    return () => el.removeEventListener("canplay", start);
  }, [load, reduced]);
  return (
    <video ref={ref} className={className} poster={poster} muted loop playsInline preload={load ? "auto" : "none"} controls={reduced} aria-label={label} data-testid={testId}
      src={load ? src : undefined} width={1280} height={720} />
  );
}
