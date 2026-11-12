/**
 * Next dev compiles each route on first request, which can take a minute on a WSL-mounted
 * drive. Sign in with a throwaway demo account and request every route once before the
 * journeys, so the tests measure the product rather than the compiler. Unknown ids return
 * 404 after the page has compiled, which is all the warm-up needs.
 */
const Z = "00000000-0000-0000-0000-000000000000";
const PAGES = [
  "", "/onboarding", "/ventures", `/ventures/${Z}`, `/ventures/${Z}/validation`, `/ventures/${Z}/panel`, `/ventures/${Z}/board`,
  `/ventures/${Z}/numbers`, `/ventures/${Z}/strategy`, `/ventures/${Z}/plan`, "/founder", "/design", `/design/${Z}`, `/design/${Z}/screens/${Z}`,
  "/agents", `/agents/threads/${Z}`, "/runs", `/runs/${Z}`, "/approvals", "/growth", "/growth/sites", "/growth/waitlist", "/growth/outreach",
  `/growth/pages/${Z}`, "/billing", "/settings", "/notifications", "/profile",
];
const PUBLIC = ["/", "/product", "/how-it-works", "/pricing", "/about", "/contact", "/solutions/founder-intelligence",
  "/solutions/design-studio", "/solutions/ai-agents", "/solutions/growth", "/login?mode=new"];

export default async function warmUp() {
  const base = process.env.WEB_URL ?? "http://localhost:3000";
  const t = (ms: number) => AbortSignal.timeout(ms);
  await fetch(`${base}/login`, { signal: t(300_000) }).catch(() => {});
  const res = await fetch(`${base}/api/v1/auth/demo`, {
    method: "POST", headers: { "Content-Type": "application/json" }, signal: t(300_000),
    body: JSON.stringify({ newAccount: { name: "Warm Up", email: `warmup-${Date.now()}@example.com` } }),
  });
  const set = res.headers.getSetCookie().map((c) => c.split(";")[0]);
  const cookie = set.join("; ");
  const ws = set.find((c) => c.startsWith("aitherly_ws="))!.split("=")[1];
  for (const p of PUBLIC) {
    const t0 = Date.now();
    try { await fetch(`${base}${p}`, { redirect: "manual", signal: t(300_000) }); } catch { /* surfaced by the tests */ }
    console.log(`[warm-up] public ${p} ${Date.now() - t0}ms`);
  }
  for (const p of PAGES) {
    const t0 = Date.now();
    try { await fetch(`${base}/w/${ws}${p}`, { headers: { cookie }, redirect: "manual", signal: t(300_000) }); } catch { /* compile errors surface in the journeys */ }
    console.log(`[warm-up] ${p || "/"} ${Date.now() - t0}ms`);
  }
}
