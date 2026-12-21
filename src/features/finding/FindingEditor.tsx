import {
  BookPlus,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Copy,
  FileText,
  MoreHorizontal,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type FindingCheck, findingChecks, listInWords } from "../../domain/completeness";
import { formatScore, readCvss } from "../../domain/cvss";
import { rate } from "../../domain/severity";
import type { Finding } from "../../domain/types";
import { fieldId } from "../../state/focus";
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
import { Tooltip } from "../../ui/Tooltip";
import { useEvent } from "../../ui/useEvent";
import { DocLayout } from "../doc/DocLayout";
import { AddSections, Title } from "../doc/DocParts";
import { useDocFocus } from "../doc/useDocFocus";
import { type DocController, DocEditor } from "../editor/DocEditor";
import { SHORTCUTS } from "../workspace/shortcuts";
import { TopBar } from "../workspace/TopBar";
import { FindingDetails } from "./FindingDetails";

/**
 * Sections offered under the write-up until present: the five a blank finding
 * starts with, should one be deleted, then the optional ones.
 */
export const FINDING_SECTIONS = [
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
  const checks = useChecks(finding);
  const todo = checks.filter((c) => !c.done);
  useDocFocus(finding.id, editor);

  const bar = (
    <TopBar
      page={reference}
      rail
      after={
        <>
          <Tooltip
            label={
              todo.length ? `Needs ${listInWords(todo.map((c) => c.need))}` : "Ready for the report"
            }
          >
            {todo.length ? (
              <span className="whitespace-nowrap px-1 text-small text-ink-faint">
                Needs {todo.length}
              </span>
            ) : (
              <span role="img" aria-label="Ready for the report" className="flex px-1 text-ok">
                <CircleCheck className="size-3.5" />
              </span>
            )}
          </Tooltip>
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
        </>
      }
      actions={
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
        <FindingDetails finding={finding} checks={checks} onChange={change} />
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
    <DocLayout bar={bar} rail={rail} docKey={finding.id} body={finding.body} editor={editor}>
      <Title
        value={finding.title}
        onChange={(title) => onChange({ title })}
        onEnter={() => editor.current?.focusSection()}
        focusWhenEmpty={finding.id}
        placeholder="Untitled finding"
        id={fieldId("title")}
      />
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
 * What the report needs from the finding. Reading the write-up means parsing
 * it, so that waits for a pause in the typing; another finding is read at once.
 */
function useChecks(finding: Finding): FindingCheck[] {
  const { id, title, body, cvss, manualSeverity, properties, assets } = finding;
  const [state, setState] = useState(() => ({ id, checks: findingChecks(finding) }));
  if (state.id !== id) setState({ id, checks: findingChecks(finding) });
  useEffect(() => {
    const timer = setTimeout(
      () =>
        setState((before) => {
          const checks = findingChecks({ title, body, cvss, manualSeverity, properties, assets });
          const same =
            before.id === id &&
            checks.map((c) => `${c.label}${c.done}`).join() ===
              before.checks.map((c) => `${c.label}${c.done}`).join();
          return same ? before : { id, checks };
        }),
      350,
    );
    return () => clearTimeout(timer);
  }, [id, title, body, cvss, manualSeverity, properties, assets]);
  return state.checks;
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
      <SeverityBadge severity={rating.severity} className="shrink-0" />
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
          <span className="truncate font-mono text-small">{assets[0]}</span>
          {assets.length > 1 ? (
            <span className="shrink-0 text-small text-ink-faint">+{assets.length - 1}</span>
          ) : null}
        </span>
      ) : null}
    </button>
  );
}
