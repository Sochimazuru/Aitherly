import type { ErrorCode } from "@aitherly/contracts";

const STATUS: Record<ErrorCode, number> = {
  unauthenticated: 401, forbidden: 403, not_found: 404, validation_failed: 422, insufficient_credits: 402,
  quota_exceeded: 429, plan_required: 402, rate_limited: 429, conflict: 409, provider_error: 502, bad_origin: 403, internal: 500,
};

export class AppError extends Error {
  constructor(readonly code: ErrorCode, message: string, readonly details?: unknown) {
    super(message);
    this.name = "AppError";
  }
  get status() { return STATUS[this.code]; }
  toJSON() { return { error: { code: this.code, message: this.message, ...(this.details !== undefined ? { details: this.details } : {}) } }; }
}

export const notFound = (what = "Resource") => new AppError("not_found", `${what} not found`);
export const forbidden = (msg = "You do not have permission to do this") => new AppError("forbidden", msg);
