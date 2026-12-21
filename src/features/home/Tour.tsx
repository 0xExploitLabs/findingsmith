import { type ReactNode, useEffect, useMemo } from "react";
import { readCvss } from "../../domain/cvss";
import { splitSections } from "../../markdown/sections";
import { Rise } from "../../ui/motion";
import { cx } from "../../ui/primitives";
import { PAGE_PARTS } from "../projects/SiteShell";
import { Closing, Comparison, Faq, Privacy } from "./Facts";
import { ReportRun } from "./ReportRun";
import { ReportSheet } from "./ReportSheet";
import { PAGE, SectionHead } from "./Section";
import { SAMPLE_ASSETS, SAMPLE_BODY, SAMPLE_PARTIES, SAMPLE_TITLE, SAMPLE_VECTOR } from "./sample";
import { ChecksShot } from "./visuals/ChecksShot";
import { CvssShot } from "./visuals/CvssShot";
import { EvidenceShot, WriteShot } from "./visuals/EditorShot";
import { LIBRARY_COUNT, LibraryList, LibraryShot } from "./visuals/LibraryShot";
import { Shot } from "./visuals/Shot";

/**
 * Everything below the first screen: how it works, the features, the report,
 * privacy, the comparison and the questions. Loaded after the first screen,
 * since it carries the library and the Markdown renderer.
 */
export default function Tour({ onNewProject }: { onNewProject: () => void }) {
  // A link to a part of the page, opened from elsewhere, lands once the part is there.
  useEffect(() => {
    const id = location.hash.slice(1);
    if (PAGE_PARTS.some(([part]) => part === id)) document.getElementById(id)?.scrollIntoView();
  }, []);
  return (
    <>
      <HowItWorks />
      <Features />
      <ReportRun />
      <Privacy />
      <Comparison />
      <Faq />
      <Closing onNewProject={onNewProject} />
    </>
  );
}

function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className={`${PAGE} pt-24 sm:pt-32`}>
      <SectionHead id="how-title" title="From finding to PDF in three steps" />
      <ol className="mt-12 grid gap-4 sm:mt-14 md:grid-cols-3">
        <Step
          n={1}
          title="Add a finding"
          text="Pick it from the library, or start from a blank one."
        >
          <Shot width={420} max={1.2} alt="The library, with SQL injection highlighted.">
            <LibraryList rows={5} ticked={[0]} />
          </Shot>
        </Step>
        <Step
          n={2}
          title="Write it up"
          text="Markdown, with the request and a pasted screenshot beside the steps."
        >
          <Shot
            width={420}
            max={1.2}
            alt="A finding's steps to reproduce, with a request and a screenshot."
          >
            <EvidenceShot />
          </Shot>
        </Step>
        <Step n={3} title="Download the report" text="A typeset PDF, with your logo and colour.">
          <FindingPage />
        </Step>
      </ol>
    </section>
  );
}

function Step({
  n,
  title,
  text,
  children,
}: {
  n: number;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <Rise
      as="li"
      step={n - 1}
      className="flex min-w-0 flex-col overflow-hidden rounded-dialog bg-surface-2"
    >
      {/* The picture is cropped to the same height in every step. */}
      <div className="step-shot relative h-[232px] overflow-hidden px-6 pt-6">{children}</div>
      <div className="flex-1 border-t border-line bg-surface-1 p-5">
        <h3 className="flex items-baseline gap-2.5 text-[16px] font-semibold tracking-[-0.01em]">
          <span className="font-mono text-[12px] font-medium text-ink-faint">{n}</span>
          {title}
        </h3>
        <p className="mt-1 pl-[18px] text-[14.5px] leading-relaxed text-ink-muted">{text}</p>
      </div>
    </Rise>
  );
}

/** The top of the sample finding's page, as the PDF prints it. */
function FindingPage() {
  const score = useMemo(() => {
    const read = readCvss(SAMPLE_VECTOR);
    return read.ok ? read.cvss : null;
  }, []);
  const sections = useMemo(() => splitSections(SAMPLE_BODY), []);
  return (
    // Large enough to read, so only its top left shows.
    <div aria-hidden="true" className="w-[460px]">
      <ReportSheet
        title={SAMPLE_TITLE}
        score={score}
        sections={sections.slice(0, 1)}
        parties={SAMPLE_PARTIES}
        properties={[{ label: "Affected assets", value: SAMPLE_ASSETS[0] }]}
        size="a4"
        page="step"
      />
    </div>
  );
}

const FEATURES: { id?: string; title: string; text: string; shot: ReactNode }[] = [
  {
    id: "features",
    title: "Write like notes",
    text: "Markdown with a live preview, so headings, lists and code look right as you type. Type / for a table or a code block, and paste a screenshot straight into the finding.",
    shot: (
      <Shot
        width={560}
        max={1.1}
        alt="The finding editor with the slash menu open over the write-up."
      >
        <WriteShot />
      </Shot>
    ),
  },
  {
    id: "library",
    title: `A library of ${LIBRARY_COUNT} findings`,
    text: "Web, API, network, Active Directory, cloud and mobile, each with a description, impact, remediation and a CVSS vector. Save your own write-ups beside them and reuse them in the next report.",
    shot: (
      <Shot width={560} max={1.1} alt="The library on its Web tab, with two findings ticked.">
        <LibraryShot />
      </Shot>
    ),
  },
  {
    title: "Severity you can defend",
    text: "Score with CVSS 3.1 or 4.0 in the calculator, and the band follows the score. Rate a finding differently and the report prints your reason beside it.",
    shot: (
      <Shot
        width={560}
        max={1.1}
        alt="The CVSS calculator scoring the SQL injection 9.8, Critical."
      >
        <CvssShot />
      </Shot>
    ),
  },
  {
    title: "Checks before you send",
    text: "Before you download, the checks list what the report still lacks: a missing remediation, an unset date, a TODO left in the steps. Each one links to the place that fixes it.",
    shot: (
      <Shot
        width={360}
        alt="The checks: three to review, a missing remediation, a leftover TODO and an unset testing period, and six passed."
      >
        <ChecksShot />
      </Shot>
    ),
  },
];

function Features() {
  return (
    <div className={`${PAGE} pt-24 sm:pt-36`}>
      {FEATURES.map(({ id, title, text, shot }, i) => (
        <section
          key={title}
          id={id}
          aria-labelledby={`feature-${i}`}
          className="grid items-center gap-x-16 gap-y-10 py-12 sm:py-16 lg:grid-cols-2"
        >
          <SectionHead
            id={`feature-${i}`}
            title={title}
            className={cx(i % 2 === 1 && "lg:order-last")}
          >
            {text}
          </SectionHead>
          <Rise step={1} className="min-w-0 rounded-[20px] bg-surface-2 p-5 sm:p-8">
            {shot}
          </Rise>
        </section>
      ))}
    </div>
  );
}
