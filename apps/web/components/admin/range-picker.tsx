"use client";
import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const PRESETS = [["today", "Today"], ["7d", "7 days"], ["30d", "30 days"], ["90d", "90 days"], ["12m", "12 months"]] as const;

/** Period selector. Writes ?range= (or from/to for a custom range) so every view is a shareable URL. */
export function RangePicker({ current }: { current: string }) {
  const router = useRouter(); const pathname = usePathname(); const sp = useSearchParams();
  const [custom, setCustom] = useState(current === "custom" || !!sp.get("from"));
  const [from, setFrom] = useState(sp.get("from") ?? ""); const [to, setTo] = useState(sp.get("to") ?? "");
  const go = (changes: Record<string, string | null>) => {
    const u = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(changes)) { if (v) u.set(k, v); else u.delete(k); }
    u.delete("page");
    router.push(`${pathname}?${u.toString()}`);
  };
  const active = sp.get("from") ? "custom" : current;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Period" className="inline-flex rounded-lg border bg-background p-0.5">
        {PRESETS.map(([k, l]) => (
          <button key={k} type="button" aria-pressed={active === k} onClick={() => { setCustom(false); go({ range: k, from: null, to: null }); }}
            className={cn("rounded-md px-2.5 py-1 text-xs transition-colors", active === k ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground")}>{l}</button>
        ))}
        <button type="button" aria-pressed={active === "custom"} onClick={() => setCustom((c) => !c)}
          className={cn("inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs transition-colors", active === "custom" ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground")}><CalendarIcon className="size-3" />Custom</button>
      </div>
      {custom && (
        <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); if (from && to) go({ range: "custom", from, to }); }}>
          <label className="sr-only" htmlFor="range-from">From</label>
          <input id="range-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-8 rounded-md border bg-background px-2 text-xs" required />
          <span className="text-xs text-muted-foreground">to</span>
          <label className="sr-only" htmlFor="range-to">To</label>
          <input id="range-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-8 rounded-md border bg-background px-2 text-xs" required />
          <button type="submit" className="h-8 rounded-md bg-spruce px-3 text-xs font-medium text-[#04110c]">Apply</button>
        </form>
      )}
    </div>
  );
}
