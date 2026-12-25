import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { scheduleChecks } from "./schedule";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("waits after startup until idle, then looks again every hour", async () => {
  let idle = false;
  const check = vi.fn();
  scheduleChecks(() => idle, check);
  expect(check).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(10 * 60_000);
  expect(check).not.toHaveBeenCalled();
  idle = true;
  await vi.advanceTimersByTimeAsync(60_000);
  expect(check).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(59 * 60_000);
  expect(check).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(check).toHaveBeenCalledTimes(2);
});
