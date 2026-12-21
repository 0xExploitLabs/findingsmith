import { describe, expect, it } from "vitest";
import { LIBRARY } from "./library";
import {
  copyBuiltIn,
  createCustomEntry,
  entriesToImport,
  entryFromFinding,
  libraryFile,
  libraryText,
  originOf,
  readLibraryFile,
} from "./myLibrary";

const IMAGE = "![login](asset:0b0c0d0e-1111-4222-8333-444455556666)";

describe("saving a finding to the library", () => {
  const body = `## Description

The search parameter is concatenated into a query.

${IMAGE}

## Steps to reproduce

1. Log in as alice@client.example.
2. Send \`' OR 1=1--\` to /search.

## Impact

Read every customer record.

## Proof of concept

\`\`\`http
GET /search?q=%27 HTTP/1.1
## not a heading, inside code
\`\`\`

## Remediation

- Use parameterised queries.
`;

  it("empties the sections that belong to the engagement and drops images", () => {
    expect(libraryText(body)).toBe(`## Description

The search parameter is concatenated into a query.

## Steps to reproduce

## Impact

Read every customer record.

## Proof of concept

## Remediation

- Use parameterised queries.
`);
  });

  it("takes kind, category and tags from the built-in entry it came from", () => {
    const finding = { title: "SQL injection", cvss: "CVSS:3.1/AV:N", cwe: "CWE-89", body };
    const origin = originOf(finding, LIBRARY);
    expect(origin?.id).toBe("sqli");
    const entry = entryFromFinding(finding, origin);
    expect(entry).toMatchObject({ title: "SQL injection", kind: "Web", category: "Injection" });
    expect(entry.tags).toContain("sql");
    expect(entry.body).not.toContain("alice@client.example");
  });

  it("falls back to the CWE, then to no category", () => {
    expect(originOf({ title: "Search is injectable", cwe: "cwe-89" }, LIBRARY)?.id).toBe("sqli");
    const entry = entryFromFinding({ title: "Odd one", cvss: "", cwe: "", body: "" });
    expect(entry).toMatchObject({ kind: "Web", category: "", tags: [] });
  });
});

describe("custom entries", () => {
  it("copy a built-in entry with its sections as one write-up", () => {
    const sqli = LIBRARY.find((e) => e.id === "sqli");
    if (!sqli) throw new Error("no sqli entry");
    const copy = copyBuiltIn(sqli);
    expect(copy.id).not.toBe("sqli");
    expect(copy.body).toContain("## Remediation");
    expect(copy.body).toContain(sqli.description);
  });

  it("round-trip through a library file", async () => {
    const entry = createCustomEntry({ title: "Mine", tags: ["x"] });
    const text = await libraryFile([entry]).text();
    expect(readLibraryFile(text)).toEqual([entry]);
  });

  it("refuse a file that is not a library", () => {
    expect(() => readLibraryFile("{")).toThrow("not valid JSON");
    expect(() => readLibraryFile('{"format":"debrief-project"}')).toThrow("library file");
  });

  it("import by id: new and newer entries are written, nothing else", () => {
    const kept = createCustomEntry({ title: "Edited here", updatedAt: "" });
    const here = { ...kept, updatedAt: "2026-12-02T00:00:00.000Z" };
    const older = { ...kept, title: "Older copy", updatedAt: "2026-12-01T00:00:00.000Z" };
    const other = { ...createCustomEntry({ title: "Other" }), updatedAt: "2026-12-03" };
    const newer = { ...other, title: "Newer copy", updatedAt: "2026-12-04" };
    const fresh = createCustomEntry({ title: "Fresh" });
    const result = entriesToImport([here, other], [older, newer, fresh]);
    expect(result.write.map((e) => e.title)).toEqual(["Newer copy", "Fresh"]);
    expect(result).toMatchObject({ added: 1, updated: 1 });
  });
});
