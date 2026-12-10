import { describe, expect, it } from "vitest";
import { createFinding, normalizeFinding } from "./factories";

describe("the properties a finding shows", () => {
  it("start as CVSS, endpoint, host and CWE", () => {
    expect(createFinding("p", 0).properties).toEqual(["cvss", "endpoint", "host", "cwe"]);
  });

  it("are kept as saved, removed ones included", () => {
    const saved = { ...createFinding("p", 0), properties: ["host" as const] };
    expect(normalizeFinding(saved).properties).toEqual(["host"]);
  });

  it("for a finding saved before they could be removed, are the starting ones and any with a value", () => {
    const { properties: _, ...old } = {
      ...createFinding("p", 0),
      port: "8443",
      methods: ["GET" as const],
    };
    expect(normalizeFinding(old).properties).toEqual(["cvss", "endpoint", "host", "port", "cwe"]);
  });
});

describe("the HTTP methods of an endpoint", () => {
  const { methods: _, ...base } = createFinding("p", 0);

  it("come from the single method a finding was saved with", () => {
    expect(normalizeFinding({ ...base, method: "GET" }).methods).toEqual(["GET"]);
    expect(normalizeFinding({ ...base, method: "" }).methods).toEqual([]);
    expect(normalizeFinding(base).methods).toEqual([]);
  });

  it("keep a list in the usual order, without repeats or unknown methods", () => {
    const raw = { ...base, methods: ["DELETE", "GET", "TRACE", "GET"] } as never;
    expect(normalizeFinding(raw).methods).toEqual(["GET", "DELETE"]);
  });

  it("are not stored under the old name once read", () => {
    expect(normalizeFinding({ ...base, method: "PUT" })).not.toHaveProperty("method");
  });
});
