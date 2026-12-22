import {
  type CallToolResult,
  CLIENT_INFO_META_KEY,
  McpServer,
  type ServerContext,
} from "@modelcontextprotocol/server";
import { z } from "zod";
import { LOCAL_COMMAND } from "../src/brand";
import type { AddedFinding, Answer, Ask, LocalCall } from "../src/data/localApi";
import { newId } from "../src/domain/factories";
import { findingRef } from "../src/domain/numbering";
import { rate } from "../src/domain/severity";
import { type Finding, SEVERITIES } from "../src/domain/types";
import { headingLines, sectionSpan } from "../src/markdown/sections";
import { isWritten } from "../src/markdown/text";
import { agentName } from "./agents";
import { addressOf, addressWith, openBrowser } from "./browser";
import {
  draftFinding,
  draftProject,
  draftSection,
  findingInput,
  projectInput,
  sectionInput,
} from "./draft";
import { givenIds } from "./givenIds";
import { isId } from "./records";
import { changesBetween } from "./revision";
import { callServer, ensureServer, NotRunning, type ServerFile, stayPresent } from "./running";

export type LocalLink = ReturnType<typeof linkToServer>;

/**
 * An agent's link to the local server. It starts the server when none runs,
 * also in the middle of a session, and asks again what was not answered:
 * every call below names its records itself, so asking twice writes once.
 */
export function linkToServer(home: string, how: { version: string; program: string }) {
  let link: Promise<{ server: ServerFile; leave: () => void; gone: Promise<void> }> | undefined;
  let closed = false;
  /** One agent for as long as this process runs. */
  const id = newId();

  async function start() {
    const server = await ensureServer(home, how);
    let ended = () => {};
    const gone = new Promise<void>((resolve) => {
      ended = resolve;
    });
    return { server, leave: await stayPresent(server, id, ended), gone };
  }
  const current = () => {
    if (link) return link;
    const mine = start();
    link = mine;
    // The next call finds the server again, and tells it once more that the agent is there.
    const forget = () => {
      if (link === mine) link = undefined;
    };
    mine.then(({ gone }) => gone).then(forget, forget);
    return mine;
  };

  return {
    async server(): Promise<ServerFile> {
      return (await current()).server;
    },

    /** `agent` is the name the tester is shown for whoever makes the call. */
    async call<K extends LocalCall>(name: K, ask: Ask<K>, agent: string): Promise<Answer<K>> {
      const by = { id, name: agent };
      const used = current();
      try {
        return await callServer((await used).server, name, ask, by);
      } catch (error) {
        if (!(error instanceof NotRunning) || closed) throw error;
        // Calls made at the same time find out together, and start it once.
        if (link === used) link = undefined;
        return callServer((await current()).server, name, ask, by);
      }
    },

    close(): void {
      closed = true;
      void link?.then(({ leave }) => leave()).catch(() => {});
    },
  };
}

const INSTRUCTIONS = `Findingsmith writes penetration test reports. The report is open in the user's browser, and the user watches you write it there. They edit it and download the PDF from that tab.

Start with create_project. Then take one finding at a time: call add_finding as soon as you know the flaw, and write its sections with write_section in this order: Description, Impact, Steps to reproduce, Remediation, References. Make one call at a time and wait for its result before you write the next section, so that the user sees each one as you finish it. Do not prepare several calls and send them together.

Write only what was verified, in full sentences for the client who will read the report. Leave a field out when you do not know it: never invent evidence, assets or references.`;

/** What a request says of the client that sends it, among what else it carries. */
const envelope = z.object({
  [CLIENT_INFO_META_KEY]: z.object({ name: z.string(), title: z.string().optional() }),
});

/** A finding as the results name it, and the revision a later call may need. */
const nameOf = ({ finding, project }: AddedFinding) => findingRef(project.idPrefix, finding.number);

/** The headings of a finding that have nothing under them yet. */
function emptySections(body: string): string[] {
  return headingLines(body)
    .map((h) => h.title)
    .filter((title) => {
      const span = sectionSpan(body, title);
      return !span || !isWritten(body.slice(span.from, span.to));
    });
}

const noProject = (id: string) =>
  new Error(
    `There is no report with the project_id ${id}. Use the one that create_project returned, or call create_project first.`,
  );

/** A report's ID as an agent gives it, once it is sure to be one. */
function reportId(given: string): string {
  const id = given.trim().toLowerCase();
  if (!isId(id)) throw noProject(given);
  return id;
}

const text = (...lines: string[]) => [{ type: "text" as const, text: lines.join("\n") }];

/** The MCP server of `findingsmith mcp`: a thin layer over the local server, which does the writing. */
export function createMcpServer(link: LocalLink, home: string, version: string): McpServer {
  const mcp = new McpServer(
    { name: "findingsmith", title: "Findingsmith", version },
    {
      instructions: INSTRUCTIONS,
      logger: { warn: console.error },
    },
  );

  /**
   * Who is calling. A client of the 2026 protocol says so in each request,
   * one of the 2025 protocol only when it connects.
   */
  const callerOf = (ctx: ServerContext): string => {
    const said = envelope.safeParse(ctx.mcpReq.envelope);
    return agentName(
      said.success ? said.data[CLIENT_INFO_META_KEY] : mcp.server.getClientVersion(),
    );
  };

  const given = givenIds();
  /** Each finding as this agent was last told of it, by its ID. */
  const known = new Map<string, Finding>();
  /**
   * What others have changed of a finding since this agent was last told of it,
   * the section it has just written left out. To ask once for each answer: from
   * then on the agent knows.
   */
  function changedByOthers({ finding }: AddedFinding, own?: string): string[] {
    const before = known.get(finding.id);
    known.set(finding.id, finding);
    if (!before) return [];
    return changesBetween(before, finding).filter((c) => c.toLowerCase() !== own?.toLowerCase());
  }
  const sayChanged = (changed: string[]) =>
    changed.length
      ? [
          `The user, or another agent, has changed since your last call: ${changed.join(", ")}. What they wrote stands: do not write it again unless the user asks.`,
        ]
      : [];

  /** Calls sent together are made one after another, in the order they were sent. */
  let last: Promise<unknown> = Promise.resolve();
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const run = last.then(work);
    last = run.catch(() => {});
    return run;
  }

  /** Makes sure that a tab is open, and says what became of it. */
  async function showProject(projectId: string, agent: string): Promise<string> {
    const { code } = await link.call("newTab", { unlessOpen: true }, agent);
    if (!code) return "Findingsmith is already open in the user's browser.";
    const address = addressWith(code, await link.server(), `/p/${projectId}`);
    if (await openBrowser(address, home)) {
      return `It was opened in the user's browser. If they do not see it, they can run \`${LOCAL_COMMAND}\` in a terminal.`;
    }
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
    async (input, ctx): Promise<CallToolResult> => {
      const agent = callerOf(ctx);
      const project = draftProject(input);
      await link.call("putProject", { project }, agent);
      const address = addressOf(await link.server(), `/p/${project.id}`);
      return {
        content: text(
          `Created the report "${project.name}".`,
          `project_id: ${project.id}`,
          `Address: ${address}`,
          await showProject(project.id, agent),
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
        "Adds one finding to a report: its title, rating and facts. It opens at once in the user's tab. Use it once for each separate flaw, with every affected asset in one finding, and then write its text with write_section. Returns the finding's ID as the report prints it, its severity and its revision.",
      inputSchema: findingInput,
      outputSchema: z.object({
        id: z.string(),
        severity: z.enum(SEVERITIES),
        score: z.number().nullable(),
        revision: z.string(),
      }),
      annotations,
    },
    async ({ project_id, ...input }, ctx): Promise<CallToolResult> => {
      const draft = draftFinding(input);
      const ask = { projectId: reportId(project_id), id: newId(), draft };
      const { added } = await inTurn(() => link.call("addFinding", ask, callerOf(ctx)));
      if (!added) throw noProject(project_id);
      const { finding, revision, project } = added;
      known.set(finding.id, finding);
      const { severity, cvss } = rate(finding);
      const id = nameOf(added);
      given.give(ask.projectId, { ref: id, id: finding.id });
      return {
        content: text(
          `Added ${id} "${finding.title}" to "${project.name}".`,
          `Severity: ${severity}${cvss ? ` (${cvss.nomenclature} ${cvss.score.toFixed(1)})` : ""}`,
          `Revision: ${revision}`,
          "Now write its Description with write_section.",
        ),
        structuredContent: { id, severity, score: cvss?.score ?? null, revision },
      };
    },
  );

  mcp.registerTool(
    "write_section",
    {
      title: "Write a section of a finding",
      description:
        "Writes one section of a finding, which the user sees being typed in their tab. Call it once for each section, as soon as you have written that section. Payloads and code go in fenced code blocks or between backticks, never bare in the text. It never replaces text by surprise: when the section has text already, it changes nothing and returns that text, unless you send the finding's current revision. Returns the finding's new revision, the sections that are still empty, and what the user or another agent has changed in the finding since your last call.",
      inputSchema: sectionInput,
      outputSchema: z.object({
        id: z.string(),
        section: z.string(),
        revision: z.string(),
        empty_sections: z.array(z.string()),
        changed_by_others: z.array(z.string()),
      }),
      annotations,
    },
    async ({ project_id, finding_id, revision, ...input }, ctx): Promise<CallToolResult> => {
      const { title, text: written } = draftSection(input);
      const projectId = reportId(project_id);
      const ask = { projectId, ref: finding_id, title, text: written, revision };
      // Now, since a call before this one may learn new IDs, which this one was not sent with.
      let findingId = given.meantBy(projectId, finding_id);
      const answer = await inTurn(() => {
        // Sent together with the add_finding that gives the ID.
        findingId ??= given.meantBy(projectId, finding_id);
        return link.call("writeSection", { ...ask, findingId }, callerOf(ctx));
      });
      switch (answer.kind) {
        case "noProject":
          throw noProject(project_id);
        case "otherFinding":
          throw new Error(given.learn(projectId, finding_id, findingId, answer.findings));
        case "taken":
          throw new Error(
            [
              `Nothing was changed: ${title} in ${finding_id} already has text, by you, the user or another agent.`,
              ...sayChanged(changedByOthers(answer)),
              `To replace it, take over what is worth keeping and call write_section again with revision ${answer.revision}. It says now:`,
              answer.text,
            ].join("\n\n"),
          );
        case "written": {
          const id = nameOf(answer);
          const empty = emptySections(answer.finding.body);
          const changed = changedByOthers(answer, title);
          return {
            content: text(
              `Wrote ${title} in ${id} "${answer.finding.title}".`,
              `Revision: ${answer.revision}`,
              empty.length ? `Still empty: ${empty.join(", ")}.` : "Every section has text.",
              ...sayChanged(changed),
            ),
            structuredContent: {
              id,
              section: title,
              revision: answer.revision,
              empty_sections: empty,
              changed_by_others: changed,
            },
          };
        }
      }
    },
  );

  return mcp;
}
