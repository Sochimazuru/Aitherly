"use client";
/**
 * FAQs (Efferd faqs-5 adapted): search, category tabs and an accordion over the real Aitherly FAQ (lib/faq.ts).
 * `pick` limits it to a curated set (landing page); without it, every question is shown (the /faq page).
 */
import Link from "next/link";
import React from "react";
import { SearchIcon, SearchSlashIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { FAQ, type FaqItem } from "@/lib/faq";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { FullWidthDivider } from "@/components/full-width-divider";

type Row = FaqItem & { category: string };

export function FaqsSection({ pick, heading = "Frequently asked questions", as: H = "h2" }: { pick?: string[]; heading?: string; as?: "h1" | "h2" }) {
  const [searchTerm, setSearchTerm] = React.useState("");
  const [activeCategory, setActiveCategory] = React.useState("all");
  const all: Row[] = FAQ.flatMap((c) => c.items.map((i) => ({ ...i, category: c.id })));
  const rows = pick ? pick.map((id) => all.find((r) => r.id === id)).filter((r): r is Row => !!r) : all;
  const categories = [{ id: "all", label: "All" }, ...FAQ.filter((c) => rows.some((r) => r.category === c.id)).map((c) => ({ id: c.id, label: c.title }))];
  const q = searchTerm.trim().toLowerCase();
  const filtered = rows.filter((r) => (activeCategory === "all" || r.category === activeCategory) && (!q || r.q.toLowerCase().includes(q) || r.a.join(" ").toLowerCase().includes(q)));

  return (
    <div className="relative mx-auto w-full max-w-3xl md:border-x">
      <div className="px-5 pt-16 pb-10 lg:px-8">
        <H className="mb-4 font-heading font-semibold text-3xl tracking-tight md:text-4xl">{heading}</H>
        <p className="mb-8 max-w-2xl text-muted-foreground">Answers about what Aitherly does, how credits and plans work, and how your work is kept. Can&apos;t find what you need? <Link className="text-primary hover:underline" href="/contact">Contact us</Link>.</p>
        <InputGroup className="max-w-sm">
          <InputGroupInput aria-label="Search questions" onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search questions" value={searchTerm} />
          <InputGroupAddon><SearchIcon data-icon="inline-start" /></InputGroupAddon>
        </InputGroup>
      </div>
      <FullWidthDivider contained />
      <div className="flex flex-wrap gap-1 border-b px-3 md:gap-3 md:px-5" role="tablist" aria-label="Question topics">
        {categories.map((cat) => (
          <button className="flex flex-col" key={cat.id} onClick={() => setActiveCategory(cat.id)} type="button" role="tab" aria-selected={activeCategory === cat.id}>
            <span className={cn("p-2 text-muted-foreground text-sm transition-colors hover:text-foreground md:text-[15px]", activeCategory === cat.id && "text-foreground")}>{cat.label}</span>
            <span className={cn("h-0.5 w-full rounded-full bg-primary transition-opacity", activeCategory === cat.id ? "opacity-100" : "opacity-0")} />
          </button>
        ))}
      </div>
      <Accordion className="space-y-2 border-0! px-4 py-10 lg:px-6" collapsible type="single">
        {filtered.map((faq) => (
          <AccordionItem className="rounded-xl border bg-card/60 px-4 transition-colors data-[state=open]:border-line-strong" key={faq.id} value={faq.id} id={`faq-${faq.id}`}>
            <AccordionTrigger className="text-left text-[15px] hover:no-underline">{faq.q}</AccordionTrigger>
            <AccordionContent className="flex flex-col gap-3 pt-1 pb-5 text-muted-foreground leading-relaxed">
              {faq.a.map((p, i) => <p key={i}>{p}</p>)}
              {faq.links?.length ? (
                <div className="flex flex-wrap gap-x-4 gap-y-1">{faq.links.map((l) => <Link key={l.href} href={l.href} className="text-primary text-sm hover:underline">{l.label}</Link>)}</div>
              ) : null}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      {filtered.length === 0 && (
        <Empty>
          <EmptyHeader><EmptyMedia variant="icon"><SearchIcon /></EmptyMedia><EmptyTitle>No questions match your search.</EmptyTitle></EmptyHeader>
          <EmptyContent><Button onClick={() => { setSearchTerm(""); setActiveCategory("all"); }} variant="outline"><SearchSlashIcon data-icon="inline-start" />Clear search</Button></EmptyContent>
        </Empty>
      )}
      {pick && (
        <div className="flex items-center px-5 pb-10 lg:px-6">
          <Link className="text-primary text-sm hover:underline" href="/faq">See all questions</Link>
        </div>
      )}
    </div>
  );
}
