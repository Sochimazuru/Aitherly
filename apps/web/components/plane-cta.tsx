"use client";
/**
 * The primary "Start building" CTA. On hover (or keyboard focus) the label changes to a short progress phrase and the
 * paper plane takes off past the button edge, loops back in and takes off again while the pointer stays.
 * - Fixed-width label slot (both phrases share one grid cell), so nothing in the layout jumps.
 * - Touch devices: a tap simply navigates; the flight runs once on press for feedback.
 * - prefers-reduced-motion: the label still swaps; the plane does not fly.
 */
import Link from "next/link";
import { SendIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function PlaneCta({ href, label = "Start blueprinting", hoverLabel = "Let's make it happen.", size = "md", className }: {
  href: string; label?: string; hoverLabel?: string; size?: "md" | "lg"; className?: string;
}) {
  return (
    <Link href={href} data-plane-cta
      className={cn(
        "group/plane relative inline-flex items-center gap-2.5 rounded-full bg-primary font-medium text-primary-foreground",
        "shadow-[0_0_0_1px_rgb(255_255_255/0.08),0_10px_30px_-10px_rgb(111_181_154/0.6)] transition-[transform,box-shadow,background-color] duration-300 ease-out",
        "hover:bg-spruce-strong hover:shadow-[0_0_0_1px_rgb(255_255_255/0.12),0_14px_40px_-10px_rgb(111_181_154/0.8)] active:scale-[0.98] focus-visible:bg-spruce-strong",
        size === "lg" ? "h-12 pl-6 pr-5 text-[15px]" : "h-10 pl-5 pr-4 text-sm",
        className)}>
      <span className="grid [grid-template-areas:'stack']">
        <span className="[grid-area:stack] transition-[opacity,transform] duration-300 ease-out group-hover/plane:-translate-y-2 group-hover/plane:opacity-0 group-focus-visible/plane:-translate-y-2 group-focus-visible/plane:opacity-0">{label}</span>
        <span aria-hidden="true" className="[grid-area:stack] translate-y-2 opacity-0 transition-[opacity,transform] duration-300 ease-out group-hover/plane:translate-y-0 group-hover/plane:opacity-100 group-focus-visible/plane:translate-y-0 group-focus-visible/plane:opacity-100">{hoverLabel}</span>
      </span>
      <span className="relative inline-flex size-4 shrink-0">
        <SendIcon aria-hidden="true" className="plane-icon size-4" />
      </span>
    </Link>
  );
}
