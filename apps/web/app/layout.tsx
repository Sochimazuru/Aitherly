import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Silkscreen } from "next/font/google";
import "./globals.css";

// Self-hosted at build time (no render-blocking request to Google on page load). Geist comes from the geist package.
const silkscreen = Silkscreen({ subsets: ["latin"], weight: ["400", "700"], display: "swap", variable: "--font-silkscreen" });

export const metadata: Metadata = {
  title: { default: "Aitherly Blueprint", template: "%s · Aitherly Blueprint" },
  description: "Upload any video and get the production plan behind it: script skeleton, character bible, scene prompts, voiceover and edit notes.",
  icons: { icon: "/favicon.svg" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#050505", width: "device-width", initialScale: 1, colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} ${silkscreen.variable}`}>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow-float">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
