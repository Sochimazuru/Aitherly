/**
 * Key vault: envelope encryption (ADR-009). Each secret gets a random 256-bit data key
 * (DEK); the plaintext is sealed with AES-256-GCM under the DEK and the DEK is wrapped
 * by the KMS adapter. Locally the KMS adapter is LocalKms with a KEK from .env.
 * Plaintext exists only inside `useSecret`. API serialisers only ever see last4.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { localKek, previousKeks } from "@aitherly/config";
import { withTx, type Tx } from "@aitherly/db";

export interface KmsAdapter {
  readonly keyId: string;
  wrap(dek: Buffer): { wrapped: Buffer; iv: Buffer };
  unwrap(wrapped: Buffer, iv: Buffer, keyId: string): Buffer;
}

function seal(key: Buffer, plaintext: Buffer) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([c.update(plaintext), c.final(), c.getAuthTag()]);
  return { iv, body };
}
function open(key: Buffer, iv: Buffer, body: Buffer) {
  const d = createDecipheriv("aes-256-gcm", key, iv);
  d.setAuthTag(body.subarray(body.length - 16));
  return Buffer.concat([d.update(body.subarray(0, body.length - 16)), d.final()]);
}

/** Local development KMS. A cloud KMS adapter (owner-dependent) implements the same port. */
export class LocalKms implements KmsAdapter {
  readonly keyId: string;
  constructor(private readonly kek: Buffer, private readonly previous: Buffer[] = []) {
    if (kek.length !== 32) throw new Error("KEK must be 32 bytes");
    this.keyId = LocalKms.idOf(kek);
  }
  static idOf(k: Buffer) { return `local:${createHash("sha256").update(k).digest("hex").slice(0, 12)}`; }
  wrap(dek: Buffer) { const { iv, body } = seal(this.kek, dek); return { wrapped: body, iv }; }
  unwrap(wrapped: Buffer, iv: Buffer, keyId: string) {
    const key = [this.kek, ...this.previous].find((k) => LocalKms.idOf(k) === keyId);
    if (!key) throw new Error(`Unknown key-encryption key ${keyId}`);
    return open(key, iv, wrapped);
  }
}

let kmsInstance: KmsAdapter | null = null;
export function kms(): KmsAdapter {
  // Current KEK wraps new data keys; previous KEKs (after a rotation) only unwrap existing ones.
  kmsInstance ??= new LocalKms(localKek(), previousKeks());
  return kmsInstance;
}
export function setKms(k: KmsAdapter) { kmsInstance = k; }

/** Store a secret in the current workspace (role app_vault). Returns id and last4. */
export async function putSecret(tx: Tx, purpose: string, plaintext: string): Promise<{ id: string; last4: string }> {
  const dek = randomBytes(32);
  const { iv, body } = seal(dek, Buffer.from(plaintext, "utf8"));
  const k = kms();
  const { wrapped, iv: dekIv } = k.wrap(dek);
  dek.fill(0);
  const last4 = plaintext.slice(-4);
  const row = await tx.as("app_vault", () => tx.one<{ id: string }>(
    `INSERT INTO infra.secret(workspace_id, purpose, kek_id, wrapped_dek, dek_iv, iv, ciphertext, last4)
     VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [purpose, k.keyId, wrapped, dekIv, iv, body, last4]));
  return { id: row.id, last4 };
}

export async function revokeSecret(tx: Tx, id: string) {
  await tx.as("app_vault", () => tx.query("UPDATE infra.secret SET revoked_at = now() WHERE id = $1", [id]));
}

/** Decrypt inside a short vault transaction, then run `fn` with the plaintext outside it. */
export async function useSecret<T>(workspaceId: string, secretId: string, fn: (plaintext: string) => Promise<T>): Promise<T> {
  const row = await withTx({ role: "app_vault", workspaceId }, (tx) => tx.maybe<{ kek_id: string; wrapped_dek: Buffer; dek_iv: Buffer; iv: Buffer; ciphertext: Buffer; revoked_at: string | null }>(
    "SELECT kek_id, wrapped_dek, dek_iv, iv, ciphertext, revoked_at FROM infra.secret WHERE id = $1", [secretId]));
  if (!row || row.revoked_at) throw new Error("Secret not found or revoked");
  const dek = kms().unwrap(row.wrapped_dek, row.dek_iv, row.kek_id);
  const plaintext = open(dek, row.iv, row.ciphertext).toString("utf8");
  dek.fill(0);
  return fn(plaintext);
}

/** Re-wrap every data key of the current workspace under the active KEK (rotation, no downtime). */
export async function rewrapWorkspaceSecrets(tx: Tx, from: KmsAdapter): Promise<number> {
  return tx.as("app_vault", async () => {
    const rows = await tx.many<{ id: string; kek_id: string; wrapped_dek: Buffer; dek_iv: Buffer }>(
      "SELECT id, kek_id, wrapped_dek, dek_iv FROM infra.secret FOR UPDATE");
    const to = kms();
    let n = 0;
    for (const r of rows) {
      if (r.kek_id === to.keyId) continue;
      const dek = from.unwrap(r.wrapped_dek, r.dek_iv, r.kek_id);
      const { wrapped, iv } = to.wrap(dek);
      dek.fill(0);
      await tx.query("UPDATE infra.secret SET kek_id = $2, wrapped_dek = $3, dek_iv = $4 WHERE id = $1", [r.id, to.keyId, wrapped, iv]);
      n++;
    }
    return n;
  });
}

/** Replace anything that looks like a credential before it reaches a log line. */
export function redactSecrets(s: string): string {
  return s
    .replace(/\b(sk-(?:ant-)?[A-Za-z0-9_-]{6})[A-Za-z0-9_-]{6,}/g, "$1…[redacted]")
    .replace(/\b(AIza[A-Za-z0-9_-]{4})[A-Za-z0-9_-]{10,}/g, "$1…[redacted]")
    .replace(/(Bearer\s+)[A-Za-z0-9._-]{8,}/gi, "$1[redacted]");
}
