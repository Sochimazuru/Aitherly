"use client";
import { useState } from "react";

/** A workspace or user ID with a copy button (for the Blueprint credit grant and academy forms). */
export function CopyId({ id }: { id: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" title="Copy ID" onClick={() => navigator.clipboard?.writeText(id).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); })}
      className="mono w-max text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
      {ok ? "Copied" : id}
    </button>
  );
}
