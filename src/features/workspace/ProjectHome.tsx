import {
  BookOpen,
  Copy,
  Download,
  FileDown,
  FilePlus2,
  ListOrdered,
  MoreHorizontal,
  PencilLine,
  Trash2,
  X,
} from "lucide-react";
import { type Ref, useMemo, useRef, useState } from "react";
import type { LibraryEntry } from "../../data/libraryEntry";
import { download, exportProject, safeFilename } from "../../data/transfer";
import { listInWords } from "../../domain/completeness";
import { formatScore, scoreVector } from "../../domain/cvss";
import { compareFindings, rate } from "../../domain/severity";
import { isRetest } from "../../domain/status";
import { type Finding, type Project, SEVERITIES, type Severity } from "../../domain/types";
import { href } from "../../state/router";
import {
  Button,
  Checkbox,
  cx,
  IconButton,
  LinkButton,
  Menu,
  SeverityLabel,
  StatusLabel,
} from "../../ui/primitives";
import { countSeverities, type SeverityCounts } from "../../ui/SeverityMix";
import { toast } from "../../ui/toast";
import { Title } from "../doc/DocParts";
import type { LibraryStart } from "../library/LibraryDialog";
import { useLibrary } from "../library/useLibrary";
import { plural, relative } from "../projects/shared";
import { type Check, followCheck } from "../report/checks";
import { NeedsMark } from "./NeedsMark";
import { TopBar } from "./TopBar";
import { isGapCheck, type Readiness } from "./useReadiness";
import { type Selection, useSelection } from "./useSelection";

/** The findings most engagements open with, offered by name on an empty project. */
const STARTERS = ["sqli", "xss-stored", "idor", "csrf", "no-lockout", "security-headers"];

/** How many lines the overview lists before it points to the preview for the rest. */
const LINES_SHOWN = 8;

/** What the findings list can be narrowed to: one severity, or the findings that lack something. */
type Filter = Severity | "incomplete";

/**
 * A project's overview, in the order of the work: what the project is, its
 * findings to open or add to, and beside them what is left before the report
 * is sent. It sits on the frame the other screens use: the top bar, the
 * content from the sidebar's edge, and a column as wide as their rail.
 */
export function ProjectHome({
  project,
  findings,
  refs,
  readiness,
  onChange,
  onDelete,
  onDeleteFindings,
  onDuplicate,
  onRenumber,
  onNewFinding,
  onOpenLibrary,
}: {
  project: Project;
  findings: Finding[];
  refs: Map<string, string>;
  readiness: Readiness;
  onChange: (patch: Partial<Project>) => void;
  onDelete: () => void;
  /** Deletes the findings with these ids, after asking. */
  onDeleteFindings: (ids: string[]) => void;
  onDuplicate: () => void;
  onRenumber: () => void;
  onNewFinding: () => void;
  onOpenLibrary: (start?: LibraryStart) => void;
}) {
  const ordered = useMemo(() => [...findings].sort(compareFindings), [findings]);
  const counts = useMemo(() => countSeverities(findings), [findings]);
  const { gaps } = readiness;
  const lacking = useMemo(() => ordered.filter((f) => gaps.get(f.id)?.length), [ordered, gaps]);
  const incomplete = lacking.length;
  const [picked, setPicked] = useState<Filter | null>(null);
  // A filter whose findings are gone lets go of the list.
  const filter =
    picked && (picked === "incomplete" ? incomplete : counts[picked]) > 0 ? picked : null;
  const shown = useMemo(() => {
    if (!filter) return ordered;
    if (filter === "incomplete") return lacking;
    return ordered.filter((f) => rate(f).severity === filter);
  }, [ordered, lacking, filter]);

  const shownIds = useMemo(() => shown.map((f) => f.id), [shown]);
  const allIds = useMemo(() => findings.map((f) => f.id), [findings]);
  const selection = useSelection(shownIds, allIds);

  const head = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLElement>(null);
  const left = useRef<HTMLElement>(null);
  const meta = [
    project.client,
    period(project.startDate, project.endDate),
    `edited ${relative(project.updatedAt)}`,
  ].filter(Boolean);

  const actions = (
    <Menu
      align="end"
      width={220}
      trigger={({ toggle, ref, open }) => (
        <IconButton ref={ref} label="Project actions" onClick={toggle} aria-expanded={open}>
          <MoreHorizontal />
        </IconButton>
      )}
      items={[
        { value: "rename", label: "Rename", icon: <PencilLine /> },
        { value: "duplicate", label: "Duplicate", icon: <Copy /> },
        { value: "export", label: "Export project file", icon: <Download /> },
        { value: "renumber", label: "Renumber findings", icon: <ListOrdered /> },
        { value: "delete", label: "Delete project", icon: <Trash2 />, danger: true },
      ]}
      onSelect={async (v) => {
        if (v === "rename") {
          const title = head.current?.querySelector("textarea");
          title?.focus();
          title?.select();
        } else if (v === "duplicate") onDuplicate();
        else if (v === "renumber") onRenumber();
        else if (v === "delete") onDelete();
        else {
          download(await exportProject(project), `${safeFilename(project.name)}.findingsmith.json`);
          toast("Project exported");
        }
      }}
    />
  );

  return (
    // Sized by its own width, not the screen's: beside the sidebar a tablet is as narrow as a phone.
    <div className="@container/screen flex min-w-0 flex-1">
      {/* Narrow: one column that scrolls under the top bar. Wide: the findings scroll, the column beside them stays. */}
      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto @[1000px]/screen:flex-row @[1000px]/screen:overflow-hidden">
        <div className="flex min-w-0 flex-col @[1000px]/screen:min-h-0 @[1000px]/screen:flex-1">
          <div className="sticky top-0 z-10 @[1000px]/screen:static">
            <TopBar page="Overview" actions={actions} />
          </div>
          <div className="@[1000px]/screen:min-h-0 @[1000px]/screen:flex-1 @[1000px]/screen:overflow-y-auto">
            <div ref={head} className="flex flex-wrap items-start gap-x-6 gap-y-4 px-4 pb-5 pt-6">
              <div className="min-w-[240px] flex-1">
                <Title
                  value={project.name}
                  onChange={(name) => onChange({ name })}
                  placeholder="Untitled project"
                />
                <p className="mt-1 text-ui text-ink-muted">
                  {meta.join(" · ")}
                  {/* In one column what is left sits under the findings: this says so, and goes there. */}
                  {readiness.issues > 0 ? (
                    <span className="@[1000px]/screen:hidden">
                      {" · "}
                      <button
                        type="button"
                        onClick={() => left.current?.focus()}
                        className="rounded-[4px] text-ink underline decoration-line-strong underline-offset-2 transition-colors duration-(--dur-press) hover:decoration-ink"
                      >
                        {readiness.issues} to review
                      </button>
                    </span>
                  ) : null}
                </p>
              </div>
              {findings.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<BookOpen />}
                    onClick={() => onOpenLibrary()}
                  >
                    Add from the library
                  </Button>
                  <Button size="sm" icon={<FilePlus2 />} onClick={onNewFinding}>
                    Blank finding
                  </Button>
                </div>
              ) : null}
            </div>
            {findings.length === 0 ? (
              <FirstFinding onNewFinding={onNewFinding} onOpenLibrary={onOpenLibrary} />
            ) : (
              <section
                ref={list}
                aria-labelledby="findings-title"
                className="@container/table"
                onKeyDown={(e) => {
                  if (e.key !== "Escape" || selection.selected.length === 0) return;
                  e.stopPropagation();
                  selection.clear();
                }}
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pb-3">
                  <h2 id="findings-title" className="text-ui font-semibold">
                    Findings{" "}
                    <span className="font-normal tabular-nums text-ink-faint">
                      {filter ? `${shown.length} of ${findings.length}` : findings.length}
                    </span>
                  </h2>
                  <Filters
                    counts={counts}
                    incomplete={incomplete}
                    total={findings.length}
                    filter={filter}
                    onFilter={setPicked}
                  />
                </div>
                <FindingsTable
                  projectId={project.id}
                  findings={shown}
                  refs={refs}
                  gaps={gaps}
                  showNeeds={incomplete > 0}
                  showStatus={isRetest(findings)}
                  selection={selection}
                />
                {selection.selected.length > 0 ? (
                  <SelectionBar
                    count={selection.selected.length}
                    onDelete={() => onDeleteFindings(selection.selected)}
                    onClear={selection.clear}
                  />
                ) : null}
              </section>
            )}
          </div>
        </div>
        <BeforeSending
          ref={left}
          projectId={project.id}
          readiness={readiness}
          incomplete={incomplete}
          onShowIncomplete={() => {
            setPicked("incomplete");
            list.current?.scrollIntoView({ block: "nearest" });
          }}
        />
      </div>
    </div>
  );
}

/** "12 Nov to 3 Dec 2026", or one end when only one is set. */
function period(start: string, end: string): string {
  const day = (iso: string, year: boolean) => {
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      ...(year ? { year: "numeric" } : {}),
    });
  };
  if (start && end) {
    const sameYear = start.slice(0, 4) === end.slice(0, 4);
    return `${day(start, !sameYear)} to ${day(end, true)}`;
  }
  if (start) return `from ${day(start, true)}`;
  if (end) return `until ${day(end, true)}`;
  return "";
}

const CHIP = "flex h-6 items-center gap-1.5 whitespace-nowrap text-small tabular-nums";

/**
 * How the findings split: each severity that is present with its count, and
 * how many lack something. Each is a filter on the list while it would narrow
 * it; a split with nothing to narrow, such as two findings both High, is read
 * and not pressed.
 */
function Filters({
  counts,
  incomplete,
  total,
  filter,
  onFilter,
}: {
  counts: SeverityCounts;
  incomplete: number;
  total: number;
  filter: Filter | null;
  onFilter: (filter: Filter | null) => void;
}) {
  const parts: { value: Filter; count: number }[] = SEVERITIES.filter((s) => counts[s] > 0).map(
    (s) => ({ value: s, count: counts[s] }),
  );
  if (incomplete > 0) parts.push({ value: "incomplete", count: incomplete });
  const narrows = parts.some((p) => p.count < total);
  return (
    <ul aria-label="Findings by severity" className="flex flex-wrap items-center gap-1.5">
      {parts.map(({ value, count }) => {
        const content = (
          <>
            {value === "incomplete" ? (
              <>
                <NeedsMark className="-mx-1" />
                Incomplete
              </>
            ) : (
              <SeverityLabel severity={value} />
            )}
            <span className="text-ink">{count}</span>
          </>
        );
        return (
          <li key={value}>
            {narrows ? (
              <button
                type="button"
                aria-pressed={filter === value}
                onClick={() => onFilter(filter === value ? null : value)}
                className={cx(
                  CHIP,
                  "rounded-control border px-2 transition-[background-color,border-color,color,scale] duration-(--dur-press) ease-(--ease-enter) active:scale-[0.97]",
                  filter === value
                    ? "border-ink bg-press text-ink"
                    : "border-line text-ink-muted hover:border-line-hover hover:text-ink",
                )}
              >
                {content}
              </button>
            ) : (
              <span className={cx(CHIP, "pr-2 text-ink-muted")}>{content}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The findings, most severe first, each row a link to its finding. Rows run
 * the full width of the column; narrower, the columns that say least go first.
 * The status shows once the report is a retest, and "Needs" once a finding
 * lacks something: a complete finding says nothing there.
 */
function FindingsTable({
  projectId,
  findings,
  refs,
  gaps,
  showNeeds,
  showStatus,
  selection,
}: {
  projectId: string;
  findings: Finding[];
  refs: Map<string, string>;
  gaps: ReadonlyMap<string, string[]>;
  showNeeds: boolean;
  showStatus: boolean;
  selection: Selection;
}) {
  const ticked = selection.selected.length;
  // The ID column fits the longest ID: a prefix may be six letters.
  const idWidth = 28 + 7.25 * Math.max(5, ...[...refs.values()].map((ref) => ref.length));
  return (
    <table className="w-full table-fixed border-separate border-spacing-0 text-ui">
      <thead className="sticky top-topbar z-[2] bg-surface-1 @[1000px]/screen:top-0">
        <tr className="text-left text-small text-ink-faint [&>*]:h-8 [&>*]:border-y [&>*]:border-line [&>th]:font-medium">
          <th scope="col" className="w-10 pl-4">
            <span className="flex">
              <Checkbox
                checked={ticked > 0 && ticked === findings.length}
                indeterminate={ticked > 0 && ticked < findings.length}
                onChange={selection.toggleAll}
                aria-label="Select all findings"
              />
            </span>
          </th>
          <th scope="col" style={{ width: idWidth }} className="pl-1 @max-[479px]/table:hidden">
            ID
          </th>
          <th scope="col" className="pl-2 @max-[479px]/table:pl-1">
            Title
          </th>
          <th scope="col" className="w-[212px] pl-2 @max-[999px]/table:hidden">
            Affected
          </th>
          <th scope="col" className="w-[96px] pl-2">
            Severity
          </th>
          <th scope="col" className="w-[52px] text-right @max-[559px]/table:hidden">
            CVSS
          </th>
          {showStatus ? (
            <th scope="col" className="w-[132px] pl-4 @max-[819px]/table:hidden">
              Status
            </th>
          ) : null}
          {showNeeds ? (
            <th scope="col" className="w-[200px] pl-4 @max-[639px]/table:hidden">
              Needs
            </th>
          ) : null}
          {/* The gutter, as a column so the rules run to the edge. */}
          <td className="w-4" />
        </tr>
      </thead>
      <tbody>
        {findings.map((f) => {
          const r = rate(f);
          const needs = listInWords(gaps.get(f.id) ?? []);
          const selected = selection.has(f.id);
          return (
            <tr
              key={f.id}
              data-selected={selected || undefined}
              className={cx(
                "relative [&>td]:h-9 [&>td]:border-b [&>td]:border-line",
                selected ? "bg-accent/8 hover:bg-accent/12" : "hover:bg-hover",
              )}
            >
              {/* Over the row's link, which covers the whole row: the cell is the box's target. */}
              <td className="relative z-[1] p-0">
                {/* biome-ignore lint/a11y/noLabelWithoutControl: its control is the input inside Checkbox */}
                <label className="flex h-9 cursor-pointer items-center pl-4">
                  <Checkbox
                    checked={selected}
                    onChange={(e) => {
                      // Shift held: every row from the last one ticked to this one.
                      const click = e.nativeEvent;
                      selection.toggle(f.id, click instanceof MouseEvent && click.shiftKey);
                    }}
                    aria-label={`Select ${refs.get(f.id) ?? "finding"}`}
                  />
                </label>
              </td>
              <td className="pl-1 font-mono text-small text-ink-faint @max-[479px]/table:hidden">
                {refs.get(f.id)}
              </td>
              <td className="pl-2 @max-[479px]/table:pl-1 @max-[639px]/table:py-1.5">
                <a
                  href={href({ name: "finding", projectId, findingId: f.id })}
                  className={cx(
                    "block scroll-mt-[84px] truncate outline-none after:absolute after:inset-0 @[1000px]/screen:scroll-mt-10 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent",
                    f.title ? "text-ink" : "text-ink-muted",
                  )}
                >
                  {f.title || "Untitled finding"}
                </a>
                {/* With no room for the column, its words sit under the title. */}
                {needs ? (
                  <p className="truncate text-small text-ink-muted @min-[640px]/table:hidden">
                    Needs {needs}
                  </p>
                ) : null}
              </td>
              <td className="truncate pl-2 font-mono text-small text-ink-muted @max-[999px]/table:hidden">
                {f.assets[0]}
                {f.assets.length > 1 ? (
                  <span className="text-ink-faint"> +{f.assets.length - 1}</span>
                ) : null}
              </td>
              <td className="pl-2 text-ink-muted">
                <SeverityLabel severity={r.severity} />
              </td>
              <td className="text-right font-mono text-small text-ink-muted @max-[559px]/table:hidden">
                {r.cvss ? formatScore(r.cvss.score) : ""}
              </td>
              {showStatus ? (
                <td className="pl-4 @max-[819px]/table:hidden">
                  <StatusLabel status={f.status} className="align-middle" />
                </td>
              ) : null}
              {showNeeds ? (
                <td className="py-1.5 pl-4 leading-[18px] text-ink-muted first-letter:uppercase @max-[639px]/table:hidden">
                  {needs}
                </td>
              ) : null}
              <td />
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/**
 * What can be done with the ticked findings. It stays in sight at the foot of
 * the list however long the list is, and says how many it will act on.
 */
function SelectionBar({
  count,
  onDelete,
  onClear,
}: {
  count: number;
  onDelete: () => void;
  onClear: () => void;
}) {
  return (
    <div className="pointer-events-none sticky bottom-4 z-[3] mt-4 flex justify-center px-4">
      {/* biome-ignore lint/a11y/useSemanticElements: a group of controls, not a form's fieldset */}
      <div
        role="group"
        aria-label="Selected findings"
        className="pointer-events-auto flex animate-in items-center gap-1 rounded-control border border-line-strong bg-surface-1 py-1 pl-3 pr-1 shadow-float"
      >
        <p role="status" className="mr-2 text-ui tabular-nums text-ink">
          {plural(count, "finding")} selected
        </p>
        <Button size="sm" variant="danger" icon={<Trash2 />} onClick={onDelete}>
          Delete
        </Button>
        <IconButton label="Clear selection" shortcut="Esc" onClick={onClear}>
          <X />
        </IconButton>
      </div>
    </div>
  );
}

/** One line of what is left: a check to follow, or the findings that lack something, as one. */
type Line = { kind: "check"; check: Check } | { kind: "incomplete" };

const LINE =
  "flex w-full gap-2 rounded-control px-2 py-1 text-left text-ui text-ink transition-colors duration-(--dur-press) hover:bg-hover";

/**
 * What the report still needs before it is sent, each line a link to where it
 * is fixed. The findings that lack something are one line, which narrows the
 * list to them: the list says what each lacks.
 */
function BeforeSending({
  ref,
  projectId,
  readiness,
  incomplete,
  onShowIncomplete,
}: {
  ref: Ref<HTMLElement>;
  projectId: string;
  readiness: Readiness;
  incomplete: number;
  onShowIncomplete: () => void;
}) {
  const preview = href({ name: "project", projectId, view: "report" });
  const lines: Line[] = [];
  for (const check of readiness.checks) {
    if (check.ok) continue;
    if (incomplete > 1 && isGapCheck(check)) {
      if (!lines.some((l) => l.kind === "incomplete")) lines.push({ kind: "incomplete" });
    } else lines.push({ kind: "check", check });
  }
  const more = lines.length - LINES_SHOWN;
  return (
    <aside
      ref={ref}
      // Focusable from the "N to review" link above, so the next Tab carries on from here.
      tabIndex={-1}
      aria-labelledby="before-sending"
      className="flex shrink-0 scroll-mt-topbar outline-none flex-col border-t border-line @[1000px]/screen:w-rail @[1000px]/screen:overflow-y-auto @[1000px]/screen:border-l @[1000px]/screen:border-t-0"
    >
      <div className="flex h-topbar shrink-0 items-center border-line px-4 @[1000px]/screen:border-b">
        <h2 id="before-sending" className="relative text-ui font-semibold">
          Before sending{" "}
          {readiness.issues > 0 ? (
            <span className="font-normal tabular-nums text-ink-faint">
              {readiness.issues}
              <span className="sr-only"> to review</span>
            </span>
          ) : null}
        </h2>
      </div>
      <div className="px-2 pb-4 @[1000px]/screen:pt-2">
        {lines.length === 0 ? (
          <p className="px-2 py-1 text-ui text-ink-muted">Nothing left to review.</p>
        ) : (
          <ul>
            {lines.slice(0, LINES_SHOWN).map((line) =>
              line.kind === "incomplete" ? (
                <li key="incomplete">
                  <button type="button" onClick={onShowIncomplete} className={LINE}>
                    <NeedsMark className="mt-0.5" />
                    {incomplete} findings are incomplete
                  </button>
                </li>
              ) : (
                <li key={line.check.id}>
                  <a
                    href={line.check.link ?? preview}
                    onClick={() => followCheck(line.check)}
                    className={LINE}
                  >
                    <NeedsMark className="mt-0.5" />
                    <span className="min-w-0">{line.check.label}</span>
                  </a>
                </li>
              ),
            )}
          </ul>
        )}
        {more > 0 ? (
          <a
            href={preview}
            className="block rounded-control px-2 py-1 pl-8 text-ui text-ink-muted transition-colors duration-(--dur-press) hover:text-ink"
          >
            and {more} more
          </a>
        ) : null}
        <div className="px-2 pt-3">
          <LinkButton href={preview} size="sm" icon={<FileDown />} className="w-full">
            Preview and export
          </LinkButton>
        </div>
      </div>
    </aside>
  );
}

/**
 * The empty project. Most findings have been written before, so the library
 * leads: both ways to add one, then six to start from by name.
 */
function FirstFinding({
  onNewFinding,
  onOpenLibrary,
}: {
  onNewFinding: () => void;
  onOpenLibrary: (start?: LibraryStart) => void;
}) {
  const library = useLibrary();
  // Shown whole once the library is here, so its count and starters never pop in.
  if (!library) return null;
  const starters = STARTERS.map((id) => library.find((e) => e.id === id)).filter(
    (e): e is LibraryEntry => !!e,
  );
  return (
    <section aria-labelledby="first-title" className="@container/table">
      <div className="px-4 pb-6">
        <h2 id="first-title" className="text-section">
          Add the first finding
        </h2>
        <p className="mt-1 max-w-[62ch] text-ui text-ink-muted">
          The library holds {library.length} written findings, each with its remediation and a CVSS
          vector. Start from one and change what differs on this engagement.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button variant="primary" icon={<BookOpen />} onClick={() => onOpenLibrary()}>
            Add from the library
          </Button>
          <Button icon={<FilePlus2 />} onClick={onNewFinding}>
            Blank finding
          </Button>
        </div>
      </div>

      <h3 className="flex h-8 items-center border-y border-line px-4 text-small font-medium text-ink-faint">
        Where most reports begin
      </h3>
      <ul aria-label="Starter findings">
        {starters.map((entry) => {
          const score = scoreVector(entry.vector);
          return (
            <li key={entry.id} className="border-b border-line">
              <button
                type="button"
                onClick={() => onOpenLibrary({ entryId: entry.id })}
                className="flex h-9 w-full items-center gap-2 px-4 text-left text-ui hover:bg-hover focus-visible:-outline-offset-2"
              >
                <span className="min-w-0 flex-1 truncate text-ink">{entry.title}</span>
                {score ? (
                  <>
                    <SeverityLabel
                      severity={score.severity}
                      className="w-[92px] shrink-0 text-ink-muted @max-[439px]/table:hidden"
                    />
                    <span className="w-[52px] shrink-0 text-right font-mono text-small text-ink-muted">
                      {formatScore(score.score)}
                    </span>
                  </>
                ) : null}
                <span className="w-[76px] shrink-0 text-right font-mono text-small text-ink-faint @max-[559px]/table:hidden">
                  {entry.cwe}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
