import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: [
    "@aitherly/config", "@aitherly/contracts", "@aitherly/core", "@aitherly/db", "@aitherly/infra", "@aitherly/platform",
    "@aitherly/module-agents", "@aitherly/module-design", "@aitherly/module-founder", "@aitherly/module-growth",
  ],
  serverExternalPackages: ["pg", "linkedom", "sanitize-html"],
  devIndicators: false,
  // Lint and typecheck run as their own steps (pnpm lint, pnpm typecheck).
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: false },
  // Keep compiled routes in memory during development (recompiling is slow on WSL drives).
  onDemandEntries: { maxInactiveAge: 60 * 60 * 1000, pagesBufferLength: 200 },
  // The icon library ships thousands of modules; import only the icons we use.
  experimental: { optimizePackageImports: ["@phosphor-icons/react", "motion"] },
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
