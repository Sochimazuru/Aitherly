/**
 * Worker email delivery (deliverOutbox) against a local stand-in for the Resend API:
 * request shape, success, transient vs permanent failures, capture mode, and no double sends
 * under concurrent delivery. Plus the email configuration guards.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { withTx } from "@aitherly/db";
import { deliverOutbox } from "@aitherly/core";
import { resetEnvForTests } from "@aitherly/config";
import { boot, owner } from "./helpers";

interface Req { auth?: string; idem?: string; body: any }
let srv: Server, base = "";
const received: Req[] = [];
let mode: "ok" | "500" | "408" | "429" | "422" = "ok";
const key = `re_test_${randomBytes(12).toString("hex")}`; // generated per run; not a real key
const deliver = () => deliverOutbox((fn) => withTx({ role: "app_auth" }, fn));

async function queue(n: number, tag: string) {
  const ids: string[] = [];
  await owner(async (c) => {
    for (let i = 0; i < n; i++) {
      const r = await c.query(`INSERT INTO core.email_outbox(to_email, template, subject, text_body, html_body, status, provider)
        VALUES ($1, 'verify_email', $2, 'text', '<p>html</p>', 'queued', 'resend') RETURNING id`, [`${tag}-${i}@test.example`, `Subject ${tag} ${i}`]);
      ids.push(r.rows[0].id);
    }
  });
  return ids;
}
const rows = (ids: string[]) => owner(async (c) => (await c.query("SELECT id, status, provider_id, error, sent_at FROM core.email_outbox WHERE id = ANY($1)", [ids])).rows);

beforeAll(async () => {
  await boot();
  // Leave no queued messages from other suites in the way.
  await owner((c) => c.query("UPDATE core.email_outbox SET status = 'captured' WHERE status = 'queued'"));
  srv = createServer((req, res) => {
    let raw = ""; req.on("data", (d) => (raw += d));
    req.on("end", () => {
      if (req.method !== "POST" || req.url !== "/emails") { res.writeHead(404).end(); return; }
      received.push({ auth: req.headers.authorization, idem: req.headers["idempotency-key"] as string, body: JSON.parse(raw) });
      if (mode === "500" || mode === "408" || mode === "429") { res.writeHead(Number(mode), { "Content-Type": "application/json" }).end('{"message":"try again"}'); return; }
      if (mode === "422") { res.writeHead(422, { "Content-Type": "application/json" }).end('{"message":"invalid from"}'); return; }
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ id: `res_${randomUUID()}` }));
    });
  });
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
  Object.assign(process.env, { EMAIL_PROVIDER: "resend", RESEND_API_KEY: key, EMAIL_FROM: "Aitherly <no-reply@mail.theaitherly.com>", RESEND_API_BASE: base });
  resetEnvForTests();
});
afterAll(async () => {
  for (const k of ["EMAIL_PROVIDER", "RESEND_API_KEY", "EMAIL_FROM", "RESEND_API_BASE"]) delete process.env[k];
  resetEnvForTests();
  await new Promise((r) => srv.close(r));
});

describe("deliverOutbox through Resend", () => {
  it("sends a queued message with the documented request shape and records the provider id", async () => {
    received.length = 0; mode = "ok";
    const [id] = await queue(1, "ok");
    expect(await deliver()).toBe(1);
    expect(received).toHaveLength(1);
    const r = received[0];
    expect(r.auth).toBe(`Bearer ${key}`);
    expect(r.idem).toBe(id); // outbox id as the Idempotency-Key
    expect(r.body).toEqual({ from: "Aitherly <no-reply@mail.theaitherly.com>", to: ["ok-0@test.example"], subject: "Subject ok 0", text: "text", html: "<p>html</p>" });
    const [row] = await rows([id]);
    expect(row).toMatchObject({ status: "sent", error: null });
    expect(row.provider_id).toMatch(/^res_/);
    expect(row.sent_at).not.toBeNull();
  });

  it("keeps a message queued on a transient failure (5xx) and sends it on the next sweep", async () => {
    received.length = 0; mode = "500";
    const [id] = await queue(1, "retry");
    expect(await deliver()).toBe(0);
    expect((await rows([id]))[0]).toMatchObject({ status: "queued", error: "HTTP 500" });
    mode = "ok";
    expect(await deliver()).toBe(1);
    expect((await rows([id]))[0]).toMatchObject({ status: "sent", error: null });
    expect(new Set(received.map((r) => r.idem))).toEqual(new Set([id])); // same idempotency key on the retry
  });

  for (const code of ["408", "429"] as const) {
    it(`treats HTTP ${code} as transient: queued, then sent with the same idempotency key`, async () => {
      received.length = 0; mode = code;
      const [id] = await queue(1, `t${code}`);
      expect(await deliver()).toBe(0);
      expect((await rows([id]))[0]).toMatchObject({ status: "queued", error: `HTTP ${code}` });
      mode = "ok";
      expect(await deliver()).toBe(1);
      expect((await rows([id]))[0].status).toBe("sent");
      expect(received.map((r) => r.idem)).toEqual([id, id]);
    });
  }

  it("keeps a message queued when the provider cannot be reached (network error)", async () => {
    const [id] = await queue(1, "net");
    process.env.RESEND_API_BASE = "http://127.0.0.1:1"; resetEnvForTests();
    try {
      expect(await deliver()).toBe(0);
      const [row] = await rows([id]);
      expect(row.status).toBe("queued");
      expect(row.error).toBeTruthy();
    } finally {
      process.env.RESEND_API_BASE = base; resetEnvForTests();
      mode = "ok"; await deliver();
    }
  });

  it("marks a message failed on a permanent client error (4xx) and does not retry it", async () => {
    received.length = 0; mode = "422";
    const [id] = await queue(1, "bad");
    expect(await deliver()).toBe(0);
    expect((await rows([id]))[0]).toMatchObject({ status: "failed", error: "HTTP 422" });
    mode = "ok";
    expect(await deliver()).toBe(0);
    expect(received).toHaveLength(1);
  });

  it("never sends the same message twice when two deliveries run at once", async () => {
    received.length = 0; mode = "ok";
    const ids = await queue(6, "race");
    const [a, b] = await Promise.all([deliver(), deliver()]);
    expect(a + b).toBe(6);
    const idems = received.map((r) => r.idem);
    expect(idems).toHaveLength(6);
    expect(new Set(idems)).toEqual(new Set(ids));
    expect((await rows(ids)).every((r) => r.status === "sent")).toBe(true);
  });

  it("does nothing in capture mode", async () => {
    received.length = 0;
    const [id] = await queue(1, "capture");
    process.env.EMAIL_PROVIDER = "capture"; resetEnvForTests();
    try {
      expect(await deliver()).toBe(0);
      expect(received).toHaveLength(0);
      expect((await rows([id]))[0].status).toBe("queued");
    } finally {
      process.env.EMAIL_PROVIDER = "resend"; resetEnvForTests();
      await owner((c) => c.query("UPDATE core.email_outbox SET status = 'captured' WHERE id = $1", [id]));
    }
  });
});

describe("email configuration guards", () => {
  const check = async (vars: Record<string, string | undefined>) => {
    const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
    const apply = (entries: [string, string | undefined][]) => { for (const [k, v] of entries) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } };
    apply(Object.entries(vars));
    resetEnvForTests();
    try { const { env } = await import("@aitherly/config"); env(); return null; }
    catch (e) { return (e as Error).message; }
    finally { apply(Object.entries(saved)); resetEnvForTests(); }
  };
  it("resend without an API key or sender is refused", async () => {
    expect(await check({ RESEND_API_KEY: undefined })).toMatch(/needs RESEND_API_KEY and EMAIL_FROM/);
    expect(await check({ EMAIL_FROM: undefined })).toMatch(/needs RESEND_API_KEY and EMAIL_FROM/);
  });
  it("a malformed sender is refused; both address forms are accepted", async () => {
    expect(await check({ EMAIL_FROM: "not an address" })).toMatch(/EMAIL_FROM must be/);
    expect(await check({ EMAIL_FROM: "no-reply@mail.theaitherly.com" })).toBeNull();
    expect(await check({ EMAIL_FROM: "Aitherly <no-reply@mail.theaitherly.com>" })).toBeNull();
  });
  it("the Resend API override may only point at a loopback server", async () => {
    expect(await check({ RESEND_API_BASE: "https://example.com" })).toMatch(/RESEND_API_BASE may only point at a loopback/);
  });
  it("error messages never contain the API key", async () => {
    const msg = await check({ EMAIL_FROM: "not an address" });
    expect(msg).not.toContain(key);
  });
});
