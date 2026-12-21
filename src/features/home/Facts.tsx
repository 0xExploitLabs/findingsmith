import { ArrowUpRight, Database, FileJson, Plus, ServerOff } from "lucide-react";
import type { ReactNode } from "react";
import { REPO_URL } from "../../brand";
import { Rise } from "../../ui/motion";
import { siteButton } from "../projects/SiteShell";
import { PAGE, SectionHead } from "./Section";

const PRIVACY: [ReactNode, string, string][] = [
  [
    <Database key="db" />,
    "Stored in this browser",
    "Projects, findings and screenshots live in this browser's IndexedDB, on this device.",
  ],
  [
    <ServerOff key="server" />,
    "No account, no server",
    "There is nothing to sign up for and no backend to trust. The PDF is made in the browser too.",
  ],
  [
    <FileJson key="file" />,
    "One file per project",
    "Export a project to back it up or move it to another machine. Import it to carry on.",
  ],
];

export function Privacy() {
  return (
    <section aria-labelledby="privacy-title" className={`${PAGE} py-24 sm:py-32`}>
      <SectionHead id="privacy-title" title="Your client's data never leaves this browser">
        The app makes no network request with report content. Read the source to check.
      </SectionHead>
      <ul className="mt-12 grid gap-px overflow-hidden rounded-dialog border border-line bg-line sm:mt-14 md:grid-cols-3">
        {PRIVACY.map(([icon, title, text], i) => (
          <Rise as="li" key={title} step={i} className="bg-surface-1 p-6 sm:p-7">
            <span
              aria-hidden="true"
              className="flex size-9 items-center justify-center rounded-card bg-surface-2 text-accent [&_svg]:size-[18px]"
            >
              {icon}
            </span>
            <h3 className="mt-5 text-[16px] font-semibold tracking-[-0.01em]">{title}</h3>
            <p className="mt-1.5 text-[14.5px] leading-relaxed text-ink-muted">{text}</p>
          </Rise>
        ))}
      </ul>
      <Rise className="mt-6">
        <a
          href={REPO_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-sm text-[14.5px] font-medium text-accent hover:underline hover:underline-offset-4 [&_svg]:size-4"
        >
          Read the source on GitHub
          <ArrowUpRight aria-hidden="true" />
        </a>
      </Rise>
    </section>
  );
}

const COMPARISON: [string, string, string][] = [
  ["Setup", "Open the site, or any static host", "A server, a database and accounts"],
  ["Where client data lives", "Your browser only", "The server you run or rent"],
  ["Works offline", "Yes", "Only on the network that reaches the server"],
  ["Writing", "Markdown with live preview", "Web forms or Markdown fields"],
  ["Output", "Typeset PDF", "DOCX or PDF from templates"],
  ["Several people at once", "No: share a project file", "Built in"],
];

export function Comparison() {
  return (
    <section aria-labelledby="compare-title" className={`${PAGE} pb-24 sm:pb-32`}>
      <SectionHead id="compare-title" title="Open a tab and write">
        PwnDoc, SysReptor, Ghostwriter and WriteHat are good tools for a team that runs a server.
        Findingsmith is for the tester who wants to start now.
      </SectionHead>
      <Rise className="mt-12 overflow-x-auto rounded-dialog border border-line bg-surface-1 sm:mt-14">
        <table className="w-full min-w-[560px] border-collapse text-left text-[14.5px]">
          <thead>
            <tr className="border-b border-line text-[13px] text-ink-muted">
              <th scope="col" className="w-[28%] px-5 py-3.5 font-normal">
                <span className="sr-only">Topic</span>
              </th>
              <th scope="col" className="px-5 py-3.5 font-semibold text-ink">
                Findingsmith
              </th>
              <th scope="col" className="px-5 py-3.5 font-medium">
                Self-hosted report platforms
              </th>
            </tr>
          </thead>
          <tbody>
            {COMPARISON.map(([topic, ours, theirs]) => (
              <tr key={topic} className="border-b border-line last:border-b-0">
                <th scope="row" className="px-5 py-3.5 font-normal text-ink-muted">
                  {topic}
                </th>
                <td className="px-5 py-3.5 text-ink">{ours}</td>
                <td className="px-5 py-3.5 text-ink-muted">{theirs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Rise>
      <Rise as="p" className="mt-5 max-w-[70ch] text-[14.5px] leading-relaxed text-ink-muted">
        If several people edit one report at the same time, a server-based tool fits better. If you
        work alone or cannot let client data leave your machine, this is quicker to start with.
      </Rise>
    </section>
  );
}

const FAQ: [string, ReactNode][] = [
  ["Is it free?", "Yes, and open source under the MIT or Apache-2.0 licence."],
  [
    "Where is my data?",
    "In this browser, on this device. Export a project file to back it up or to move it.",
  ],
  ["Does the PDF mention the tool?", "No. The PDF carries no tool name and no watermark."],
  [
    "Can I use my own logo and colour?",
    "Yes. Add your logo and pick the report's colour in the preview's design panel.",
  ],
  [
    "Which CVSS versions?",
    "CVSS 3.1 and 4.0, with a calculator for both. You can also enter a bare score, or rate a finding without CVSS at all.",
  ],
  ["Can I export to Word?", "Not yet. The report is a PDF only."],
  [
    "Can a team work on one report?",
    "Not at the same time. Share the project file to hand a report over.",
  ],
  [
    "Does it work offline?",
    "Yes. Once the page has loaded, everything runs in the browser without a connection.",
  ],
];

export function Faq() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className={`${PAGE} grid gap-x-16 gap-y-10 pb-24 sm:pb-32 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]`}
    >
      <SectionHead id="faq-title" title="Questions">
        What testers ask before they trust a tool with a client's findings.
      </SectionHead>
      <Rise as="ul" className="border-t border-line">
        {FAQ.map(([question, answer]) => (
          <li key={question} className="border-b border-line">
            <details className="faq group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 rounded-sm py-4 text-[16px] font-medium [&::-webkit-details-marker]:hidden">
                {question}
                <Plus
                  aria-hidden="true"
                  className="size-4 shrink-0 text-ink-faint transition-transform duration-(--dur-menu) ease-(--ease-enter) group-open:rotate-45"
                />
              </summary>
              <p className="max-w-[60ch] pb-5 text-[15px] leading-relaxed text-ink-muted">
                {answer}
              </p>
            </details>
          </li>
        ))}
      </Rise>
    </section>
  );
}

export function Closing({ onNewProject }: { onNewProject: () => void }) {
  return (
    <section aria-labelledby="closing-title" className={`${PAGE} pb-8 text-center`}>
      <Rise>
        <h2
          id="closing-title"
          className="font-display text-[44px] italic leading-[1.02] tracking-[-0.02em] sm:text-[64px] lg:text-[76px]"
        >
          Pentest reports,
          <br />
          written like notes
        </h2>
        <div className="mt-8 flex justify-center">
          <button type="button" onClick={onNewProject} className={siteButton("solid")}>
            <Plus aria-hidden="true" />
            New project
          </button>
        </div>
      </Rise>
    </section>
  );
}
