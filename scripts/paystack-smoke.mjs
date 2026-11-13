// Real Paystack TEST API smoke check. Run after putting a rotated test key in .env:
//   node scripts/paystack-smoke.mjs
// It refuses to run with live keys. It lists plans (read-only), initializes one test
// transaction for the smallest Aitherly test amount, verifies it (status "abandoned" until
// someone completes the hosted test checkout), and prints the hosted test checkout URL so the
// owner can complete it with Paystack's documented test card. No key value is printed.
import { loadEnv } from "./env.mjs";

const e = { ...loadEnv(), ...process.env };
const key = e.PAYSTACK_SECRET_KEY;
if (!key) { console.error("PAYSTACK_SECRET_KEY is not set in .env"); process.exit(1); }
if ((e.PAYSTACK_MODE ?? "test") !== "test" || !key.startsWith("sk_test_")) {
  console.error("Refusing: the smoke check runs only with PAYSTACK_MODE=test and an sk_test_ key."); process.exit(1);
}
const base = "https://api.paystack.co";
const call = async (method, path, body) => {
  const r = await fetch(base + path, { method, headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  return { http: r.status, ok: r.ok && j.status === true, message: j.message, data: j.data };
};

const plans = await call("GET", "/plan?perPage=5");
console.log(`GET /plan → HTTP ${plans.http} ${plans.ok ? "ok" : plans.message} (${Array.isArray(plans.data) ? plans.data.length : 0} plans)`);
if (!plans.ok) process.exit(1);
const reference = `ait-smoke-${Date.now()}`;
const init = await call("POST", "/transaction/initialize", { email: "smoke-test@example.com", amount: 10000, currency: e.PAYSTACK_CURRENCY || "NGN", reference, metadata: { purpose: "aitherly smoke test" } });
console.log(`POST /transaction/initialize → HTTP ${init.http} ${init.ok ? "ok" : init.message}`);
if (!init.ok) process.exit(1);
const ver = await call("GET", `/transaction/verify/${reference}`);
console.log(`GET /transaction/verify → HTTP ${ver.http} status=${ver.data?.status ?? "?"} (expected "abandoned" until the test checkout is completed)`);
console.log(`Test checkout (test mode, nothing is charged): ${init.data.authorization_url}`);
