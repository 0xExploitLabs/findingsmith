import { APP_NAME, REPO_URL } from "../brand";
import { LIBRARY } from "../data/library";
import { SITE_PAGES } from "./links";
import { Article, List, Section, Table, Text, TextLink } from "./parts";

/** The day every fact below was read on the tool's own site or repository. */
const CHECKED = "22 December 2026";

interface Tool {
  id: string;
  name: string;
  runs: string;
  output: string;
  together: string;
  licence: string;
  about: string;
  /** When it is the better choice. */
  better: string[];
  sources: [label: string, url: string][];
}

const TOOLS: Tool[] = [
  {
    id: "sysreptor",
    name: "SysReptor",
    runs: "Your own Ubuntu server with Docker, or their cloud",
    output: "PDF, from a design in HTML",
    together: "Yes, in the Professional edition",
    licence: "Community edition under the SysReptor Community License, and a Professional edition",
    about:
      "You design the report in HTML, write it in Markdown and render it to PDF. The writing is close to ours. The difference is that you control the whole design, and that a server holds the projects.",
    better: [
      "You want the report to follow your own design down to the page layout.",
      "Several people write in one finding at the same time (Professional).",
      "You want to drive reporting from scripts, through its REST API and command line tool.",
    ],
    sources: [
      ["Repository", "https://github.com/Syslifters/sysreptor"],
      ["Installation", "https://docs.sysreptor.com/setup/installation"],
      ["Collaborative editing", "https://docs.sysreptor.com/reporting/collaborative-editing"],
      ["API tokens", "https://docs.sysreptor.com/python-library/api-tokens"],
      ["Licence", "https://github.com/Syslifters/sysreptor/blob/main/LICENSE"],
    ],
  },
  {
    id: "ghostwriter",
    name: "Ghostwriter",
    runs: "Docker containers on your server or computer",
    output: "Word, Excel, PowerPoint and JSON, from your templates",
    together: "Yes",
    licence: "BSD 3-Clause",
    about:
      "Ghostwriter, by SpecterOps, manages the engagement as well as the report. It tracks clients, projects, servers and domain names, and logs activity from Mythic C2 and Cobalt Strike.",
    better: [
      "You run red team operations and want infrastructure, logs and reports in one place.",
      "Your client expects a Word document in your company's template.",
      "You need roles, single sign-on or a GraphQL API.",
    ],
    sources: [
      ["Repository", "https://github.com/GhostManager/Ghostwriter"],
      ["Quickstart", "https://www.ghostwriter.wiki/getting-started/quickstart"],
      ["Findings library", "https://www.ghostwriter.wiki/features/findings-library"],
    ],
  },
  {
    id: "pwndoc",
    name: "PwnDoc",
    runs: "Docker containers on your server or computer",
    output: "Word, from your template",
    together: "Yes",
    licence: "MIT",
    about:
      "PwnDoc is a shared database of vulnerabilities and audits that fills in a Word template. It scores with CVSS 3 and 4.",
    better: [
      "Your team delivers Word reports and wants to share its write-ups.",
      "Reports go through review, comments and approval before they leave.",
      "You write in several languages, or want its spelling and grammar check.",
    ],
    sources: [
      ["Repository", "https://github.com/pwndoc/pwndoc"],
      ["Installation", "https://pwndoc.github.io/pwndoc/#/installation"],
      ["Word templates", "https://pwndoc.github.io/pwndoc/#/docxtemplate"],
    ],
  },
  {
    id: "dradis",
    name: "Dradis Community Edition",
    runs: "Your laptop or server, from Git, Docker or Kali Linux",
    output: "HTML, CSV or PDF. Word and Excel are in Dradis Pro",
    together: "Yes, with shared tasks and comments",
    licence: "GPL 2.0, and a commercial licence for Dradis Pro",
    about:
      "Dradis collects the output of your scanners, your notes and your evidence in one project, then exports a report. The Community Edition handles one project at a time.",
    better: [
      "Much of your report starts as output from Burp Suite, Nessus, Nmap or another scanner. We import none.",
      "You work through a methodology checklist and want it beside the findings.",
      "You need a REST API, or a results portal for clients (Pro).",
    ],
    sources: [
      ["Repository", "https://github.com/dradis/dradis-ce"],
      ["Community Edition", "https://dradis.com/ce/"],
      ["Pricing", "https://dradis.com/pricing.html"],
    ],
  },
  {
    id: "word",
    name: "A Word template",
    runs: "Microsoft Word",
    output: "Word, and PDF from it",
    together: "Yes, for a file in OneDrive or SharePoint",
    licence: "Commercial",
    about:
      "A Word template needs no new tool, and the client can edit the file. Numbering, severity tables and pasted screenshots are your work.",
    better: [
      "The client asks for a file they can edit.",
      "Your company already has a template that everyone must use.",
      "You write a few reports a year and the template already works.",
    ],
    sources: [
      [
        "Working together on a document",
        "https://support.microsoft.com/en-us/office/document-collaboration-and-co-authoring-ee1509b4-1f6e-401e-b04a-782d26f564a4",
      ],
    ],
  },
];

export function Compare() {
  return (
    <Article
      label={SITE_PAGES.compare.label}
      title="Pentest report tools compared"
      lead={`${APP_NAME} is for one tester who wants to open a tab and write. SysReptor, Ghostwriter, PwnDoc and Dradis are for teams that run a shared tool. This page says where each one fits, and where it is the better choice.`}
    >
      <Section id="overview" title="At a glance">
        <Table
          label="Report tools side by side"
          width="wide"
          head={[
            "Tool",
            "Where it runs",
            "Report comes out as",
            "Several people at once",
            "Licence",
          ]}
          rows={[
            [
              APP_NAME,
              "Your browser, with no account. With an AI agent, your own computer",
              "PDF, in the app's layout with your logo and colour",
              "No. You hand over a project file",
              "MIT or Apache 2.0",
            ],
            ...TOOLS.map(({ name, runs, output, together, licence }): [string, ...string[]] => [
              name,
              runs,
              output,
              together,
              licence,
            ]),
          ]}
        />
        <Text className="text-[14.5px]">
          We make {APP_NAME}. Facts about the other tools were read on their own sites and
          repositories on {CHECKED}, and the links are under each one. If one is wrong or out of
          date, <TextLink href={`${REPO_URL}/issues`}>tell us</TextLink>.
        </Text>
      </Section>
      <Section id="findingsmith" title={`When ${APP_NAME} fits`}>
        <List
          items={[
            "You work alone, or one person writes each report.",
            "Client data must not leave your machine, and you do not want to run a server to keep it there.",
            "A typeset PDF is what you deliver.",
            <>
              You want to start from written findings. The{" "}
              <TextLink href={SITE_PAGES.library.path}>library has {LIBRARY.length}</TextLink>, and
              you can add your own.
            </>,
          ]}
        />
        <Text>
          It does not write Word files, import scanner output, offer a web API or let you design the
          page layout. An AI agent on your computer can create reports and write findings, through a
          Model Context Protocol (MCP) server. Projects live in one browser, or in files on your
          computer when an agent writes them, so backing them up is up to you.
        </Text>
      </Section>
      {TOOLS.map(({ id, name, about, better, sources }) => (
        <Section key={id} id={id} title={name}>
          <Text>{about}</Text>
          <h3 className="mt-6 text-[16px] font-medium">Choose it when</h3>
          <List items={better} />
          <p className="mt-5 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-ink-muted">
            <span>Checked {CHECKED}:</span>
            {sources.map(([label, url]) => (
              <TextLink key={url} href={url}>
                {label}
              </TextLink>
            ))}
          </p>
        </Section>
      ))}
    </Article>
  );
}
