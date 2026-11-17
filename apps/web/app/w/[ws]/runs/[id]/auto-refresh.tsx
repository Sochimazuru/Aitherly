"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
/** Refreshes server data while a workflow is running (stops when the page re-renders as finished). */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => { const t = setInterval(() => router.refresh(), seconds * 1000); return () => clearInterval(t); }, [router, seconds]);
  return null;
}
