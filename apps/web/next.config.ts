import { join } from "node:path";
import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Restrictive directives that do not depend on script nonces (scripts stay governed by Next's defaults).
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  // HTTPS only, for two years, in production builds (local http://localhost must keep working).
  ...(process.env.NODE_ENV === "production" && !/localhost|127\.0\.0\.1/.test(process.env.WEB_URL ?? "")
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];

const config: NextConfig = {
  // A production build for local browser tests can live beside the dev server's .next (see start:local).
  distDir: process.env.AITHERLY_DIST_DIR || ".next",
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: [
    "@aitherly/config", "@aitherly/contracts", "@aitherly/core", "@aitherly/db", "@aitherly/infra", "@aitherly/platform",
    "@aitherly/module-agents", "@aitherly/module-design", "@aitherly/module-founder", "@aitherly/module-growth", "@aitherly/module-blueprint",
  ],
  serverExternalPackages: ["pg", "linkedom", "sanitize-html", "@node-rs/argon2"],
  // Monorepo: trace server files from the repository root, and keep the files read at runtime
  // (embedded Geist font for design exports, workspace marker used to find the repo root).
  outputFileTracingRoot: join(__dirname, "../.."),
  outputFileTracingIncludes: {
    "/**": ["../../pnpm-workspace.yaml", "../../node_modules/.pnpm/geist@*/node_modules/geist/dist/fonts/geist-sans/Geist-Variable.woff2"],
  },
  devIndicators: false,
  // Lint and typecheck run as their own steps (pnpm lint, pnpm typecheck).
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: false },
  // Keep compiled routes in memory during development (recompiling is slow on WSL drives).
  onDemandEntries: { maxInactiveAge: 30 * 60 * 1000, pagesBufferLength: 40 },
  // The icon library ships thousands of modules; import only the icons we use.
  experimental: { optimizePackageImports: ["@phosphor-icons/react", "motion"] },
  /**
   * Product URLs (/app/...) are served by the workspace-scoped pages (/w/<slug>/...).
   * The aitherly_ws cookie only selects which workspace to show; membership is still
   * checked server-side on every request. Without the cookie, /app/* falls through to
   * app/app/[[...path]] which selects the user's first workspace.
   */
  async rewrites() {
    const has = [{ type: "cookie" as const, key: "aitherly_ws", value: "(?<ws>[a-z0-9][a-z0-9-]{1,46})" }];
    const map: [string, string][] = [
      ["/dashboard", "/w/:ws/dashboard"],
      ["/dashboard/profile", "/w/:ws/profile"],
      ["/dashboard/notifications", "/w/:ws/notifications"],
      ["/dashboard/settings", "/w/:ws/settings"],
      ["/dashboard/settings/:path*", "/w/:ws/settings/:path*"],
      ["/dashboard/billing/return", "/w/:ws/billing/return"],
      ["/dashboard/:path*", "/w/:ws/dashboard/:path*"],
      ["/app", "/w/:ws"],
      ["/app/projects", "/w/:ws/ventures"],
      ["/app/projects/:id", "/w/:ws/ventures/:id"],
      ["/app/projects/:id/:tab", "/w/:ws/ventures/:id/:tab"],
      ["/app/founder/:id", "/w/:ws/ventures/:id"],
      ["/app/founder/:id/:tab", "/w/:ws/ventures/:id/:tab"],
      ["/app/agents/:id((?!runs)[0-9a-f-]{36})", "/w/:ws/agents/threads/:id"],
      ["/app/:path*", "/w/:ws/:path*"],
    ];
    return { beforeFiles: map.map(([source, destination]) => ({ source, destination, has })) };
  },
  /**
   * Aitherly Blueprint replaced the earlier workspace product: its pages redirect permanently (301) to the Blueprint
   * equivalents so links and search results keep working. /app/billing/return stays live for payments already in flight.
   */
  async redirects() {
    const r = (source: string, destination: string) => ({ source, destination, permanent: true });
    return [
      r("/app", "/dashboard"), r("/app/profile", "/dashboard/profile"), r("/app/notifications", "/dashboard/notifications"),
      r("/app/settings", "/dashboard/settings"), r("/app/settings/:path*", "/dashboard/settings/:path*"), r("/app/billing", "/dashboard/billing"),
      r("/app/:path((?!billing/return).*)", "/dashboard"),
      r("/product", "/#how-it-works"), r("/how-it-works", "/#how-it-works"), r("/about", "/"), r("/solutions", "/"), r("/solutions/:path*", "/"),
      r("/legal/ai", "/legal/privacy"), r("/legal/dpa", "/legal/privacy"), r("/legal/notice", "/legal/privacy"), r("/legal/subprocessors", "/legal/privacy#processors"),
    ];
  },
  async headers() {
    // Pages get frame-busting headers; API routes set their own (the draft page preview is framed by the app itself).
    return [{ source: "/:path((?!api/).*)", headers: securityHeaders }, { source: "/api/:path*", headers: securityHeaders.filter((h) => h.key !== "X-Frame-Options") }];
  },
  webpack(cfg) {
    // Workspace packages use ".js"-less ESM imports of TypeScript sources.
    cfg.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    return cfg;
  },
};

export default config;
