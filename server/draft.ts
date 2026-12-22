import { z } from "zod";
import type { FindingDraft } from "../src/data/localApi";
import { readCvss } from "../src/domain/cvss";
import { createFinding, createProject } from "../src/domain/factories";
import { type Project, SEVERITIES } from "../src/domain/types";
import { headingLines, withSection } from "../src/markdown/sections";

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
  scope: markdown("What was tested and what was out of scope, as a list or a table."),
});

export const findingInput = z.object({
  project_id: z.string().describe("The ID that create_project returned."),
  title: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .describe('The flaw and where it is: "SQL injection in the product search".'),
  description: markdown("What is wrong and where, in a paragraph or two."),
  impact: markdown("What an attacker gains, and what that costs the business."),
  steps_to_reproduce: markdown(
    "Numbered steps anyone can follow, with requests and responses in fenced code blocks.",
  ),
  remediation: markdown("How to fix it, the most effective measure first."),
  references: markdown("A list of links to the weakness, the standard or the advisory."),
  other_sections: z
    .array(
      z.object({
        heading: z.string().trim().min(1).max(200).describe('Such as "Proof of concept".'),
        text: z.string().describe("Markdown."),
      }),
    )
    .optional()
    .describe("More sections, placed after the ones above."),
  cvss: z
    .string()
    .optional()
    .describe(
      "A full CVSS 3.1 or 4.0 base vector, such as CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H. It decides the severity.",
    ),
  severity: z
    .enum(SEVERITIES)
    .optional()
    .describe("Only for a finding that has no CVSS vector; not used when cvss is given."),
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

export type ProjectInput = z.infer<typeof projectInput>;
export type FindingInput = Omit<z.infer<typeof findingInput>, "project_id">;

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** Writes sections into a document, each under its heading, and makes sure that each is still one. */
function withSections(
  body: string,
  sections: { field: string; heading: string; text: string | undefined }[],
): string {
  let next = body;
  for (const { field, heading, text } of sections) {
    if (!text?.trim()) continue;
    // A heading after the text that is not found again is inside a code block the text left open.
    const probe = headingLines(`${text}\n\n## End`);
    if (probe.at(-1)?.title !== "End") {
      throw new Error(
        `${field} has a code block that is not closed. End it with a line of its own that has only the fence.`,
      );
    }
    next = withSection(next, heading, text);
  }
  return next;
}

export function draftProject(input: ProjectInput): Project {
  const { start_date = "", end_date = "" } = input;
  if (start_date && end_date && end_date < start_date) {
    throw new Error("end_date is before start_date.");
  }
  const project = createProject(oneLine(input.name));
  return {
    ...project,
    client: oneLine(input.client ?? ""),
    startDate: start_date,
    endDate: end_date,
    body: withSections(project.body, [{ field: "scope", heading: "Scope", text: input.scope }]),
  };
}

export function draftFinding(input: FindingInput): FindingDraft {
  const { cvss = "", severity, cwe, cve } = input;
  const vector = cvss.trim();
  if (vector) {
    const read = readCvss(vector);
    if (!read.ok) throw new Error(`cvss: ${read.error}`);
  } else if (!severity) {
    throw new Error("Give cvss, or severity when the finding has no CVSS vector.");
  }
  const blank = createFinding("");
  return {
    title: oneLine(input.title),
    cvss: vector,
    ...(severity && { manualSeverity: severity }),
    cwe: cwe ? `CWE-${cwe.replace(/\D/g, "")}` : "",
    cve: cve?.toUpperCase() ?? "",
    properties: [
      ...blank.properties,
      ...(cwe ? ["cwe" as const] : []),
      ...(cve ? ["cve" as const] : []),
    ],
    assets: [...new Set((input.affected_assets ?? []).map(oneLine).filter(Boolean))],
    body: withSections(blank.body, [
      { field: "description", heading: "Description", text: input.description },
      { field: "impact", heading: "Impact", text: input.impact },
      {
        field: "steps_to_reproduce",
        heading: "Steps to reproduce",
        text: input.steps_to_reproduce,
      },
      { field: "remediation", heading: "Remediation", text: input.remediation },
      { field: "references", heading: "References", text: input.references },
      ...(input.other_sections ?? []).map(({ heading, text }) => {
        const title = oneLine(heading.replace(/^#+\s*/, ""));
        return { field: title, heading: title, text };
      }),
    ]),
  };
}
