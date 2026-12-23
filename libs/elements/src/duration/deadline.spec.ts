import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { onDeadline } from "./deadline";

const DAY = 86_400_000;

describe("onDeadline", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("calls the listener once, at the moment itself", () => {
    const listener = vi.fn();

    onDeadline(Date.now() + 1234, listener);

    vi.advanceTimersByTime(1233);
    expect(listener).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(listener).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(DAY);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("waits for moments further away than setTimeout can reach", () => {
    const listener = vi.fn();

    onDeadline(Date.now() + 60 * DAY, listener);

    vi.advanceTimersByTime(60 * DAY - 1);
    expect(listener).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("can be cancelled", () => {
    const listener = vi.fn();
    const cancel = onDeadline(Date.now() + 60 * DAY, listener);

    vi.advanceTimersByTime(30 * DAY);
    cancel();
    vi.advanceTimersByTime(60 * DAY);

    expect(listener).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
