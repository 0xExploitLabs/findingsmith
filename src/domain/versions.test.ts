import { describe, expect, it } from "vitest";
import { createProject, today } from "./factories";
import { addVersion } from "./versions";

describe("adding a version", () => {
  it("records the document's version first, dated today, by the report's author", () => {
    const project = { ...createProject("p"), version: "1.1", preparedBy: "Kestrel Security" };
    expect(addVersion(project)).toEqual({
      version: "1.1",
      history: [{ version: "1.1", date: today(), author: "Kestrel Security", description: "" }],
    });
  });

  it("takes the next version after the last row, and the document follows", () => {
    const project = createProject("p");
    const first = addVersion(project);
    const second = addVersion({ ...project, ...first });
    expect(second.version).toBe("1.1");
    expect(second.history.map((h) => h.version)).toEqual(["1.0", "1.1"]);
    const whole = { version: "2", date: "", author: "", description: "" };
    expect(addVersion({ ...project, history: [whole] }).version).toBe("3");
  });

  it("keeps a version it cannot count on from", () => {
    const project = {
      ...createProject("p"),
      version: "Draft",
      history: [{ version: "Draft", date: "", author: "", description: "" }],
    };
    expect(addVersion(project).version).toBe("Draft");
  });
});
