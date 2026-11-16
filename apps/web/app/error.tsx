"use client";
import Link from "next/link";
import { RotateCcwIcon, HomeIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";

/** Error boundary in the same visual system as the 404 page. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="grid min-h-[60vh] place-items-center px-5">
      <Empty>
        <EmptyHeader>
          <EmptyTitle className="font-heading text-2xl">Something went wrong loading this page</EmptyTitle>
          <EmptyDescription>Please try again. If it keeps happening, contact us{error.digest ? <> and mention reference <span className="mono">{error.digest}</span></> : null}.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button onClick={reset}><RotateCcwIcon data-icon="inline-start" />Try again</Button>
            <Button asChild variant="outline"><Link href="/"><HomeIcon data-icon="inline-start" />Go home</Link></Button>
          </div>
        </EmptyContent>
      </Empty>
    </main>
  );
}
