import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText } from "./clipboard";

describe("copyText", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("puts the text on the clipboard", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await copyText("one sentence")).toBe(true);
    expect(writeText).toHaveBeenCalledExactlyOnceWith("one sentence");
  });

  it("says so when the browser refuses", async () => {
    const writeText = () => Promise.reject(new DOMException("denied", "NotAllowedError"));
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await copyText("one sentence")).toBe(false);
  });

  it("says so where there is no clipboard, as on a page over plain HTTP", async () => {
    vi.stubGlobal("navigator", {});
    expect(await copyText("one sentence")).toBe(false);
  });
});
