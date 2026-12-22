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
    key: (index: number) => [...stored.keys()][index] ?? null,
    get length() {
      return stored.size;
    },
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

  it("leaves another tab's edit of the same finding alone, each with what it started from", async () => {
    const project = createProject("Two tabs");
    const at = (second: number) => `2026-12-22T10:00:0${second}.000Z`;
    const read = { ...createFinding(project.id), title: "Read", updatedAt: at(0) };
    const renamed = { ...read, title: "Renamed", updatedAt: at(1) };
    const later = { ...renamed, cwe: "CWE-89", updatedAt: at(2) };
    // As the local program keeps them: the website merges nothing, and keeps no start.
    const open = () => {
      vi.resetModules();
      return import("./pending");
    };
    const [one, two] = [await open(), await open()];
    two.stashPending([], [later], { project: null, findings: [renamed] });
    const mark = one.stashPending([], [renamed], { project: null, findings: [read] });
    const kept = () => one.readPending().map((p) => [p.findings, p.base?.findings]);
    expect(kept()).toEqual([
      [[renamed], [read]],
      [[later], [renamed]],
    ]);
    one.clearPending(mark);
    expect(kept()).toEqual([[[later], [renamed]]]);
  });

  it("is the later one of two, whichever tab has edited something else since", async () => {
    const project = createProject("Two tabs");
    const at = (second: number) => `2099-12-22T10:00:0${second}.000Z`;
    const [shared, other] = [createFinding(project.id), createFinding(project.id)];
    const [one, two] = [await openTab(), await openTab()];
    await one.putProjectBundle(project, [shared, other], []);
    one.stashPending(
      [],
      [
        { ...shared, title: "Earlier", updatedAt: at(1) },
        { ...other, title: "Last", updatedAt: at(3) },
      ],
    );
    two.stashPending([], [{ ...shared, title: "Later", updatedAt: at(2) }]);
    const next = await openTab();
    expect((await next.listFindings(project.id)).map((f) => f.title).sort()).toEqual([
      "Last",
      "Later",
    ]);
  });

  it("is written too when version 0.2.0 kept it", async () => {
    const project = createProject("Updated");
    const finding = createFinding(project.id);
    const before = await openTab();
    await before.putProjectBundle(project, [finding], []);
    const cutOff = { ...finding, title: "Typed in 0.2.0" };
    localStorage.setItem(
      "findingsmith:pending",
      JSON.stringify({ projects: [], findings: [cutOff] }),
    );
    const next = await openTab();
    expect((await next.listFindings(project.id)).map((f) => f.title)).toEqual(["Typed in 0.2.0"]);
    expect(localStorage.getItem("findingsmith:pending")).toBeNull();
  });

  it("is given up only after some weeks", async () => {
    const { isOutdated } = await import("./pending");
    const daysAgo = (days: number) => ({
      projects: [],
      findings: [
        {
          ...createFinding("p"),
          updatedAt: new Date(Date.now() - days * 86_400_000).toISOString(),
        },
      ],
    });
    expect([isOutdated(daysAgo(20)), isOutdated(daysAgo(40))]).toEqual([false, true]);
  });
});
