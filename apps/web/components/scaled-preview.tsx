"use client";
import { useEffect, useRef, useState } from "react";

/** A script-free, sandboxed preview of a static document, scaled to fit its container. */
export function ScaledPreview({ srcDoc, width, height, title }: { srcDoc: string; width: number; height: number; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.25);
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={box} className="relative w-full overflow-hidden" style={{ height: height * scale }}>
      <iframe title={title} srcDoc={srcDoc} sandbox="" tabIndex={-1} aria-hidden="true" loading="lazy"
        className="pointer-events-none absolute left-0 top-0 origin-top-left border-0" style={{ width, height, transform: `scale(${scale})` }} />
    </div>
  );
}
