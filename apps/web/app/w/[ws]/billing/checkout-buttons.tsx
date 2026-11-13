"use client";
import { useRouter } from "next/navigation";
import { Button, useAction } from "@/components/ui/client";
import { api } from "@/lib/client/api";

export function Checkout({ ws, item, label, small }: { ws: string; item: { plan?: string; topup?: string }; label: string; small?: boolean }) {
  const router = useRouter();
  const [go, busy] = useAction(() => api<{ url: string }>(`/api/v1/w/${ws}/billing/checkout`, { body: item }), {
    // Provider checkout is a full-page navigation to the provider's hosted page.
    onDone: (r) => (/^https?:\/\//.test(r.url) ? window.location.assign(r.url) : router.push(r.url)),
  });
  return <Button size={small ? "sm" : "md"} variant="secondary" onClick={() => go()} loading={busy} data-testid={`checkout-${item.plan ?? item.topup}`}>{label}</Button>;
}
