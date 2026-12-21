import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { createFinding, createProject } from "../domain/factories";
import { createCustomEntry } from "./myLibrary";

/** Writes a database as the version before the library store left it. */
function seedVersion1(records: { project: object; finding: object }): Promise<void> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("debrief", 1);
    open.onupgradeneeded = () => {
      const db = open.result;
      db.createObjectStore("projects", { keyPath: "id" });
      db.createObjectStore("findings", { keyPath: "id" }).createIndex("projectId", "projectId");
      db.createObjectStore("assets", { keyPath: "id" }).createIndex("projectId", "projectId");
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(["projects", "findings"], "readwrite");
      tx.objectStore("projects").put(records.project);
      tx.objectStore("findings").put(records.finding);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
  });
}

describe("the database upgrade to the library store", () => {
  it("keeps every project and finding of version 1, and adds the library", async () => {
    const project = createProject("Before the library");
    const finding = { ...createFinding(project.id), title: "Kept", number: 1 };
    await seedVersion1({ project, finding });

    const db = await import("./db");
    expect((await db.listProjects()).map((p) => p.name)).toEqual(["Before the library"]);
    expect((await db.listFindings(project.id)).map((f) => f.title)).toEqual(["Kept"]);
    expect(await db.listLibraryEntries()).toEqual([]);

    const entry = createCustomEntry({ title: "Mine" });
    await db.putLibraryEntries([entry]);
    expect(await db.listLibraryEntries()).toEqual([entry]);
    await db.deleteLibraryEntry(entry.id);
    expect(await db.listLibraryEntries()).toEqual([]);
  });
});
