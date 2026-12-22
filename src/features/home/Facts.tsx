import { ArrowUpRight, Database, FileJson, Plus, ServerOff } from "lucide-react";
import type { ReactNode } from "react";
import { APP_NAME, REPO_URL } from "../../brand";
import { PixelCorner } from "../../ui/motion";
import { Cicada } from "../../ui/Wordmark";
import { siteButton } from "../projects/SiteShell";
import { reveal } from "./motion";
import { Lines, PAGE, SectionHead } from "./Section";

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
      {/* Three columns ruled off from each other on the page itself: facts, not cards. */}
      <ul
        {...reveal("cascade")}
        className="mt-12 grid border-t border-line-strong sm:mt-14 md:grid-cols-3"
      >
        {PRIVACY.map(([icon, title, text]) => (
          <li
            key={title}
            className="border-line py-7 max-md:border-b md:border-l md:px-7 md:first:border-l-0 md:first:pl-0 md:last:pr-0"
          >
            <span aria-hidden="true" className="block text-accent [&_svg]:size-5">
              {icon}
            </span>
            <h3 className="mt-4 text-[16px] font-semibold tracking-[-0.01em]">{title}</h3>
            <p className="mt-1.5 max-w-[38ch] text-[14.5px] leading-relaxed text-ink-muted">
              {text}
            </p>
          </li>
        ))}
      </ul>
      <a
        href={REPO_URL}
        target="_blank"
        rel="noreferrer"
        className="mt-2 inline-flex items-center gap-1 rounded-sm text-[14.5px] font-medium text-accent underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-(--dur-press) hover:decoration-current md:mt-6 [&_svg]:size-4"
      >
        Read the source on GitHub
        <ArrowUpRight aria-hidden="true" />
      </a>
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

const CELL = "px-5 py-3.5 max-sm:px-2.5";

export function Comparison() {
  return (
    <section aria-labelledby="compare-title" className={`${PAGE} pb-24 sm:pb-32`}>
      <SectionHead id="compare-title" title="Open a tab and write">
        PwnDoc, SysReptor, Ghostwriter and WriteHat are good tools for a team that runs a server.
        Findingsmith is for the tester who wants to start now.
      </SectionHead>
      {/* It scrolls sideways only: rows on their way in must not give it a height to scroll, or the keyboard would stop on it.
          The columns' widths are set here, so the band behind ours can be placed without measuring. */}
      <div className="relative mt-12 overflow-x-auto overflow-y-hidden rounded-[14px] border border-line bg-surface-1 [--ours:34%] [--topic:28%] max-sm:[--ours:40%] max-sm:[--topic:24%] sm:mt-14">
        {/* Our column stands apart: a band of the brand's sky blue behind it, pixels at its head. */}
        <div
          aria-hidden="true"
          {...reveal("band")}
          className="absolute inset-y-0 left-(--topic) w-(--ours) border-x border-t-2 border-field/25 border-t-field bg-field/10"
        >
          <PixelCorner shown />
        </div>
        <table className="relative w-full table-fixed border-collapse text-left text-[14.5px] max-sm:text-[13.5px] [&_:is(td,th)]:align-top">
          <colgroup>
            <col className="w-(--topic)" />
            <col className="w-(--ours)" />
            <col />
          </colgroup>
          <thead>
            <tr className="border-b border-line text-[13px] text-ink-muted">
              <th scope="col" className={`${CELL} font-normal`}>
                <span className="sr-only">Topic</span>
              </th>
              <th scope="col" className={`${CELL} font-semibold text-ink`}>
                <span className="flex items-center gap-2">
                  <Cicada className="h-[12px] shrink-0 max-sm:hidden" />
                  {APP_NAME}
                </span>
              </th>
              <th scope="col" className={`${CELL} font-medium`}>
                Self-hosted report platforms
              </th>
            </tr>
          </thead>
          <tbody {...reveal("cascade")}>
            {COMPARISON.map(([topic, ours, theirs]) => (
              <tr key={topic} className="border-b border-line last:border-b-0">
                <th scope="row" className={`${CELL} font-normal text-ink-muted`}>
                  {topic}
                </th>
                <td className={`${CELL} font-medium text-ink`}>{ours}</td>
                <td className={`${CELL} text-ink-muted`}>{theirs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-5 max-w-[70ch] text-[14.5px] leading-relaxed text-ink-muted">
        If several people edit one report at the same time, a server-based tool fits better. If you
        work alone or cannot let client data leave your machine, this is quicker to start with.
      </p>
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
      tabIndex={-1}
      aria-labelledby="faq-title"
      className={`${PAGE} grid outline-none gap-x-16 gap-y-10 pb-24 sm:pb-32 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]`}
    >
      <SectionHead id="faq-title" title="Questions">
        What testers ask before they trust a tool with a client's findings.
      </SectionHead>
      <ul {...reveal("cascade")} className="border-t border-line">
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
      </ul>
    </section>
  );
}

export function Closing({ onNewProject }: { onNewProject: () => void }) {
  return (
    <section aria-labelledby="closing-title" className={`${PAGE} pb-8 text-center`}>
      {/* The page ends as it began: the same words, arriving the same way. */}
      <h2
        id="closing-title"
        {...reveal("lines")}
        className="font-display text-[44px] italic leading-[1.02] tracking-[-0.02em] sm:text-[64px] lg:text-[76px]"
      >
        <Lines lines={["Pentest reports,", "written like notes"]} />
      </h2>
      <div {...reveal("head")} className="mt-8 flex justify-center">
        <button type="button" onClick={onNewProject} className={siteButton("solid")}>
          <Plus aria-hidden="true" />
          New project
        </button>
      </div>
    </section>
  );
}
