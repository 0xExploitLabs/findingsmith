import { type CallToolResult, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { LOCAL_COMMAND } from "../src/brand";
import type { Answer, Ask, LocalCall } from "../src/data/localApi";
import { newId } from "../src/domain/factories";
import { findingRef } from "../src/domain/numbering";
import { rate } from "../src/domain/severity";
import { SEVERITIES } from "../src/domain/types";
import { addressOf, addressWith, openBrowser } from "./browser";
import { draftFinding, draftProject, findingInput, projectInput } from "./draft";
import { isId } from "./records";
import { callServer, ensureServer, NotRunning, type ServerFile, stayPresent } from "./running";

export type LocalLink = ReturnType<typeof linkToServer>;

/**
 * An agent's link to the local server. It starts the server when none runs,
 * also in the middle of a session, and asks again what was not answered:
 * every call below names its records itself, so asking twice writes once.
 */
export function linkToServer(home: string, how: { version: string; program: string }) {
  let link: Promise<{ server: ServerFile; leave: () => void }> | undefined;
  let closed = false;

  async function start() {
    const server = await ensureServer(home, how);
    return { server, leave: await stayPresent(server) };
  }
  const current = () => {
    link ??= start().catch((error) => {
      link = undefined;
      throw error;
    });
    return link;
  };

  return {
    async server(): Promise<ServerFile> {
      return (await current()).server;
    },

    async call<K extends LocalCall>(name: K, ask: Ask<K>): Promise<Answer<K>> {
      const used = current();
      try {
        return await callServer((await used).server, name, ask);
      } catch (error) {
        if (!(error instanceof NotRunning) || closed) throw error;
        // Calls made at the same time find out together, and start it once.
        if (link === used) link = undefined;
        return callServer((await current()).server, name, ask);
      }
    },

    close(): void {
      closed = true;
      void link?.then(({ leave }) => leave()).catch(() => {});
    },
  };
}

const INSTRUCTIONS = `Findingsmith writes penetration test reports. The report is open in the user's browser, and what you write appears there at once. The user edits it and downloads the PDF from that tab.

Start with create_project, then call add_finding once for each finding. Write only what was verified, in full sentences for the client who will read the report. Leave a field out when you do not know it: never invent evidence, assets or references.`;

const text = (...lines: string[]) => [{ type: "text" as const, text: lines.join("\n") }];

/** The MCP server of `findingsmith mcp`: a thin layer over the local server, which does the writing. */
export function createMcpServer(link: LocalLink, version: string): McpServer {
  const mcp = new McpServer(
    { name: "findingsmith", title: "Findingsmith", version },
    {
      instructions: INSTRUCTIONS,
      logger: { warn: console.error },
    },
  );

  /** Makes sure that a tab is open, and says what became of it. */
  async function showProject(projectId: string): Promise<string> {
    const { code } = await link.call("newTab", { unlessOpen: true });
    if (!code) return "Findingsmith is already open in the user's browser.";
    const address = addressWith(code, await link.server(), `/p/${projectId}`);
    if (await openBrowser(address)) return "It was opened in the user's browser.";
    console.error(`Open the report within 60 seconds: ${address}`);
    return `No browser could be opened. Ask the user to run \`${LOCAL_COMMAND}\` in a terminal to see it.`;
  }

  const annotations = {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  };

  mcp.registerTool(
    "create_project",
    {
      title: "Create a report",
      description:
        "Creates a new, empty penetration test report and opens it in the user's browser. Use it once per engagement, before add_finding. Returns the project_id that add_finding needs.",
      inputSchema: projectInput,
      outputSchema: z.object({ project_id: z.string(), address: z.string() }),
      annotations,
    },
    async (input): Promise<CallToolResult> => {
      const project = draftProject(input);
      await link.call("putProject", { project });
      const address = addressOf(await link.server(), `/p/${project.id}`);
      return {
        content: text(
          `Created the report "${project.name}".`,
          `project_id: ${project.id}`,
          `Address: ${address}`,
          await showProject(project.id),
        ),
        structuredContent: { project_id: project.id, address },
      };
    },
  );

  mcp.registerTool(
    "add_finding",
    {
      title: "Add a finding",
      description:
        "Adds one finding to a report. It appears at once in the user's open tab. Use it once for each separate flaw, with every affected asset in one finding. Returns the finding's ID as the report prints it, its severity and its revision.",
      inputSchema: findingInput,
      outputSchema: z.object({
        id: z.string(),
        severity: z.enum(SEVERITIES),
        score: z.number().nullable(),
        revision: z.string(),
      }),
      annotations,
    },
    async ({ project_id, ...input }): Promise<CallToolResult> => {
      const draft = draftFinding(input);
      const projectId = project_id.trim().toLowerCase();
      const { added } = isId(projectId)
        ? await link.call("addFinding", { projectId, id: newId(), draft })
        : { added: null };
      if (!added) {
        throw new Error(
          `There is no report with the project_id ${project_id}. Use the one that create_project returned, or call create_project first.`,
        );
      }
      const { finding, revision, project } = added;
      const { severity, cvss } = rate(finding);
      const id = findingRef(project.idPrefix, finding.number);
      return {
        content: text(
          `Added ${id} "${finding.title}" to "${project.name}".`,
          `Severity: ${severity}${cvss ? ` (${cvss.nomenclature} ${cvss.score.toFixed(1)})` : ""}`,
          `Revision: ${revision}`,
        ),
        structuredContent: { id, severity, score: cvss?.score ?? null, revision },
      };
    },
  );

  return mcp;
}
