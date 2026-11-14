/** Per-process concurrency limit for provider calls (AI_MAX_CONCURRENCY). FIFO; a released slot passes straight to the next waiter. */
import { env } from "@aitherly/config";

let active = 0;
const waiting: (() => void)[] = [];

export async function limit<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= env().AI_MAX_CONCURRENCY) await new Promise<void>((r) => waiting.push(r));
  else active++;
  try { return await fn(); }
  finally { const next = waiting.shift(); if (next) next(); else active--; }
}
