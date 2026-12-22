import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFinding, createProject, newId } from "../src/domain/factories";
import type { Finding, Project } from "../src/domain/types";
import { withSection } from "../src/markdown/sections";
import { openStore, Replaced, type Store } from "./store";

let home: string;
let store: Store;

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "findingsmith-store-"));
  store = await openStore(home);
});
afterEach(() => rm(home, { recursive: true, force: true }));

const projectFile = (p: Project) => join(home, "projects", p.id, "project.json");
const findingFile = (f: Finding) => join(home, "projects", f.projectId, "findings", `${f.id}.json`);

async function projectWith(...titles: string[]) {
  const project = createProject("Acme");
  const findings = titles.map((title, i) => ({
    ...createFinding(project.id, { order: i, number: i + 1 }),
    title,
  }));
  await store.putProjectBundle(project, findings, []);
  return { project, findings };
}

const titlesOf = async (id: string) => (await store.listFindings(id)).findings.map((f) => f.title);

describe("what is stored", () => {
  it("is there for the next server that opens the folder", async () => {
    const { project } = await projectWith("One", "Two");
    const next = await openStore(home);
    expect((await next.listProjects()).projects).toEqual([project]);
    expect((await next.listFindings(project.id)).findings.map((f) => f.title)).toEqual([
      "One",
      "Two",
    ]);
  });

  it.skipIf(process.platform === "win32")("can be read by its owner only", async () => {
    const { project, findings } = await projectWith("One");
    const mode = async (path: string) => (await stat(path)).mode & 0o777;
    expect(await mode(projectFile(project))).toBe(0o600);
    expect(await mode(findingFile(findings[0] as Finding))).toBe(0o600);
    expect(await mode(join(home, "projects"))).toBe(0o700);
    expect(await mode(join(home, "projects", project.id))).toBe(0o700);
    expect(await mode(join(home, "projects", project.id, "findings"))).toBe(0o700);
  });

  it("leaves nothing half-written behind, and what a crash left is cleared", async () => {
    await projectWith("One");
    expect(await readdir(join(home, "tmp"))).toEqual([]);
    await writeFile(join(home, "tmp", newId()), "{");
    // The data folder can be one that was there before, with a "tmp" of its owner's.
    await writeFile(join(home, "tmp", "mine.txt"), "keep");
    await openStore(home);
    expect(await readdir(join(home, "tmp"))).toEqual(["mine.txt"]);
  });
});

describe("an ID that is not a UUID", () => {
  const ids = ["../../etc", "..", "", "a/b", "A0000000-0000-4000-8000-000000000000", "x\0"];

  it.each(ids)("%j is refused before it reaches a path", async (id) => {
    const project = { ...createProject("Out"), id };
    await expect(store.getProject(id)).rejects.toThrow("not a valid ID");
    await expect(store.putProject(project)).rejects.toThrow("not a valid ID");
    await expect(store.deleteProject(id)).rejects.toThrow("not a valid ID");
    await expect(store.listFindings(id)).rejects.toThrow("not a valid ID");
    await expect(store.getAsset(id)).rejects.toThrow("not a valid ID");
    await expect(store.deleteLibraryEntry(id)).rejects.toThrow("not a valid ID");
  });

  it("is refused inside a project too, with nothing written", async () => {
    const { project } = await projectWith("One");
    const bad = { ...createFinding(project.id), id: "../project", title: "Out" };
    await expect(
      store.saveEdits({ projectId: project.id, project: null, findings: [bad] }),
    ).rejects.toThrow("not a valid ID");
    await expect(store.deleteFindings(project.id, ["../project"])).rejects.toThrow(
      "not a valid ID",
    );
    expect(await store.getProject(project.id)).toEqual(project);
  });
});

describe("a file that cannot be read", () => {
  it("is reported, and neither overwritten nor in the way of the others", async () => {
    const { project, findings } = await projectWith("Broken", "Fine");
    const broken = findings[0] as Finding;
    await writeFile(findingFile(broken), '{"id": "cut o');

    const { findings: read, unreadable } = await store.listFindings(project.id);
    expect(read.map((f) => f.title)).toEqual(["Fine"]);
    expect(unreadable).toEqual([findingFile(broken)]);

    const edits = { projectId: project.id, project: null, findings: [broken] };
    await expect(store.saveEdits(edits)).rejects.toThrow("could not be read");
    expect(await readFile(findingFile(broken), "utf8")).toBe('{"id": "cut o');
  });

  it("is a project's own too: listed as unreadable, never as deleted or new", async () => {
    const { project } = await projectWith("One");
    await writeFile(projectFile(project), "[]");
    expect(await store.listProjects()).toEqual({
      projects: [],
      unreadable: [projectFile(project)],
    });
    await expect(store.getProject(project.id)).rejects.toThrow("could not be read");
    await expect(store.putProject(project)).rejects.toThrow("could not be read");
    await expect(store.renameProject(project.id, "New")).rejects.toThrow("could not be read");
    expect(await readFile(projectFile(project), "utf8")).toBe("[]");
  });

  it("is also one that holds another record than its name says", async () => {
    const { project, findings } = await projectWith("One");
    const copy = join(home, "projects", project.id, "findings", `${newId()}.json`);
    await writeFile(copy, JSON.stringify(findings[0]));
    expect((await store.listFindings(project.id)).unreadable).toEqual([copy]);
  });

  it("is not a stray file, which is left out", async () => {
    const { project } = await projectWith("One");
    await writeFile(join(home, "projects", project.id, "findings", ".DS_Store"), "");
    await mkdir(join(home, "projects", "notes"));
    expect((await store.listFindings(project.id)).unreadable).toEqual([]);
    expect((await store.listProjects()).unreadable).toEqual([]);
  });
});

describe("a write that fails", () => {
  it.skipIf(process.platform === "win32")("leaves the file as it was", async () => {
    const { project, findings } = await projectWith("Before");
    // A folder where the temporary file would go: nothing can be written there.
    await rm(join(home, "tmp"), { recursive: true });
    await writeFile(join(home, "tmp"), "");
    const after = { ...(findings[0] as Finding), title: "After" };
    await expect(
      store.saveEdits({ projectId: project.id, project: null, findings: [after] }),
    ).rejects.toThrow();
    expect(await titlesOf(project.id)).toEqual(["Before"]);
  });
});

describe("edits", () => {
  it("are written only while the project exists", async () => {
    const project = createProject("Gone");
    const finding = createFinding(project.id);
    const edits = { projectId: project.id, project, findings: [finding] };
    expect(await store.saveEdits(edits)).toEqual({ kept: false, changed: false });
    expect(await store.listProjects()).toEqual({ projects: [], unreadable: [] });
  });

  it("do not reach another project", async () => {
    const { project } = await projectWith("One");
    const { findings } = await projectWith("Other's");
    const edits = { projectId: project.id, project: null, findings };
    await expect(store.saveEdits(edits)).rejects.toThrow("another project");
  });

  it("replayed from a closed tab leave deleted findings deleted and later edits in place", async () => {
    const { project, findings } = await projectWith("Deleted", "Edited since", "Cut off");
    const [deleted, edited, cutOff] = findings as [Finding, Finding, Finding];
    const at = (f: Finding, title: string, second: number) => ({
      ...f,
      title,
      updatedAt: new Date(Date.parse(f.updatedAt) + second * 1000).toISOString(),
    });
    await store.deleteFindings(project.id, [deleted.id]);
    await store.saveEdits({
      projectId: project.id,
      project: null,
      findings: [at(edited, "Newest", 20)],
    });
    await store.saveEdits({
      projectId: project.id,
      project: null,
      findings: [at(deleted, "Back", 10), at(edited, "Older", 10), at(cutOff, "Typed", 10)],
      onlyNewer: true,
    });
    expect(await titlesOf(project.id)).toEqual(["Newest", "Typed"]);
  });
});

describe("an edit of a finding that changed since the tab read it", () => {
  const later = (f: Finding, seconds: number) =>
    new Date(Date.parse(f.updatedAt) + seconds * 1000).toISOString();

  async function shared() {
    const { project, findings } = await projectWith("One");
    const read = findings[0] as Finding;
    const save = (edit: Partial<Finding>, base: Finding | null = read, onlyNewer = false) =>
      store.saveEdits({
        projectId: project.id,
        project: null,
        findings: [{ ...read, updatedAt: later(read, 1), ...edit }],
        base: { project: null, findings: base ? [base] : [] },
        onlyNewer,
      });
    const write = async (title: string, text: string, revision?: string) => {
      const answer = await store.writeSection({
        projectId: project.id,
        ref: "F-001",
        findingId: read.id,
        title,
        text,
        revision,
      });
      if (answer.kind !== "written") throw new Error(answer.kind);
      return answer;
    };
    const now = async () => (await store.listFindings(project.id)).findings[0] as Finding;
    return { project, read, save, write, now };
  }
  const typed = (f: Finding, text: string) => withSection(f.body, "Description", text);

  it("keeps both, whichever is stored first, and tells the tab", async () => {
    const { read, save, write, now } = await shared();
    await write("Impact", "The agent's.");
    const saved = await save({ body: typed(read, "Typed."), title: "Renamed" });
    expect(saved).toEqual({ kept: true, changed: true });
    await write("Remediation", "The agent's too.");
    const { body, title } = await now();
    expect(title).toBe("Renamed");
    for (const text of ["Typed.", "The agent's.", "The agent's too."]) expect(body).toContain(text);
  });

  it("keeps both over several saves the tab makes before it reads again", async () => {
    const { read, save, write, now } = await shared();
    const first = { ...read, updatedAt: later(read, 1), body: typed(read, "Ty") };
    await save(first);
    await write("Impact", "The agent's.");
    const second = { ...read, updatedAt: later(read, 2), body: typed(read, "Typed") };
    await save(second, first);
    await save({ ...read, updatedAt: later(read, 3), body: typed(read, "Typed on.") }, second);
    expect((await now()).body).toContain("Typed on.");
    expect((await now()).body).toContain("The agent's.");
  });

  it("joins an edit that was cut off, though the agent wrote later", async () => {
    const { read, save, write, now } = await shared();
    await write("Impact", "The agent's.");
    await write("Description", "The agent's too.");
    expect((await now()).updatedAt > later(read, -1)).toBe(true);
    const cutOff = { body: typed(read, "Cut off."), updatedAt: later(read, 0.001) };
    await save(cutOff, read, true);
    const { body } = await now();
    expect(body).toContain("The agent's.");
    // The same section: the tester's stands.
    expect(body).toContain("Cut off.");
    expect(body).not.toContain("The agent's too.");
  });

  it("is kept when it was cut off after the clock was set back", async () => {
    const { read, save, now } = await shared();
    await save({ title: "Edited", updatedAt: later(read, 3600) });
    const before = await now();
    await save({ ...before, title: "Edited again", updatedAt: later(read, 1) }, before, true);
    expect((await now()).title).toBe("Edited again");
  });

  it("is not made twice: an agent may have replaced its text since, knowing it", async () => {
    const { read, save, write, now } = await shared();
    const edit = { body: typed(read, "Typed."), updatedAt: later(read, 0.001) };
    await save(edit);
    const { revision } = await write("Impact", "x");
    await write("Description", "Agreed.", revision);
    await save(edit, read, true);
    expect((await now()).body).toContain("Agreed.");
  });

  it("keeps what an agent will change of the project too", async () => {
    const { project } = await shared();
    const change = (edit: Partial<Project>) =>
      store.saveEdits({
        projectId: project.id,
        project: { ...project, ...edit },
        findings: [],
        base: { project, findings: [] },
      });
    await change({ client: "Northwind", body: withSection(project.body, "Scope", "One host.") });
    await change({ version: "1.1", body: withSection(project.body, "Methodology", "By hand.") });
    const stored = await store.getProject(project.id);
    expect(stored).toMatchObject({ client: "Northwind", version: "1.1" });
    expect(stored?.body).toContain("One host.");
    expect(stored?.body).toContain("By hand.");
  });
});

describe("a finding from an agent", () => {
  it("gets the next number and place, and is added once though asked twice", async () => {
    const { project } = await projectWith("One");
    const id = newId();
    const first = await store.addFinding(project.id, id, { title: "Agent's" });
    expect(first?.finding).toMatchObject({ id, number: 2, order: 1, title: "Agent's" });
    const again = await store.addFinding(project.id, id, { title: "Agent's" });
    expect(again).toEqual(first);
    expect(await titlesOf(project.id)).toEqual(["One", "Agent's"]);
  });

  it("is not added to a project that is not there", async () => {
    expect(await store.addFinding(newId(), newId(), { title: "Lost" })).toBeNull();
  });

  it("never gets the ID of a finding just deleted", async () => {
    const { project, findings } = await projectWith("One", "Two");
    await store.deleteFindings(project.id, [(findings[1] as Finding).id]);
    const added = await store.addFinding(project.id, newId(), { title: "Three" });
    expect(added?.finding.number).toBe(3);
  });

  it("never gets the ID of one that cannot be read for the moment", async () => {
    const { project } = await projectWith("One");
    const two = await store.addFinding(project.id, newId(), { title: "Two" });
    if (!two) throw new Error("not added");
    const file = await readFile(findingFile(two.finding), "utf8");
    await writeFile(findingFile(two.finding), "{ cut o");
    const three = await store.addFinding(project.id, newId(), { title: "Three" });
    await writeFile(findingFile(two.finding), file);
    expect(three?.finding.number).toBe(3);
    const { findings } = await store.listFindings(project.id);
    expect(findings.map((f) => [f.title, f.number])).toEqual([
      ["One", 1],
      ["Two", 2],
      ["Three", 3],
    ]);
  });

  it("has an ID of its own when many arrive at once, among edits from a tab", async () => {
    const { project, findings } = await projectWith("One");
    const tab = findings[0] as Finding;
    await Promise.all(
      Array.from({ length: 20 }, (_, i) => [
        store.addFinding(project.id, newId(), { title: `Agent ${i}` }),
        store.saveEdits({
          projectId: project.id,
          project,
          findings: [{ ...tab, title: `Typed ${i}` }],
        }),
      ]).flat(),
    );
    const { findings: all } = await store.listFindings(project.id);
    expect(all).toHaveLength(21);
    expect(new Set(all.map((f) => f.number)).size).toBe(21);
    expect(all[0]?.title).toBe("Typed 19");
  });

  it("keeps its ID when a tab adds one with the same number a moment later", async () => {
    const { project } = await projectWith("One");
    const agents = await store.addFinding(project.id, newId(), { title: "Agent's" });
    const tabs = { ...createFinding(project.id, { order: 1, number: 2 }), title: "Tab's" };
    const saved = await store.saveEdits({ projectId: project.id, project: null, findings: [tabs] });
    // The tab is told, since it is shown with another ID than it was given.
    expect(saved).toEqual({ kept: true, changed: true });
    const { findings: all } = await store.listFindings(project.id);
    expect(all.find((f) => f.id === agents?.finding.id)?.number).toBe(2);
    expect(all.find((f) => f.id === tabs.id)?.number).toBe(3);
  });

  it("has a revision that follows what an agent can change, not the tester's own notes", async () => {
    const { project } = await projectWith();
    const added = await store.addFinding(project.id, newId(), { title: "Agent's" });
    if (!added) throw new Error("not added");
    const { revisionOf } = await import("./revision");
    expect(revisionOf({ ...added.finding, notes: "Mine", order: 4 })).toBe(added.revision);
    expect(revisionOf({ ...added.finding, body: "Edited" })).not.toBe(added.revision);
  });
});

describe("a section from an agent", () => {
  async function added() {
    const { project } = await projectWith();
    const one = await store.addFinding(project.id, newId(), { title: "Agent's" });
    if (!one) throw new Error("not added");
    const write = (title: string, text: string, revision?: string) =>
      store.writeSection({
        projectId: project.id,
        ref: "f-001",
        findingId: one.finding.id,
        title,
        text,
        revision,
      });
    const body = async () => (await store.listFindings(project.id)).findings[0]?.body ?? "";
    return { project, one, write, body };
  }

  it("fills an empty one, and an untouched list, without a revision", async () => {
    const { one, write, body } = await added();
    const first = await write("Impact", "Bad.");
    expect(first).toMatchObject({ kind: "written", finding: { id: one.finding.id, number: 1 } });
    expect(first).not.toMatchObject({ revision: one.revision });
    expect((await write("Steps to reproduce", "1. Go.")).kind).toBe("written");
    expect(await body()).toContain("## Impact\n\nBad.\n");
    expect(await body()).toContain("## Steps to reproduce\n\n1. Go.\n");
  });

  it("replaces text only for one that knows the finding as it is now", async () => {
    const { project, one, write, body } = await added();
    await write("Impact", "Agent's.");
    const [finding] = (await store.listFindings(project.id)).findings as [Finding];
    const edited = { ...finding, body: finding.body.replace("Agent's.", "The tester's.") };
    await store.saveEdits({ projectId: project.id, project: null, findings: [edited] });

    for (const revision of [undefined, one.revision, "made up"]) {
      const answer = await write("Impact", "Again.", revision);
      expect(answer).toMatchObject({ kind: "taken", text: "The tester's." });
      expect(await body()).toBe(edited.body);
    }
    const refused = await write("Impact", "Again.");
    if (refused.kind !== "taken") throw new Error("written");
    expect((await write("Impact", "Again.", refused.revision)).kind).toBe("written");
    expect(await body()).toContain("Again.");
  });

  it("asked for twice is written once", async () => {
    const { write, body } = await added();
    const first = await write("Proof of concept", "It works.");
    const once = await body();
    expect(await write("Proof of concept", "It works.")).toEqual(first);
    expect(await body()).toBe(once);
  });

  it("replaces a note that is not printed only for one that has read it", async () => {
    const { project, one, write, body } = await added();
    const noted = withSection(one.finding.body, "Impact", "<!-- ask Dana -->");
    const edit = { ...one.finding, body: noted };
    await store.saveEdits({ projectId: project.id, project: null, findings: [edit] });
    expect(await write("Impact", "Again.")).toMatchObject({
      kind: "taken",
      text: "<!-- ask Dana -->",
    });
    expect(await body()).toBe(noted);
  });

  it("goes nowhere when its finding or its project is not there", async () => {
    const { project, one } = await added();
    const section = { findingId: one.finding.id, title: "Impact", text: "x" };
    expect(
      await store.writeSection({ projectId: project.id, ref: "F-009", ...section }),
    ).toMatchObject({ kind: "otherFinding" });
    expect(await store.writeSection({ projectId: newId(), ref: "F-001", ...section })).toEqual({
      kind: "noProject",
    });
  });

  it("goes nowhere when the ID is another finding's by now, and says which each is", async () => {
    const { project, findings } = await projectWith("Banner", "SQL injection");
    const [banner, sqli] = findings as [Finding, Finding];
    const renumbered = [
      { ...banner, number: 2 },
      { ...sqli, number: 1 },
    ];
    await store.saveEdits({ projectId: project.id, project: null, findings: renumbered });
    const section = { projectId: project.id, ref: "F-002", title: "Description", text: "Search." };
    for (const findingId of [sqli.id, undefined]) {
      expect(await store.writeSection({ ...section, findingId })).toEqual({
        kind: "otherFinding",
        findings: expect.arrayContaining([
          { id: banner.id, ref: "F-002", title: "Banner" },
          { id: sqli.id, ref: "F-001", title: "SQL injection" },
        ]),
      });
    }
    for (const f of (await store.listFindings(project.id)).findings) {
      expect(f.body).not.toContain("Search.");
    }
  });
});

describe("a folder that another server writes now", () => {
  it("is not written, and what is there can still be read", async () => {
    const { project, findings } = await projectWith("One");
    const replaced = await openStore(home, async () => {
      throw new Replaced();
    });
    const edit = { ...(findings[0] as Finding), title: "Typed" };
    await expect(
      replaced.saveEdits({ projectId: project.id, project: null, findings: [edit] }),
    ).rejects.toThrow(Replaced);
    await expect(replaced.putProject(createProject("New"))).rejects.toThrow(Replaced);
    expect(await titlesOf(project.id)).toEqual(["One"]);
    expect((await replaced.listProjects()).projects).toHaveLength(1);
  });
});

describe("a deleted project", () => {
  it("takes its findings and images with it, and stays deleted", async () => {
    const { project, findings } = await projectWith("One");
    const asset = {
      id: newId(),
      projectId: project.id,
      name: "shot",
      type: "image/png",
      width: 1,
      height: 1,
      createdAt: project.createdAt,
      data: "data:image/png;base64,AAAA",
    };
    expect(await store.putAsset(asset)).toBe(true);
    expect(await store.getAsset(asset.id)).toEqual(asset);
    await store.deleteProject(project.id);
    expect(await store.getAsset(asset.id)).toBeNull();
    expect(await store.putAsset(asset)).toBe(false);
    expect(await store.renameProject(project.id, "Back")).toBe(false);
    await store.saveEdits({ projectId: project.id, project, findings });
    expect(await readdir(join(home, "projects"))).toEqual([]);
  });
});
