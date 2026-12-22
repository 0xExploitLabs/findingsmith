import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import { showTour } from "../../state/landing";
import { PixelCorner } from "../../ui/motion";
import { cx } from "../../ui/primitives";
import { PAGE_PARTS } from "../projects/site";
import { Closing, Comparison, Faq, Privacy } from "./Facts";
import { reveal, useReveals } from "./motion";
import { ReportRun } from "./ReportRun";
import { ReportSheet } from "./ReportSheet";
import { PAGE, SectionHead } from "./Section";
import {
  SAMPLE_ASSETS,
  SAMPLE_PARTIES,
  SAMPLE_SCORE,
  SAMPLE_SECTIONS,
  SAMPLE_TITLE,
} from "./sample";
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
  // A link to a part of the page, opened from elsewhere or followed before the
  // part was there, lands once it is.
  useEffect(() => {
    const id = location.hash.slice(1);
    const part = PAGE_PARTS.some(([part]) => part === id) ? document.getElementById(id) : null;
    if (!part) return;
    part.scrollIntoView();
    // The keyboard goes with it, unless it has been put to use elsewhere since.
    const at = document.activeElement;
    if (at === document.body || at?.matches(`[data-scroller], a[href="#${id}"]`)) {
      part.focus({ preventScroll: true });
    }
  }, []);
  const root = useRef<HTMLDivElement>(null);
  useReveals(root);
  return (
    <div ref={root} className="tour contents">
      <Drawn />
      <HowItWorks />
      <Features />
      <ReportRun />
      <Privacy />
      <Comparison />
      <Faq />
      <Closing onNewProject={onNewProject} />
    </div>
  );
}

/**
 * The tour in the site's HTML is kept undrawn until this code is here. First
 * in the tour, so it is drawn before the pictures after it measure their room.
 */
function Drawn() {
  useLayoutEffect(showTour, []);
  return null;
}

function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className={`${PAGE} pt-24 sm:pt-32`}>
      <SectionHead id="how-title" title="From finding to PDF in three steps" />
      <ol {...reveal("deal")} className="mt-12 grid gap-4 sm:mt-14 md:grid-cols-3">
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
    <li className="tilt-card group relative flex min-w-0 flex-col overflow-hidden rounded-[14px] border border-line bg-surface-2">
      <PixelCorner />
      {/* The picture is cropped to the same height in every step. */}
      <div className="step-shot relative h-[232px] overflow-hidden px-6 pt-6">{children}</div>
      <div className="flex-1 border-t border-line bg-surface-1 p-5">
        <h3 className="flex items-baseline gap-2.5 text-[16px] font-semibold tracking-[-0.01em]">
          <span className="font-mono text-[12px] font-medium text-ink-faint">{n}</span> {title}
        </h3>
        <p className="mt-1 pl-[18px] text-[14.5px] leading-relaxed text-ink-muted">{text}</p>
      </div>
    </li>
  );
}

/** The top of the sample finding's page, as the PDF prints it. */
function FindingPage() {
  return (
    // Large enough to read, so only its top left shows.
    <div aria-hidden="true" className="w-[460px]">
      <ReportSheet
        title={SAMPLE_TITLE}
        score={SAMPLE_SCORE}
        sections={SAMPLE_SECTIONS.slice(0, 1)}
        parties={SAMPLE_PARTIES}
        properties={[{ label: "Affected assets", value: SAMPLE_ASSETS[0] }]}
        size="a4"
        page="step"
      />
    </div>
  );
}

interface Feature {
  title: string;
  text: string;
  shot: ReactNode;
}

/* What the editor does, in the order a report is written. The library has its
   own place in the header, so it comes last and on its own. */
const FEATURES: Feature[] = [
  {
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
    title: "Severity you can defend",
    text: "Build a CVSS 3.1 vector in the calculator or paste a 3.1 or 4.0 one, and the severity follows the score. Rate a finding differently and the report prints your reason beside it.",
    shot: (
      <Shot width={400} alt="The CVSS calculator scoring the SQL injection 9.8, Critical.">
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

const LIBRARY: Feature = {
  title: `A library of ${LIBRARY_COUNT} findings`,
  text: "Web, API, network, Active Directory, cloud and mobile, each with a description, impact, remediation and a CVSS vector. Save your own write-ups beside them and reuse them in the next report.",
  shot: (
    <Shot width={560} max={1.1} alt="The library on its Web tab, with two findings ticked.">
      <LibraryShot />
    </Shot>
  ),
};

function Features() {
  return (
    <div className={`${PAGE} pt-24 sm:pt-36`}>
      {/* The header's "Features" is these three; its "Library" is the one after them. */}
      <div id="features" tabIndex={-1} className="outline-none">
        {FEATURES.map((feature, i) => (
          <FeatureRow key={feature.title} feature={feature} index={i} />
        ))}
      </div>
      <FeatureRow id="library" feature={LIBRARY} index={FEATURES.length} />
    </div>
  );
}

/** A feature: its words on one side and its picture on the other, the sides alternating down the page. */
function FeatureRow({ id, feature, index }: { id?: string; feature: Feature; index: number }) {
  return (
    <section
      id={id}
      tabIndex={id ? -1 : undefined}
      aria-labelledby={`feature-${index}`}
      className="grid items-center gap-x-16 gap-y-10 py-12 outline-none sm:py-16 lg:grid-cols-2"
    >
      <SectionHead
        id={`feature-${index}`}
        title={feature.title}
        className={cx(index % 2 === 1 && "lg:order-last")}
      >
        {feature.text}
      </SectionHead>
      <div
        {...reveal("picture")}
        className="min-w-0 rounded-[20px] border border-line bg-surface-2 p-5 sm:p-8"
      >
        {feature.shot}
      </div>
    </section>
  );
}
