import { test } from "node:test";
import assert from "node:assert/strict";
import { rateLimit, resetRateLimits } from "@/server/rate-limit";

test("allows up to max calls per window, then blocks with a retry hint", () => {
  resetRateLimits();
  for (let i = 0; i < 3; i++) assert.equal(rateLimit("k", 3, 60_000, 1_000 + i).ok, true);
  const blocked = rateLimit("k", 3, 60_000, 2_000);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.retryAfterSeconds >= 58 && blocked.retryAfterSeconds <= 60);
});

test("window slides and keys are independent", () => {
  resetRateLimits();
  rateLimit("a", 1, 1_000, 0);
  assert.equal(rateLimit("a", 1, 1_000, 500).ok, false);
  assert.equal(rateLimit("b", 1, 1_000, 500).ok, true);
  assert.equal(rateLimit("a", 1, 1_000, 1_500).ok, true);
});
