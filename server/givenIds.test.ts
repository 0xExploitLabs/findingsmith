import { describe, expect, it } from "vitest";
import { givenIds } from "./givenIds";

const A = { id: "a", ref: "F-001", title: "Banner" };
const B = { id: "b", ref: "F-002", title: "SQL injection" };

function agentWith(...findings: (typeof A)[]) {
  const ids = givenIds();
  for (const f of findings) ids.give("p", f);
  return ids;
}

describe("the IDs an agent was given", () => {
  it("are all learned anew after the tester renumbered", () => {
    const ids = agentWith(A, B);
    const now = [
      { ...A, ref: "F-002" },
      { ...B, ref: "F-001" },
    ];
    expect(ids.learn("p", "f-002", "b", now)).toContain('is F-001 "SQL injection" now');
    expect([ids.meantBy("p", "F-001"), ids.meantBy("p", "F-002")]).toEqual(["b", "a"]);
  });

  it("are told rightly for a call that was sent before they were learned", () => {
    const ids = agentWith(A, B);
    const now = [
      { ...A, ref: "F-002" },
      { ...B, ref: "F-001" },
    ];
    const meant = ids.meantBy("p", "F-001");
    ids.learn("p", "F-002", "b", now);
    expect(ids.learn("p", "F-001", meant, now)).toContain('is F-002 "Banner" now');
  });

  it("stand for nothing once their finding is deleted, whoever has the number", () => {
    const ids = agentWith(A, B);
    const said = ids.learn("p", "F-002", "b", [A, { id: "c", ref: "F-002", title: "Other" }]);
    expect(said).toContain("has been deleted");
    expect(said).not.toContain("Other");
    expect(ids.meantBy("p", "F-002")).toBeUndefined();
  });

  it("follow a new prefix", () => {
    const ids = agentWith(A);
    expect(ids.learn("p", "F-001", "a", [{ ...A, ref: "ACME-001" }])).toContain("with ACME-001");
    expect(ids.meantBy("p", "acme-001")).toBe("a");
  });

  it("are told with the title for one it was never given, and belong to one report", () => {
    const ids = agentWith(A);
    expect(ids.meantBy("q", "F-001")).toBeUndefined();
    expect(ids.learn("q", "F-001", undefined, [{ ...B, ref: "F-001" }])).toContain(
      'It is F-001 "SQL injection"',
    );
    expect(ids.meantBy("q", "F-001")).toBe("b");
    expect(ids.learn("q", "F-009", undefined, [])).toContain("There is no finding F-009");
  });
});
