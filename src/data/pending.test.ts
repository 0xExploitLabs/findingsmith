import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFinding, createProject } from "../domain/factories";

/** A tab of its own: the module holds what a tab knows, the browser's storage is shared. */
async function openTab() {
  vi.resetModules();
  return import("./db");
}

beforeEach(() => {
  const stored = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  });
});

describe("an edit cut off as its tab closed", () => {
  it("outlives a save in another tab, and is written when the browser next reads", async () => {
    const project = createProject("Two tabs");
    const cutOff = { ...createFinding(project.id), title: "Before", number: 1 };
    const other = { ...createFinding(project.id), title: "Other", number: 2 };
    const closing = await openTab();
    await closing.putProjectBundle(project, [cutOff, other], []);
    closing.stashPending([], [{ ...cutOff, title: "Typed as it closed" }]);

    const staying = await openTab();
    await staying.getProject(project.id);
    // The replay above has written it. Cut off again, with that tab already open:
    closing.stashPending([], [{ ...cutOff, title: "Typed later still" }]);
    const mark = staying.stashPending([], [{ ...other, title: "Other, edited" }]);
    await staying.saveEdits(project.id, { findings: [{ ...other, title: "Other, edited" }] });
    staying.clearPending(mark);

    const next = await openTab();
    expect((await next.listFindings(project.id)).map((f) => f.title).sort()).toEqual([
      "Other, edited",
      "Typed later still",
    ]);
  });
});
