"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Select } from "@/components/ui/client";

export function RunFilters() {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const set = (k: string, v: string) => { const q = new URLSearchParams(sp); if (v) q.set(k, v); else q.delete(k); router.push(`${path}?${q}`); };
  return (
    <div className="flex gap-2">
      <Select aria-label="Filter by module" value={sp.get("module") ?? ""} onChange={(e) => set("module", e.target.value)} className="w-40">
        <option value="">All modules</option><option value="founder">Founder</option><option value="design">Design</option><option value="agents">Agents</option><option value="growth">Growth</option>
      </Select>
      <Select aria-label="Filter by status" value={sp.get("status") ?? ""} onChange={(e) => set("status", e.target.value)} className="w-44">
        <option value="">Any status</option>
        {["queued", "running", "waiting_input", "waiting_approval", "succeeded", "failed", "cancelled"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
      </Select>
    </div>
  );
}
