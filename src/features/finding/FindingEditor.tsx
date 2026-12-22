import {
  BookPlus,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  MoreHorizontal,
  TableOfContents,
  Trash2,
} from "lucide-react";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { type FindingCheck, findingChecks } from "../../domain/completeness";
import { formatScore, readCvss } from "../../domain/cvss";
import { rate } from "../../domain/severity";
import type { Finding } from "../../domain/types";
import { headingLines } from "../../markdown/sections";
import { writingIn } from "../../state/agents";
import { fieldId, requestFocus } from "../../state/focus";
import {
  cx,
  IconButton,
  Menu,
  SEVERITY_CLASS,
  SeverityBadge,
  StatusLabel,
} from "../../ui/primitives";
import { Rail, toggleRail, useRail } from "../../ui/Rail";
import { TabPanel, Tabs } from "../../ui/Tabs";
import { useEvent } from "../../ui/useEvent";
import { DocLayout } from "../doc/DocLayout";
import { AddSections, Title } from "../doc/DocParts";
import { useDocFocus } from "../doc/useDocFocus";
import { type DocController, DocEditor } from "../editor/DocEditor";
import { gapTarget } from "../report/checks";
import { SHORTCUTS } from "../workspace/shortcuts";
import { TopBar } from "../workspace/TopBar";
import { FindingDetails } from "./FindingDetails";

/**
 * Sections offered under the write-up until present: the five a blank finding
 * starts with, should one be deleted, then the optional ones.
 */
const FINDING_SECTIONS = [
  "Description",
  "Impact",
  "Steps to reproduce",
  "Remediation",
  "References",
  "Summary",
  "Prerequisites",
  "Proof of concept",
  "Retest results",
];

/** What to write under each section while it is still empty. */
const FINDING_HINTS = {
  summary: "One or two sentences: the flaw, where it is, and what it lets an attacker do.",
  description: "What is wrong and where, in a paragraph or two.",
  "steps to reproduce":
    "One action per line, so anyone can follow them. Requests, responses and screenshots go here too: type /request for a pair.",
  prerequisites: "What an attacker needs first: an account, a role, a position on the network.",
  "proof of concept":
    "The requests and responses that prove it, and screenshots. Type /request for a pair.",
  // Findings written before "Proof of concept" may still have this section.
  "request and response": "Type /request for a request and response pair.",
  impact: "What an attacker gains, and what that costs the business.",
  remediation: "How to fix it, the most effective measure first.",
  references: "Links to the weakness, the standard or the vendor advisory.",
  "retest results": "When it was retested, what was tried and what was seen.",
};

/**
 * The finding editor: its title and write-up in the centre, its details and
 * private notes in the rail. The rail stays as it is from one finding to the
 * next; the write-up opens at its top.
 */
export function FindingEditor({
  finding,
  reference,
  onChange,
  onPrevious,
  onNext,
  onDuplicate,
  onDelete,
  onSaveToLibrary,
  onPreview,
}: {
  finding: Finding;
  reference: string;
  onChange: (patch: Partial<Finding>) => void;
  /** Opens the finding before this one, when there is one. */
  onPrevious?: () => void;
  onNext?: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onSaveToLibrary: () => void;
  /** Opens the preview at the page this finding starts on. */
  onPreview: () => void;
}) {
  const [tab, setTab] = useState<"details" | "notes">("details");
  const editor = useRef<DocController | null>(null);
  // The rail is drawn again only when a detail changes, so its callback keeps
  // one identity and still acts on the finding as it is now.
  const change = useEvent(onChange);
  const gaps = useGaps(finding);
  useDocFocus(finding.id, editor);
  const writing = useMemo(() => writingIn(finding.id), [finding.id]);

  const bar = (
    <TopBar
      page={reference}
      rail
      after={
        <>
          <div className="ml-1 flex items-center">
            <IconButton
              label="Previous finding"
              shortcut={SHORTCUTS.previous.keys}
              disabled={!onPrevious}
              onClick={onPrevious}
            >
              <ChevronUp />
            </IconButton>
            <IconButton
              label="Next finding"
              shortcut={SHORTCUTS.next.keys}
              disabled={!onNext}
              onClick={onNext}
            >
              <ChevronDown />
            </IconButton>
          </div>
          {/* After the arrows, so that they stay put when the finding is complete. */}
          <Gaps finding={finding} gaps={gaps} />
        </>
      }
      actions={
        <>
          <Sections body={finding.body} editor={editor} />
          <Menu
            align="end"
            width={200}
            items={[
              { value: "preview", label: "Preview", icon: <FileText /> },
              { value: "duplicate", label: "Duplicate", icon: <Copy /> },
              { value: "library", label: "Save to library", icon: <BookPlus /> },
              { value: "delete", label: "Delete finding", icon: <Trash2 />, danger: true },
            ]}
            onSelect={(v) =>
              ({
                preview: onPreview,
                duplicate: onDuplicate,
                library: onSaveToLibrary,
                delete: onDelete,
              })[v]()
            }
            trigger={({ toggle, ref, open }) => (
              <IconButton ref={ref} label="Finding actions" onClick={toggle} aria-expanded={open}>
                <MoreHorizontal />
              </IconButton>
            )}
          />
        </>
      }
    />
  );

  const rail = (
    <Rail
      label="Finding details"
      header={
        <Tabs
          id="finding-rail"
          label="Finding details"
          value={tab}
          onChange={setTab}
          className="flex-1"
          tabs={[
            { value: "details", label: "Details" },
            {
              value: "notes",
              label: "Notes",
              badge: finding.notes.trim() ? (
                <span className="size-1.5 rounded-full bg-accent">
                  <span className="sr-only">(has notes)</span>
                </span>
              ) : undefined,
            },
          ]}
        />
      }
    >
      <TabPanel id="finding-rail" value="details" current={tab}>
        <FindingDetails finding={finding} onChange={change} />
      </TabPanel>
      <TabPanel id="finding-rail" value="notes" current={tab} className="flex min-h-full flex-col">
        <p className="px-4 pt-3 text-small text-ink-faint">Never in the report</p>
        <div className="notes-editor flex-1 px-4 pt-2">
          <DocEditor
            key={`notes-${finding.id}`}
            label="Private notes"
            projectId={finding.projectId}
            value={finding.notes}
            onChange={(notes) => onChange({ notes })}
            placeholder="Credentials used, retest notes, open questions."
          />
        </div>
      </TabPanel>
    </Rail>
  );

  return (
    <DocLayout bar={bar} rail={rail} docKey={finding.id}>
      <div className="agent-mark">
        <Title
          value={finding.title}
          onChange={(title) => onChange({ title })}
          onEnter={() => editor.current?.focusSection()}
          focusWhenEmpty={finding.id}
          placeholder="Untitled finding"
          id={fieldId("title")}
        />
      </div>
      <Summary finding={finding} />
      <div className="mt-5">
        <DocEditor
          key={finding.id}
          controller={editor}
          label="Finding write-up"
          projectId={finding.projectId}
          value={finding.body}
          onChange={(body) => onChange({ body })}
          placeholder="Describe the finding. Each ## heading becomes a section of the report."
          hints={FINDING_HINTS}
          writing={writing}
        />
        <AddSections
          body={finding.body}
          sections={FINDING_SECTIONS}
          onAdd={(title) => editor.current?.addSection(title)}
        />
      </div>
    </DocLayout>
  );
}

/**
 * What the finding still lacks, in words that follow "needs". Reading the
 * write-up means parsing it, so that waits for a pause in the typing; another
 * finding is read at once.
 */
function useGaps(finding: Finding): FindingCheck[] {
  const { id, title, body, cvss, manualSeverity, properties, assets } = finding;
  const [state, setState] = useState(() => ({ id, gaps: openChecks(finding) }));
  if (state.id !== id) setState({ id, gaps: openChecks(finding) });
  useEffect(() => {
    const timer = setTimeout(
      () =>
        setState((before) => {
          const gaps = openChecks({ title, body, cvss, manualSeverity, properties, assets });
          const same = gaps.map((g) => g.need).join() === before.gaps.map((g) => g.need).join();
          return before.id === id && same ? before : { id, gaps };
        }),
      350,
    );
    return () => clearTimeout(timer);
  }, [id, title, body, cvss, manualSeverity, properties, assets]);
  return state.gaps;
}

function openChecks(finding: Parameters<typeof findingChecks>[0]): FindingCheck[] {
  return findingChecks(finding).filter((check) => !check.done);
}

const gapButton =
  "ml-1 flex h-control-sm shrink-0 items-center whitespace-nowrap rounded-control px-1.5 text-small text-ink-muted transition-colors duration-(--dur-press) hover:bg-hover hover:text-ink active:bg-press focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent";

/**
 * What the finding still lacks, beside its ID. One thing is named, and the
 * button goes to where it is filled in; several open a list that does the
 * same for each. A complete finding shows nothing here.
 */
function Gaps({ finding, gaps }: { finding: Finding; gaps: FindingCheck[] }) {
  const [only] = gaps;
  if (!only) return null;
  const fill = (need: string) => requestFocus(finding.id, gapTarget(finding, need));
  if (gaps.length === 1) {
    return (
      <button
        type="button"
        onClick={() => fill(only.need)}
        aria-label={`Needs ${only.need}`}
        className={gapButton}
      >
        {/* A phone's top bar has room for the count alone. */}
        <span className="max-sm:hidden">Needs {only.need}</span>
        <span className="sm:hidden">Needs 1</span>
      </button>
    );
  }
  return (
    <Menu
      heading="The report needs"
      width={208}
      items={gaps.map((gap) => ({ value: gap.need, label: gap.label }))}
      onSelect={fill}
      trigger={({ toggle, ref, open }) => (
        <button
          ref={ref}
          type="button"
          onClick={toggle}
          aria-haspopup="menu"
          aria-expanded={open}
          className={cx(gapButton, open && "bg-hover text-ink")}
        >
          Needs {gaps.length} things
        </button>
      )}
    />
  );
}

/**
 * The write-up's sections, as a menu that jumps to one. The section in view
 * is the ticked one. Disabled until the write-up has two sections.
 */
function Sections({ body, editor }: { body: string; editor: RefObject<DocController | null> }) {
  const titles = headingLines(body).map((h) => h.title);
  const [current, setCurrent] = useState(0);
  return (
    <Menu
      align="end"
      heading="On this page"
      width={220}
      value={String(current)}
      items={titles.map((title, i) => ({ value: String(i), label: title }))}
      // After the menu has closed and given the focus back, so the write-up keeps it.
      onSelect={(i) =>
        requestAnimationFrame(() => editor.current?.revealSection(titles[Number(i)] ?? ""))
      }
      trigger={({ toggle, ref, open }) => (
        <IconButton
          ref={ref}
          label="On this page"
          disabled={titles.length < 2}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => {
            if (!open) setCurrent(editor.current?.currentSection() ?? 0);
            toggle();
          }}
        >
          <TableOfContents />
        </IconButton>
      )}
    />
  );
}

/**
 * On a narrow window, where the rail is a sheet: the finding's details on one
 * line under its title, which opens the sheet.
 */
function Summary({ finding }: { finding: Finding }) {
  const { wide } = useRail();
  if (wide) return null;
  const rating = rate(finding);
  const read = finding.cvss.trim() ? readCvss(finding.cvss) : null;
  const assets = finding.assets.filter((a) => a.trim());
  return (
    <button
      type="button"
      onClick={toggleRail}
      aria-label="Show finding details"
      className="-mx-2 mt-2 flex h-8 w-[calc(100%+1rem)] min-w-0 items-center gap-2.5 rounded-control px-2 text-ui transition-colors duration-(--dur-press) hover:bg-hover"
    >
      <SeverityBadge severity={rating.severity} className="agent-mark-edge shrink-0" />
      {read?.ok ? (
        <span
          className={cx(
            "shrink-0 font-mono font-semibold tabular-nums",
            SEVERITY_CLASS[read.cvss.severity].text,
          )}
        >
          {formatScore(read.cvss.score)}
        </span>
      ) : null}
      <StatusLabel status={finding.status} className="shrink-0" />
      {assets[0] ? (
        <span className="flex min-w-0 items-center gap-1.5 text-ink-muted">
          <span className="agent-mark truncate font-mono text-small">{assets[0]}</span>
          {assets.length > 1 ? (
            <span className="shrink-0 text-small text-ink-faint">+{assets.length - 1}</span>
          ) : null}
        </span>
      ) : null}
    </button>
  );
}
