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
          "In this browser, on this device. Export a project file to back it up or to move it.",
        landing: true,
      },
      {
        question: "Is any of my report uploaded?",
        answer:
          "No. The app makes no network request with report content, and the PDF is made in the browser. The source is public, so you can check.",
      },
      {
        question: "What happens if I clear my browser's data?",
        answer:
          "Your projects are deleted with it, and nobody else has a copy. Export a project file before you clear site data or change browser.",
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
          "No. Findings are written by hand or started from the library. Dradis is a better choice if you build reports from scanner output.",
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
