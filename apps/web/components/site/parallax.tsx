"use client";
/**
 * Gentle depth for hero media: as the page scrolls, the frame rises slightly and straightens from a soft tilt.
 * Transform only (no layout shift); disabled for reduced motion; tiny on small screens.
 */
import { useRef, type ReactNode } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";

export function ParallaxFrame({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [40, -40]);
  const rotateX = useTransform(scrollYProgress, [0, 0.5], [10, 0]);
  const scale = useTransform(scrollYProgress, [0, 0.5], [0.96, 1]);
  return (
    <div ref={ref} className={className} style={{ perspective: 1400 }}>
      <motion.div style={reduce ? undefined : { y, rotateX, scale, transformOrigin: "50% 0%" }}>{children}</motion.div>
    </div>
  );
}
