import "fake-indexeddb/auto";
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { createFinding, createProject } from "../domain/factories";
import { findingRef } from "../domain/numbering";
import {
  deleteProject,
  getProject,
  listFindings,
  putProjectBundle,
  renameProject,
  saveEdits,
} from "./db";
import { exportProject, importProject } from "./transfer";

/** A project file exported by the version before affected assets and stable IDs. */
const LEGACY = new URL("../../tests/fixtures/legacy-project.findingsmith.json", import.meta.url);

describe("importing a project file", () => {
  it("from before stable IDs keeps the IDs it printed and every location", async () => {
    const project = await importProject(await readFile(LEGACY, "utf8"));
    const findings = await listFindings(project.id);
    const byId = Object.fromEntries(
      findings.map((f) => [findingRef(project.idPrefix, f.number), f]),
    );
    // The old build printed F-01 to F-04 in severity order.
    expect(Object.keys(byId).sort()).toEqual(["F-001", "F-002", "F-003", "F-004"]);
    expect(byId["F-001"]?.title).toBe("SQL injection in the login form");
    expect(byId["F-001"]?.assets).toEqual([
      "GET, POST https://app.example.com/login (username)",
      "app.example.com:443",
      "api.example.com",
      "admin.example.com",
    ]);
    expect(byId["F-001"]?.properties).toEqual(["cvss", "cwe"]);
    expect(byId["F-002"]?.title).toBe("Open redirect after sign-in");
    expect(byId["F-002"]?.assets).toEqual(["Parameter: redirect_uri"]);
    expect(byId["F-003"]?.title).toBe("Telnet service exposed");
    expect(byId["F-003"]?.assets).toEqual(["Port 23"]);
    expect(byId["F-004"]?.assets).toEqual([]);
    expect(project).toMatchObject({ version: "1.0", history: [], approach: "", reviewedBy: "" });
  });

  it("exported by this version comes back the same", async () => {
    const source = {
      ...createProject("Retest"),
      version: "1.1",
      approach: "Grey box" as const,
      reviewedBy: "J. Mwangi",
      history: [{ version: "1.0", date: "2026-03-20", author: "R. Okafor", description: "Final" }],
    };
    const kept = {
      ...createFinding(source.id, { number: 4 }),
      title: "Kept",
      assets: ["10.0.4.12:445", "Password reset"],
      properties: ["cvss" as const, "cve" as const],
      cve: "CVE-2021-44228",
    };
    await putProjectBundle(source, [kept], []);

    const copy = await importProject(await (await exportProject(source.id)).text());
    const [finding] = await listFindings(copy.id);
    expect(copy).toMatchObject({
      version: "1.1",
      approach: "Grey box",
      reviewedBy: "J. Mwangi",
      history: source.history,
    });
    expect(finding).toMatchObject({
      number: 4,
      title: "Kept",
      assets: kept.assets,
      properties: kept.properties,
      cve: kept.cve,
    });
  });
});

describe("a project changed in another tab since this one listed it", () => {
  it("is exported as it is stored, with the deleted IDs it must not give again", async () => {
    const listed = createProject("Listed");
    await putProjectBundle({ ...listed, body: "Newer", lastNumber: 5 }, [], []);
    const copy = await importProject(await (await exportProject(listed.id)).text());
    expect(copy).toMatchObject({ body: "Newer", lastNumber: 5 });
  });

  it("is renamed without losing what was written there", async () => {
    const listed = createProject("Before");
    await putProjectBundle({ ...listed, body: "Newer", lastNumber: 5 }, [], []);
    expect(await renameProject(listed.id, "After")).toBe(true);
    expect(await getProject(listed.id)).toMatchObject({
      name: "After",
      body: "Newer",
      lastNumber: 5,
    });
  });

  it("is not exported as an empty file, nor renamed or edited back into being, once deleted", async () => {
    const listed = createProject("Gone");
    await putProjectBundle(listed, [createFinding(listed.id, { number: 1 })], []);
    await deleteProject(listed.id);
    await expect(exportProject(listed.id)).rejects.toThrow("deleted in another tab");
    expect(await renameProject(listed.id, "Back")).toBe(false);
    expect(await saveEdits(listed.id, { project: listed })).toBe(false);
    expect(await getProject(listed.id)).toBeUndefined();
  });
});

describe("loading a project saved before stable IDs", () => {
  it("numbers its findings once and stores the numbers", async () => {
    const project = createProject("Old");
    const old = (title: string, cvss: string, order: number) => {
      const { number: _, ...rest } = { ...createFinding(project.id, { order }), title, cvss };
      return rest as never;
    };
    await putProjectBundle(project, [old("low", "3.1", 0), old("critical", "9.8", 1)], []);
    const first = await listFindings(project.id);
    expect(first.map((f) => [f.title, f.number])).toEqual([
      ["low", 2],
      ["critical", 1],
    ]);
    // Read again, nothing changes: the numbers were stored.
    expect((await listFindings(project.id)).map((f) => f.number)).toEqual([2, 1]);
  });
});
