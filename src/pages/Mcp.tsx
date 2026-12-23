import { APP_NAME, LOCAL_COMMAND, MCP_COMMAND, NPM_URL, REPO_URL, SITE_URL } from "../brand";
import { setupPrompt } from "../features/agent-setup/prompt";
import { SITE_PAGES } from "./links";
import { Article, CodeBlock, List, Marked, Section, Table, Text, TextLink } from "./parts";

/** The tools of the MCP server (server/mcp.ts), as a tester would describe them. */
const TOOLS: [string, string][] = [
  [
    "create_project",
    "Creates an empty report with its name, client, test dates and scope, and opens it in your browser.",
  ],
  [
    "add_finding",
    "Adds one finding: its title, its CVSS 3.1 or 4.0 vector or a severity, the affected assets, and its CWE and CVE.",
  ],
  [
    "write_section",
    "Writes one section of a finding in Markdown: Description, Impact, Steps to reproduce, Remediation or References.",
  ],
];

/** The server as many agents' settings files take it. */
const [command, ...args] = MCP_COMMAND.split(" ");
const SETTINGS = JSON.stringify({ mcpServers: { findingsmith: { command, args } } }, null, 2);

const FIRST_REQUEST =
  "Create a Findingsmith report called Demo web test and add a finding for reflected XSS in the search field of https://app.example.com.";

export function Mcp() {
  return (
    <Article
      label={SITE_PAGES.mcp.label}
      title="An MCP server for pentest reports"
      lead={`${APP_NAME} has a Model Context Protocol (MCP) server that runs on your computer. Your AI agent writes the findings into a report. You watch each section arrive in your browser, edit it and download the PDF.`}
    >
      <Section id="tools" title="What the agent can do">
        <Text>
          The server gives the agent three tools. No tool deletes anything, and no tool makes the
          PDF. You download the PDF yourself.
        </Text>
        <Table
          label="The tools of the MCP server"
          width="narrow"
          head={["Tool", "What it does"]}
          rows={TOOLS}
        />
      </Section>
      <Section id="setup" title="Set it up">
        <Text>
          You need <TextLink href="https://nodejs.org">Node.js</TextLink> 22 or later and an agent
          that can start local MCP servers over stdio, such as Claude Code. Paste this into your
          agent, and it adds the server to its own settings.
        </Text>
        <CodeBlock>{setupPrompt(SITE_URL)}</CodeBlock>
        <Text>
          <Marked>
            To set it up by hand, add a local MCP server named `findingsmith` that starts with this
            command.
          </Marked>
        </Text>
        <CodeBlock>{MCP_COMMAND}</CodeBlock>
        <Text>Many agents take it in this form in their settings file.</Text>
        <CodeBlock>{SETTINGS}</CodeBlock>
        <Text>Then ask for a report, for example with this request.</Text>
        <CodeBlock>{FIRST_REQUEST}</CodeBlock>
      </Section>
      <Section id="watch" title="What you see while it writes">
        <List
          items={[
            "The report opens in a browser tab, and you see each section being typed.",
            "You can edit the report while the agent writes.",
            <Marked key="taken">
              The agent does not replace your text by surprise. When a section already has text,
              `write_section` changes nothing and gives the agent that text.
            </Marked>,
            "The agent is told which parts of a finding you changed, and that what you wrote stands.",
            "The severity follows the CVSS vector the agent gives, scored by the app.",
            <Marked key="later">
              {`To open your reports later without the agent, run \`${LOCAL_COMMAND}\`.`}
            </Marked>,
          ]}
        />
      </Section>
      <Section id="data" title="Where the report goes">
        <Text>
          <Marked>
            {`The reports an agent writes are files in \`~/.findingsmith\` on your computer. ${APP_NAME} does not upload them.`}
          </Marked>
        </Text>
        <Text>
          The agent's model receives everything the agent reads and writes, so with a model in the
          cloud that text leaves your computer. Check that your client allows it. From the report,{" "}
          {APP_NAME} gives the agent what it wrote, the report's name, the titles of the findings it
          works on and which parts of them you changed. It never gives it your private notes.
        </Text>
        <Text>
          <Marked>
            {`Projects on this website are kept apart, in your browser. To have an agent work on one, export its project file, run \`${LOCAL_COMMAND}\` and import the file there.`}
          </Marked>
        </Text>
      </Section>
      <Section id="notes" title="Is it a note-taking app?">
        <Text>
          No. {APP_NAME} writes the report. Keep your working notes where you keep them now, and
          have your agent write a finding into the report when the flaw is confirmed. Each finding
          has a field for private notes, which the PDF never prints.
        </Text>
      </Section>
      <Section id="more" title="More">
        <List
          items={[
            <TextLink key="faq" href={`${SITE_PAGES.faq.path}#ai-agents`}>
              Questions about AI agents
            </TextLink>,
            <TextLink key="compare" href={SITE_PAGES.compare.path}>
              {APP_NAME} beside SysReptor, Ghostwriter, PwnDoc and Dradis
            </TextLink>,
            <TextLink key="npm" href={NPM_URL}>
              The package on npm
            </TextLink>,
            <TextLink key="source" href={REPO_URL}>
              The source on GitHub
            </TextLink>,
          ]}
        />
      </Section>
    </Article>
  );
}
