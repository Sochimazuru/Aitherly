"use client";
import { Button } from "@/components/ui/client";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="grid min-h-[60vh] place-items-center px-4">
      <div className="flex max-w-md flex-col gap-3">
        <h1 className="heading-section">Something went wrong loading this page</h1>
        <p className="text-sm text-muted">{error.digest ? `Reference ${error.digest}. ` : ""}Try again. If it keeps happening, check that the worker and database are running (pnpm dev).</p>
        <div><Button variant="secondary" onClick={reset}>Try again</Button></div>
      </div>
    </main>
  );
}
