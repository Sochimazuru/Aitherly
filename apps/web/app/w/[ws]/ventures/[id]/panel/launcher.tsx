"use client";
import { useState } from "react";
import { UsersThree } from "@phosphor-icons/react";
import { Field, Input, Segmented } from "@/components/ui/client";
import { RunAction } from "@/components/run-action";

export function PanelLauncher({ ws, projectId, defaultPrice, maxSize, planName, liveRunId }: { ws: string; projectId: string; defaultPrice: number; maxSize: number; planName: string; liveRunId: string | null }) {
  const [size, setSize] = useState<"10" | "20" | "50" | "100">("10");
  const [price, setPrice] = useState(String(defaultPrice));
  const tooBig = Number(size) > maxSize;
  return (
    <div className="card flex flex-col gap-4 p-4">
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1.5"><span className="text-[13px] font-medium">Panel size</span><Segmented label="Panel size" value={size} onChange={setSize} options={(["10", "20", "50", "100"] as const).map((v) => ({ value: v, label: v }))} /></div>
        <Field label="Price to test ($)" className="w-36"><Input type="number" min={0.5} step={0.5} value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
      </div>
      <RunAction ws={ws} endpoint={`/api/v1/w/${ws}/founder/${projectId}/panel`} body={{ size: Number(size), price: Number(price) || defaultPrice }}
        label="Run buyer panel" icon={<UsersThree size={16} />} estimate={`Holds ${Number(size) + 1} credits, settles what is used`} title="Buyer panel"
        disabled={tooBig} disabledReason={tooBig ? `${planName} allows up to ${maxSize} personas` : undefined} initialRunId={liveRunId} />
    </div>
  );
}
