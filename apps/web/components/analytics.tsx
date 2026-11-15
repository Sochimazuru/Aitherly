"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Sends one anonymous page-view beacon per navigation. Honours Do Not Track and Global Privacy Control. */
export function PageViews() {
  const path = usePathname();
  useEffect(() => {
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (nav.doNotTrack === "1" || nav.globalPrivacyControl) return;
    const body = JSON.stringify({ name: "page_view", path, referrer: document.referrer || undefined });
    if (!nav.sendBeacon?.("/api/v1/events", new Blob([body], { type: "application/json" }))) fetch("/api/v1/events", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
  }, [path]);
  return null;
}

export function trackFaqSearch(results: number) {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.doNotTrack === "1" || nav.globalPrivacyControl) return;
  fetch("/api/v1/events", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "faq_search", path: "/faq", results }), keepalive: true }).catch(() => {});
}
