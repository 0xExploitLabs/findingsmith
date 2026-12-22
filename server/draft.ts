import type { Nodes } from "mdast";
import { toString as mdToString } from "mdast-util-to-string";
import { z } from "zod";
import type { FindingDraft } from "../src/data/localApi";
import { readCvss } from "../src/domain/cvss";
import { createFinding, createProject } from "../src/domain/factories";
import { type Project, SEVERITIES } from "../src/domain/types";
import { parseMarkdown } from "../src/markdown/parse";
import { fenceInCode, headingLines, headingText, withSection } from "../src/markdown/sections";

/*
 * What an agent gives a tool, and the record it becomes. The descriptions are
 * all a model is told of each field. An error is a sentence for the model: what
 * is wrong, and with which field.
 */

const markdown = (what: string) => z.string().optional().describe(`${what} Markdown.`);

/** Any day of the calendar. The pattern alone is what a model is shown. */
const day = (what: string) =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date as YYYY-MM-DD")
    .refine((d) => {
      const date = new Date(d);
      return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(d);
    }, "must be a real date")
    .optional()
    .describe(`${what}, YYYY-MM-DD.`);

export const projectInput = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .describe('The report\'s title, such as "External web application test".'),
  client: z.string().max(200).optional().describe("The company the report is for."),
  start_date: day("First day of testing"),
  end_date: day("Last day of testing"),
  scope: markdown("What was tested and what was out of scope, as a list or a table, without HTML."),
});

const project_id = z.string().describe("The ID that create_project returned.");

export const findingInput = z.object({
  project_id,
  title: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .describe('The flaw and where it is: "SQL injection in the product search".'),
  rating: z
    .string()
    .trim()
    .min(1)
    .describe(
      `How severe it is. A full CVSS 3.1 or 4.0 base vector, such as CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H, which also gives the score. Only when no vector fits the finding, one of: ${SEVERITIES.join(", ")}.`,
    ),
  affected_assets: z
    .array(z.string())
    .optional()
    .describe("Each URL, host:port or component that has the flaw, one per item."),
  cwe: z
    .string()
    .trim()
    .regex(/^(CWE-)?\d+$/i, "must be one CWE, such as CWE-89")
    .optional()
    .describe("The weakness, such as CWE-89."),
  cve: z
    .string()
    .trim()
    .regex(/^CVE-\d{4}-\d{4,}$/i, "must be one CVE, such as CVE-2021-44228")
    .optional()
    .describe("Only for a published vulnerability, such as CVE-2021-44228."),
});

export const sectionInput = z.object({
  project_id,
  finding_id: z.string().trim().describe("The finding's ID as add_finding returned it: F-001."),
  section: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .describe(
      "The section's heading. Every finding has Description (what is wrong and where), Impact (what an attacker gains, and what that costs the business), Steps to reproduce (numbered, with requests and responses in fenced code blocks), Remediation (the most effective measure first) and References (a list of links). Any other heading, such as Proof of concept, adds a section after them.",
    ),
  text: z
    .string()
    .trim()
    .min(1)
    .describe(
      "The section's whole text in Markdown, without its heading. Use ### for headings in it. Put every payload, tag and piece of code, such as <script> or <?php, in a fenced code block or between backticks: outside of code it is read as HTML and refused.",
    ),
  revision: z
    .string()
    .trim()
    .optional()
    .describe(
      "Only to replace text that the section has already: the finding's revision, as the last call for it returned it.",
    ),
});

export type ProjectInput = z.infer<typeof projectInput>;
export type FindingInput = Omit<z.infer<typeof findingInput>, "project_id">;
export type SectionInput = Pick<z.infer<typeof sectionInput>, "section" | "text">;

/** The sections every finding starts with. */
const SECTIONS = new Set(headingLines(createFinding("").body).map((h) => h.title.toLowerCase()));

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** The first HTML in a text that the report would not print as it is written. A line break is printed. */
function htmlIn(node: Nodes): string | undefined {
  if (node.type === "html") return /^<br\s*\/?>$/i.test(node.value) ? undefined : node.value;
  if (!("children" in node)) return undefined;
  for (const child of node.children) {
    const found = htmlIn(child);
    if (found) return found;
  }
  return undefined;
}

/**
 * The text of one section, once it is sure to stay one, and to be printed as
 * it is written: `field` is what the agent knows it by. It is read by the
 * parser that splits the report, with a heading after it, and by the quicker
 * scan of lines that finds a section to write in.
 */
function sectionText(field: string, given: string): string {
  const text = given.replace(/\r\n?/g, "\n").trim();
  const document = `${text}\n\n## End`;
  const last = document.split("\n").length - 1;
  const tree = parseMarkdown(document);
  const html = htmlIn(tree);
  if (html) {
    const [line = ""] = html.split("\n");
    throw new Error(
      `${field} has ${line.slice(0, 80)} outside of code. Markdown reads that as HTML, and the report would not print it. Put payloads and code in a fenced code block, or between backticks in a sentence, and use no HTML tags.`,
    );
  }
  const headings = [
    ...tree.children.flatMap((node) =>
      node.type === "heading" && node.depth === 2
        ? [{ title: mdToString(node), line: (node.position?.start.line ?? 0) - 1 }]
        : [],
    ),
    ...headingLines(document),
  ];
  const inside = headings.find((h) => h.line !== last);
  if (inside) {
    throw new Error(
      `${field} has the heading "${inside.title}", which would start another section. Use ### for a heading inside a section, leave an empty line above a line of dashes, or write that section with a call of its own.`,
    );
  }
  // Each of the two finds the heading after the text, unless a code block took it in.
  if (headings.length < 2) {
    throw new Error(
      `${field} has a code block that is not closed. Start and end it with lines of their own that have only the fence, and the language after the first.`,
    );
  }
  // It may be shown there, or the block before it was meant to end: whoever writes a section next cannot tell.
  const fence = fenceInCode(text);
  if (fence !== undefined) {
    throw new Error(
      `${field} has the line ${fence.trim().slice(0, 80)} inside a code block. End the block before that line, or, to show the line as part of the code, start and end the block with a longer fence, such as \`\`\`\`.`,
    );
  }
  return text;
}

export function draftProject(input: ProjectInput): Project {
  const { start_date = "", end_date = "" } = input;
  if (start_date && end_date && end_date < start_date) {
    throw new Error("end_date is before start_date.");
  }
  const project = createProject(oneLine(input.name));
  const scope = input.scope?.trim() && sectionText("scope", input.scope);
  return {
    ...project,
    client: oneLine(input.client ?? ""),
    startDate: start_date,
    endDate: end_date,
    body: scope ? withSection(project.body, "Scope", scope) : project.body,
  };
}

/** A severity by its name, whatever the case it is written in. */
const severityOf = (rating: string) =>
  SEVERITIES.find((s) => s.toLowerCase() === rating.trim().toLowerCase());

export function draftFinding({
  title,
  rating,
  affected_assets = [],
  cwe,
  cve,
}: FindingInput): FindingDraft {
  const severity = severityOf(rating);
  const cvss = severity ? "" : rating.trim();
  const read = severity ? null : readCvss(cvss);
  if (read?.ok === false) {
    throw new Error(
      `rating is neither a severity (${SEVERITIES.join(", ")}) nor a CVSS vector: ${read.error}`,
    );
  }
  return {
    title: oneLine(title),
    cvss,
    ...(severity && { manualSeverity: severity }),
    cwe: cwe ? `CWE-${cwe.replace(/\D/g, "")}` : "",
    cve: cve?.toUpperCase() ?? "",
    properties: [
      ...createFinding("").properties,
      ...(cwe ? ["cwe" as const] : []),
      ...(cve ? ["cve" as const] : []),
    ],
    assets: [...new Set(affected_assets.map(oneLine).filter(Boolean))],
  };
}

export function draftSection({ section, text }: SectionInput): { title: string; text: string } {
  const named = headingText(oneLine(section.replace(/^[#\s]+|[#\s]+$/g, "")));
  // The name of a section is often written like that of a field: steps_to_reproduce.
  const spelledOut = named.replace(/_/g, " ");
  const title = SECTIONS.has(spelledOut.toLowerCase()) ? spelledOut : named;
  if (!title) throw new Error("section needs the heading's text.");
  // The heading is often sent along with the text it stands over.
  const [first] = headingLines(text);
  const repeated = first?.line === 0 && first.title.toLowerCase() === title.toLowerCase();
  const own = sectionText(
    "text",
    repeated ? text.slice(text.indexOf("\n") + 1 || text.length) : text,
  );
  if (!own) throw new Error("text has only the section's heading. Send what goes under it.");
  return { title, text: own };
}
