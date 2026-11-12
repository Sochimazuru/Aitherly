"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CTA_GRADIENT } from "./nav-data";

export const HERO_VIDEO = "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260803_192301_9231ed6b-c55c-4a48-909c-4ebe11cf2e11.mp4";

/** Full-bleed background video with a graceful fallback when it cannot load. */
export function HeroVideo() {
  const [failed, setFailed] = useState(false);
  if (failed) return <div className="absolute inset-0 bg-[#d9dad6] lg:bg-paper" aria-hidden="true" data-testid="hero-fallback" />;
  return (
    <video className="absolute inset-0 h-full w-full object-cover" src={HERO_VIDEO} autoPlay loop muted playsInline aria-hidden="true"
      onError={() => setFailed(true)} data-testid="hero-video" />
  );
}

/** Email capsule: white pill on sm+, stacked on mobile. Starts a local demo account with the email prefilled. */
export function StartCapsule({ signedIn }: { signedIn: boolean }) {
  const [email, setEmail] = useState("");
  const router = useRouter();
  if (signedIn) {
    return (
      <div className="mt-6 sm:mt-8">
        <a href="/app" style={CTA_GRADIENT} className="inline-flex rounded-full px-6 py-3 text-sm font-medium text-white transition-opacity hover:opacity-90">Open your workspace</a>
      </div>
    );
  }
  return (
    <form className="mt-6 flex flex-col gap-3 sm:mt-8 sm:inline-flex sm:flex-row sm:items-center sm:gap-0 sm:rounded-full sm:bg-white sm:p-1.5"
      onSubmit={(e) => { e.preventDefault(); router.push(`/login?mode=new${email ? `&email=${encodeURIComponent(email)}` : ""}`); }}>
      <label htmlFor="hero-email" className="sr-only">Your email</label>
      <input id="hero-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Type your email" autoComplete="email"
        className="rounded-full bg-white px-5 py-3 text-sm text-gray-900 placeholder-gray-400 outline-none focus-visible:ring-2 focus-visible:ring-black/20 sm:w-64 sm:rounded-none sm:bg-transparent sm:px-4 sm:py-2 sm:focus-visible:ring-0" />
      <button type="submit" style={CTA_GRADIENT} className="rounded-full px-6 py-3 text-sm font-medium text-white transition-opacity hover:opacity-90 active:scale-[0.98] sm:py-2.5">Start building</button>
    </form>
  );
}
