import { describe, expect, it } from "vitest";
import { liveCheckoutAllowed } from "../src/payments/service";

/** Live money outside production is limited to the PAYMENTS_LIVE_REVIEWERS allow-list; unset means nobody. */
describe("liveCheckoutAllowed", () => {
  it("blocks every live checkout on staging when no reviewers are configured", () => {
    expect(liveCheckoutAllowed("live", "staging", undefined, "owner@example.com")).toBe(false);
    expect(liveCheckoutAllowed("live", "staging", "", "owner@example.com")).toBe(false);
  });
  it("allows only listed reviewers on staging (case and spacing insensitive)", () => {
    const list = " Owner@Example.com , second@example.com";
    expect(liveCheckoutAllowed("live", "staging", list, "owner@example.com")).toBe(true);
    expect(liveCheckoutAllowed("live", "staging", list, "SECOND@example.com ")).toBe(true);
    expect(liveCheckoutAllowed("live", "staging", list, "stranger@example.com")).toBe(false);
  });
  it("never restricts test mode or non-staging stages (production has its own live gate)", () => {
    expect(liveCheckoutAllowed("live", "local", undefined, "anyone@example.com")).toBe(true);
    expect(liveCheckoutAllowed("test", "staging", undefined, "anyone@example.com")).toBe(true);
    expect(liveCheckoutAllowed("live", "production", undefined, "anyone@example.com")).toBe(true);
  });
});
