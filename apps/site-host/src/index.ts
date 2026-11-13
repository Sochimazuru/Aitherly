import { env } from "@aitherly/config";
import { createSiteHost } from "./server";

const e = env();
// Hosting platforms (Render) inject PORT and need all interfaces; locally stay on loopback.
const port = Number(process.env.PORT) || e.SITE_HOST_PORT;
const host = process.env.SITE_HOST_BIND || (process.env.PORT ? "0.0.0.0" : "127.0.0.1");
const server = createSiteHost().listen(port, host, () => {
  console.log(`[site-host] serving published pages on http://${host}:${port} (no scripts, no cookies)`);
});
// Graceful shutdown for zero-downtime deploys.
for (const sig of ["SIGTERM", "SIGINT"] as const) process.on(sig, () => server.close(() => process.exit(0)));
