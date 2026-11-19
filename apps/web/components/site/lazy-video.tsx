"use client";
/**
 * Muted, looping product demo that downloads only when it scrolls into view (the poster image shows until then), so it
 * never competes with the page's first paint on mobile. Reduced motion: no autoplay; the native controls play it on request.
 */
import { useEffect, useRef, useState } from "react";

export function LazyVideo({ src, poster, label, className }: { src: string; poster: string; label: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [load, setLoad] = useState(false);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) { setLoad(true); if (!reduced) el.play().catch(() => {}); } else el.pause();
      }
    }, { rootMargin: "200px 0px", threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, [reduced]);
  return (
    <video ref={ref} className={className} poster={poster} muted loop playsInline preload="none" controls={reduced} aria-label={label} data-testid="demo-video"
      src={load ? src : undefined} width={1280} height={720} />
  );
}
