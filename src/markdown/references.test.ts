import { describe, expect, it } from "vitest";
import { withReferences } from "./references";
import { splitSections } from "./sections";

describe("references", () => {
  it("are written out where they are used, also in another section than the one that defines them", () => {
    const document = [
      "## Description",
      "",
      "The host runs [OpenSSL **1.0.1**][ssl], see [advisory] and [this one][].",
      "",
      "## References",
      "",
      "[ssl]: https://example.com/ssl",
      '[Advisory]: <https://example.com/a b> "The advisory"',
      "[this one]: https://example.com/this",
    ].join("\n");
    const [description, references] = splitSections(withReferences(document));
    expect(description?.markdown).toBe(
      'The host runs [OpenSSL **1.0.1**](https://example.com/ssl), see [advisory](<https://example.com/a b> "The advisory") and [this one](https://example.com/this).',
    );
    expect(references?.markdown).toContain("[ssl]: https://example.com/ssl");
  });

  it("to an image, and one inside a link, are written out too", () => {
    const text = "[![shot][s] here][l]\n\n[s]: asset:1\n[l]: https://example.com\n";
    expect(withReferences(text)).toContain("[![shot](asset:1) here](https://example.com)");
  });

  it("in a table do not end the cell they are in", () => {
    const text = '| a |\n| - |\n| [x][1] |\n\n[1]: https://example.com/?a|b "one | two"\n';
    expect(withReferences(text)).toContain('| [x](https://example.com/?a%7Cb "one \\| two") |');
  });

  it("leaves everything else as it was written", () => {
    for (const text of [
      "An array[0] and [brackets] and a [link](https://example.com).",
      "`[a][b]`\n\n[b]: https://example.com",
      "```\n[a][b]\n```\n\n[b]: https://example.com",
      "[a][missing]\n\n[b]: https://example.com",
    ]) {
      expect(withReferences(text)).toBe(text);
    }
  });
});
