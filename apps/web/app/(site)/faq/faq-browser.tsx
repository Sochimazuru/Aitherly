"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useReducedMotion } from "motion/react";
import type { FaqCategory, FaqItem } from "@/lib/faq";
import { trackFaqSearch } from "@/components/analytics";
import { SearchIcon } from "lucide-react";

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\s]/gu, " ");

/** Search, category navigation and an accessible accordion over the FAQ content. */
export function FaqBrowser({ categories, compact = false }: { categories: FaqCategory[]; compact?: boolean }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const reduce = useReducedMotion();
  const index = useMemo(() => new Map(categories.flatMap((c) => c.items.map((i) => [i.id, i] as const))), [categories]);
  const terms = norm(query).split(/\s+/).filter(Boolean);
  const matches = (i: FaqItem) => !terms.length || terms.every((t) => norm(`${i.q} ${i.a.join(" ")}`).includes(t));
  const shown = categories.map((c) => ({ ...c, items: c.items.filter(matches) })).filter((c) => c.items.length);
  const count = shown.reduce((n, c) => n + c.items.length, 0);
  // Anonymous signal of whether search finds answers: the result count only, never the query text.
  useEffect(() => {
    if (!terms.length) return;
    const t = setTimeout(() => trackFaqSearch(count), 1200);
    return () => clearTimeout(t);
  }, [query]);

  const reveal = (id: string) => {
    setOpen((s) => new Set(s).add(id));
    requestAnimationFrame(() => document.getElementById(`faq-${id}`)?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" }));
  };
  // Deep links (#question-id) open that answer.
  useEffect(() => {
    const fromHash = () => { const id = decodeURIComponent(location.hash.slice(1)); if (index.has(id)) reveal(id); };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [index]);

  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className={compact ? "flex flex-col gap-6" : "grid grid-cols-1 gap-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-16"}>
      {!compact && (
        <nav aria-label="FAQ topics" className="min-w-0 lg:sticky lg:top-28 lg:self-start">
          <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:flex-col lg:gap-1 lg:overflow-visible">
            {categories.map((c) => (
              <li key={c.id} className="shrink-0"><a href={`#topic-${c.id}`} className="block rounded-full border border-border px-3 py-1.5 text-[13px] text-muted-foreground transition-colors hover:border-spruce/40 hover:text-foreground lg:rounded-lg lg:border-0 lg:px-2.5 lg:py-1.5 lg:hover:bg-secondary">{c.title}</a></li>
            ))}
          </ul>
        </nav>
      )}
      <div className="flex min-w-0 flex-col gap-10">
        <div className="flex flex-col gap-2">
          <label htmlFor="faq-search" className="sr-only">Search the FAQ</label>
          <div className="relative">
            <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <input id="faq-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search questions, for example “credits” or “refund”" autoComplete="off"
              className="w-full rounded-xl border border-input bg-background/60 py-3 pr-4 pl-10 text-[15px] text-foreground placeholder:text-muted-foreground/70 outline-none transition-[border-color,box-shadow] focus:border-spruce/60 focus:ring-[3px] focus:ring-ring/30" data-testid="faq-search" />
          </div>
          <p className="text-[13px] text-faint" aria-live="polite" data-testid="faq-count">{terms.length ? (count ? `${count} matching question${count === 1 ? "" : "s"}` : "No matching questions.") : `${count} questions`}</p>
          {terms.length > 0 && !count && <p className="text-sm text-muted">Try fewer words, or <Link href="/contact?topic=support" className="text-white underline underline-offset-4">ask us directly</Link>.</p>}
        </div>
        {shown.map((c) => (
          <section key={c.id} id={`topic-${c.id}`} aria-labelledby={`topic-${c.id}-h`} className="scroll-mt-28 flex flex-col gap-3">
            <h2 id={`topic-${c.id}-h`} className="font-heading text-xl font-semibold tracking-tight text-foreground">{c.title}</h2>
            <ul className="flex flex-col gap-2">
              {c.items.map((i) => {
                const isOpen = open.has(i.id) || (terms.length > 0 && count <= 3);
                return (
                  <li key={i.id} id={`faq-${i.id}`} className={`scroll-mt-28 rounded-xl border bg-card/60 transition-colors ${isOpen ? "border-line-strong" : "hover:border-line-strong"}`}>
                    <h3>
                      <button type="button" aria-expanded={isOpen} aria-controls={`faq-${i.id}-a`} onClick={() => toggle(i.id)} data-testid={`faq-q-${i.id}`}
                        className="flex w-full items-center justify-between gap-4 rounded-xl px-5 py-4 text-left text-[15px] font-medium text-foreground transition-colors">
                        <span>{i.q}</span>
                        <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" className="shrink-0 text-spruce" style={{ transform: isOpen ? "rotate(45deg)" : "none", transition: reduce ? "none" : "transform 200ms" }}><path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
                      </button>
                    </h3>
                    <div id={`faq-${i.id}-a`} role="region" aria-labelledby={`faq-q-${i.id}`} hidden={!isOpen} className="px-5 pb-5">
                      <div className="flex flex-col gap-3 text-[14.5px] leading-relaxed text-muted" style={{ animation: reduce ? undefined : "enter-fade 200ms ease-out both" }}>
                        {i.a.map((p, k) => <p key={k}>{p}</p>)}
                        {i.links?.length ? <p className="flex flex-wrap gap-x-4 gap-y-1">{i.links.map((l) => <Link key={l.href} href={l.href} className="text-primary underline-offset-4 hover:underline">{l.label}</Link>)}</p> : null}
                        {i.related?.length ? (
                          <div className="flex flex-col gap-1.5 pt-1">
                            <span className="text-[12px] font-medium uppercase tracking-[0.08em] text-faint">Related</span>
                            <ul className="flex flex-col gap-1">{i.related.map((r) => index.get(r)).filter(Boolean).map((r) => (
                              <li key={r!.id}><a href={`#${r!.id}`} onClick={(e) => { e.preventDefault(); history.replaceState(null, "", `#${r!.id}`); reveal(r!.id); }} className="text-[13.5px] text-white/75 underline-offset-4 hover:text-white hover:underline">{r!.q}</a></li>
                            ))}</ul>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
