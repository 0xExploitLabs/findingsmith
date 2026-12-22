import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "./toast";

describe("a toast with an action", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.runAllTimers();
    vi.useRealTimers();
  });

  const offer = () => {
    const missed = vi.fn();
    const dismiss = toast("3 findings deleted", "ok", { label: "Undo", run: () => {}, missed });
    return { missed, dismiss };
  };

  it("tells the action it was missed when it runs out, once", () => {
    const { missed } = offer();
    vi.advanceTimersByTime(5000);
    expect(missed).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(missed).toHaveBeenCalledTimes(1);
  });

  it("can be taken away before its time, and says so once", () => {
    const { missed, dismiss } = offer();
    dismiss();
    dismiss();
    vi.runAllTimers();
    expect(missed).toHaveBeenCalledTimes(1);
  });

  it("is missed when newer toasts push it off the page", () => {
    const { missed } = offer();
    toast("One");
    toast("Two");
    expect(missed).not.toHaveBeenCalled();
    toast("Three");
    expect(missed).toHaveBeenCalledTimes(1);
  });
});
