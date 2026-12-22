import { LOCAL_COMMAND } from "../brand";
import { SITE_PAGES } from "../pages/links";

/**
 * The questions people ask about the tool, in one place: the landing page
 * shows the ones marked for it, and the questions page all of them.
 */
export interface Question {
  question: string;
  /** Plain text, and complete by itself: search engines are given it as it is. */
  answer: string;
  landing?: true;
  /** The page that says more. */
  more?: (typeof SITE_PAGES)[keyof typeof SITE_PAGES];
}

export const FAQ: { topic: string; questions: Question[] }[] = [
  {
    topic: "Cost and licence",
    questions: [
      {
        question: "Is it free?",
        answer: "Yes, and open source under the MIT or Apache-2.0 licence.",
        landing: true,
      },
      {
        question: "Do I need an account?",
        answer: "No. There is nothing to sign up for. Open the site and start a project.",
      },
      {
        question: "Can I host it myself?",
        answer:
          "Yes. Build it with pnpm and serve the dist folder from any static host. There is no backend or database to run.",
      },
    ],
  },
  {
    topic: "Your data",
    questions: [
      {
        question: "Where is my data?",
        answer:
          "In this browser, on this device. Reports that an AI agent writes are files on your computer instead. Export a project file to back a report up or to move it.",
        landing: true,
      },
      {
        question: "Is any of my report uploaded?",
        answer:
          "No. The app makes no network request with report content, and the PDF is made in the browser. The source is public, so you can check. If you use an AI agent, its model receives what the agent reads and writes.",
      },
      {
        question: "What happens if I clear my browser's data?",
        answer:
          "The projects in this browser are deleted with it, and nobody else has a copy. Export a project file before you clear site data or change browser.",
      },
      {
        question: "Does it work offline?",
        answer:
          "In part. You can keep writing in an open project without a connection. Making or refreshing the PDF, opening a part of the app for the first time and reloading the page need one, because the browser then loads files from the site. Your report is not sent anywhere.",
        landing: true,
      },
    ],
  },
  {
    topic: "AI agents",
    questions: [
      {
        question: "Can an AI agent write the report?",
        answer:
          "Yes, on your own computer. An agent such as Claude Code creates the report, adds findings and writes their sections, while you watch and edit in your browser. Its model receives everything the agent reads and writes, so check that your client allows that.",
        landing: true,
      },
      {
        question: "How do I set up my AI agent?",
        answer:
          "Copy the setup prompt on the front page and paste it into your agent, which then adds Findingsmith to its own settings. You need Node.js 22 or later and an agent that can start local MCP servers. To do it by hand, add a local server named findingsmith with this command: npx --fetch-retries=0 -y @0xexploitlabs/findingsmith@latest mcp",
      },
      {
        question: "What does the agent's model see of my report?",
        answer:
          "What the agent writes, the report's name, the titles of the findings it works on, and which parts of them you changed. If the agent tries to write over a section that has text, it is given that text. Findingsmith gives it nothing else from the report, and never your private notes. An agent that may read files on your computer can also open the report's files.",
      },
      {
        question: "Can the agent work in a report I started on this website?",
        answer: `Not on the website. Export its project file here, run ${LOCAL_COMMAND} on your computer and import the file there. Then give your agent the report's ID, which is the part after /p/ in its address.`,
      },
    ],
  },
  {
    topic: "Findings and scoring",
    questions: [
      {
        question: "Which CVSS versions?",
        answer:
          "CVSS 3.1 and 4.0. The calculator builds 3.1 vectors, and a 4.0 vector is pasted in and scored. You can also enter a bare score, or rate a finding without CVSS at all.",
        landing: true,
        more: SITE_PAGES.cvss,
      },
      {
        question: "Does it come with findings already written?",
        answer:
          "Yes. The library has over 100 write-ups for web, API, network, Active Directory, cloud and mobile tests. Each has a description, impact, remediation, references, a CWE and a CVSS vector. You can save your own beside them.",
        more: SITE_PAGES.library,
      },
      {
        question: "Can I import results from Burp, Nessus or Nmap?",
        answer:
          "No. You or your AI agent write the findings, or you start them from the library. Dradis is a better choice if you build reports from scanner output.",
        more: SITE_PAGES.compare,
      },
    ],
  },
  {
    topic: "The report",
    questions: [
      {
        question: "Do finding IDs change while I work?",
        answer:
          "No. A finding keeps its ID when its severity changes or another finding is deleted, and a deleted finding's ID is not used again. Renumber starts the numbers afresh when you ask for it.",
      },
      {
        question: "How do headings become report sections?",
        answer:
          "In the report details, each ## heading with text under it becomes a numbered section, in the order you write them. The first with summary or overview in its title opens the report, beside the risk overview. Conclusion and Strategic recommendations print after the findings, and Confidentiality statement and Disclaimer on the document properties page. In a finding, each ## heading with text prints as a part of that finding.",
      },
      {
        question: "Does the PDF mention the tool?",
        answer: "No. The PDF carries no tool name and no watermark.",
        landing: true,
      },
      {
        question: "Can I use my own logo and colour?",
        answer: "Yes. Add your logo and pick the report's colour in the preview's design panel.",
        landing: true,
      },
      {
        question: "Can I use my own report template?",
        answer:
          "No. You choose the logo, the colour and the sections, and the layout is the app's. SysReptor, Ghostwriter and PwnDoc let you design the template.",
        more: SITE_PAGES.compare,
      },
      {
        question: "Can I export to Word?",
        answer: "Not yet. The report is a PDF only.",
        landing: true,
      },
      {
        question: "Does it handle retests?",
        answer:
          "Yes. Set a finding to Fixed, Partially fixed, Risk accepted or Not retested, and the report prints each finding's status.",
      },
    ],
  },
  {
    topic: "Working with others",
    questions: [
      {
        question: "Can a team work on one report?",
        answer: "Not at the same time. Share the project file to hand a report over.",
        landing: true,
        more: SITE_PAGES.compare,
      },
    ],
  },
];

export const LANDING_QUESTIONS = FAQ.flatMap(({ questions }) => questions).filter(
  ({ landing }) => landing,
);
