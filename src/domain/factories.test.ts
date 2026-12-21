import { describe, expect, it } from "vitest";
import { createFinding, createProject, normalizeFinding, normalizeProject } from "./factories";

/** A finding as versions before affected assets stored it. */
function legacy(fields: Record<string, unknown>) {
  const { assets: _a, number: _n, ...current } = createFinding("p");
  return {
    ...current,
    methods: [],
    endpoint: "",
    parameter: "",
    host: "",
    port: "",
    affected: "",
    ...fields,
  };
}

describe("a new finding", () => {
  it("has the five usual sections, no assets and a CVSS row", () => {
    const finding = createFinding("p");
    expect(finding.body.match(/^## .+$/gm)).toEqual([
      "## Description",
      "## Impact",
      "## Steps to reproduce",
      "## Remediation",
      "## References",
    ]);
    expect(finding.assets).toEqual([]);
    expect(finding.properties).toEqual(["cvss"]);
  });
});

describe("an old finding's location", () => {
  it("becomes affected assets: the endpoint, then the host, then the other lines", () => {
    const finding = normalizeFinding(
      legacy({
        methods: ["POST", "GET"],
        endpoint: "https://app.example.com/login",
        parameter: "username",
        host: "app.example.com",
        port: "443",
        affected: "api.example.com\n\n  admin.example.com \napp.example.com:443",
        properties: ["cvss", "endpoint", "host", "parameter", "port", "affected", "cwe"],
      }),
    );
    expect(finding.assets).toEqual([
      "GET, POST https://app.example.com/login (username)",
      "app.example.com:443",
      "api.example.com",
      "admin.example.com",
    ]);
  });

  it("keeps a port without a host", () => {
    expect(normalizeFinding(legacy({ port: "23" })).assets).toEqual(["Port 23"]);
  });

  it("keeps a parameter without an endpoint", () => {
    expect(normalizeFinding(legacy({ parameter: "redirect_uri" })).assets).toEqual([
      "Parameter: redirect_uri",
    ]);
  });

  it("reads the single method the earliest findings stored", () => {
    const { methods: _, ...old } = legacy({ method: "PUT", endpoint: "/api/users/1" });
    expect(normalizeFinding(old).assets).toEqual(["PUT /api/users/1"]);
  });

  it("is not written back under the old names", () => {
    const finding = normalizeFinding(legacy({ method: "GET", host: "a.example" }));
    for (const key of ["method", "methods", "endpoint", "parameter", "host", "port", "affected"]) {
      expect(finding).not.toHaveProperty(key);
    }
  });
});

describe("the properties a finding shows", () => {
  it("keep only the ones that still exist", () => {
    const finding = normalizeFinding(legacy({ properties: ["cvss", "endpoint", "host", "cwe"] }));
    expect(finding.properties).toEqual(["cvss", "cwe"]);
  });

  it("are kept as saved, removed ones included", () => {
    expect(normalizeFinding({ ...createFinding("p"), properties: [] }).properties).toEqual([]);
  });

  it("for a finding saved before they could be removed, are CVSS and any with a value", () => {
    const { properties: _, ...old } = legacy({ cve: "CVE-2021-44228", port: "8443" });
    expect(normalizeFinding(old).properties).toEqual(["cvss", "cve"]);
  });
});

describe("a finding's number", () => {
  it("is kept when valid, and left for the project to give when not", () => {
    expect(normalizeFinding({ ...createFinding("p"), number: 7 }).number).toBe(7);
    expect(normalizeFinding(legacy({})).number).toBe(0);
    expect(normalizeFinding({ ...createFinding("p"), number: 2.5 }).number).toBe(0);
    expect(normalizeFinding({ ...createFinding("p"), number: -1 }).number).toBe(0);
  });
});

describe("an old project", () => {
  it("gets a version, an empty history, no approach and no reviewer", () => {
    const { version: _v, history: _h, approach: _a, reviewedBy: _r, ...old } = createProject("X");
    const project = normalizeProject(old);
    expect(project).toMatchObject({ version: "1.0", history: [], approach: "", reviewedBy: "" });
  });

  it("drops an approach it does not know", () => {
    const project = normalizeProject({ ...createProject("X"), approach: "Purple box" as never });
    expect(project.approach).toBe("");
  });
});
