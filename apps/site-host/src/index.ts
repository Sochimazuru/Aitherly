import { env } from "@aitherly/config";
import { createSiteHost } from "./server";

const e = env();
createSiteHost().listen(e.SITE_HOST_PORT, "127.0.0.1", () => {
  console.log(`[site-host] serving published pages on http://127.0.0.1:${e.SITE_HOST_PORT} (local only, no scripts, no cookies)`);
});
