import {
  BookOpen,
  CircleAlert,
  Copy,
  Download,
  FileCheck,
  FileDown,
  FilePlus2,
  ListOrdered,
  MoreHorizontal,
  PencilLine,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LibraryEntry } from "../../data/libraryEntry";
import { download, exportProject, safeFilename } from "../../data/transfer";
import { listInWords } from "../../domain/completeness";
import { formatScore, scoreVector } from "../../domain/cvss";
import { compareFindings, rate } from "../../domain/severity";
import { type Finding, type Project, SEVERITIES } from "../../domain/types";
import { href } from "../../state/router";
import {
  Button,
  cx,
  IconButton,
  Kbd,
  LinkButton,
  Menu,
  SEVERITY_CLASS,
  SeverityLabel,
  StatusLabel,
} from "../../ui/primitives";
import { countSeverities, type SeverityCounts } from "../../ui/SeverityMix";
import { Tooltip } from "../../ui/Tooltip";
import { toast } from "../../ui/toast";
import { Title } from "../doc/DocParts";
import type { LibraryStart } from "../library/LibraryDialog";
import { relative } from "../projects/shared";
import { followCheck } from "../report/checks";
import { SHORTCUTS } from "./shortcuts";
import type { Readiness } from "./useReadiness";

/** The findings most engagements open with, offered by name on an empty project. */
const STARTERS = ["sqli", "xss-stored", "idor", "csrf", "no-lockout", "security-headers"];

/** How many open checks the overview lists before it points to the preview for the rest. */
const CHECKS_SHOWN = 6;

/**
 * A project's overview: where the report stands and what is next. Its
 * findings at a glance, or, before there are any, the library most of them
 * can start from; and beside them what the report still needs.
 */
export function ProjectHome({
  project,
  findings,
  refs,
  readiness,
  onChange,
  onDelete,
  onDuplicate,
  onRenumber,
  onNewFinding,
  onOpenLibrary,
}: {
  project: Project;
  findings: Finding[];
  refs: Map<string, string>;
  readiness: Readiness | null;
  onChange: (patch: Partial<Project>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onRenumber: () => void;
  onNewFinding: () => void;
  onOpenLibrary: (start?: LibraryStart) => void;
}) {
  const ordered = useMemo(() => [...findings].sort(compareFindings), [findings]);
  const counts = useMemo(() => countSeverities(findings), [findings]);
  const head = useRef<HTMLDivElement>(null);
  const meta = [
    project.client,
    period(project.startDate, project.endDate),
    `edited ${relative(project.updatedAt)}`,
  ].filter(Boolean);

  return (
    // Sized by its own width, not the screen's: beside the sidebar a tablet is as narrow as a phone.
    <div className="@container mx-auto w-full max-w-[1288px] px-4 pb-16 pt-8 sm:px-8">
      <div ref={head} className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Title
            value={project.name}
            onChange={(name) => onChange({ name })}
            placeholder="Untitled project"
          />
          <p className="mt-1 text-ui text-ink-muted">{meta.join(" · ")}</p>
        </div>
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
              download(
                await exportProject(project),
                `${safeFilename(project.name)}.findingsmith.json`,
              );
              toast("Project exported");
            }
          }}
        />
      </div>

      <div className="mt-8 grid items-start gap-x-10 gap-y-8 @[1100px]:grid-cols-[minmax(0,1fr)_288px]">
        <div className="min-w-0 max-w-table">
          {findings.length === 0 ? (
            <FirstFinding onNewFinding={onNewFinding} onOpenLibrary={onOpenLibrary} />
          ) : (
            <>
              <SeverityCountsRow counts={counts} total={findings.length} />
              <FindingsTable
                projectId={project.id}
                findings={ordered}
                refs={refs}
                gaps={readiness?.gaps ?? null}
                onNewFinding={onNewFinding}
                onOpenLibrary={onOpenLibrary}
              />
            </>
          )}
        </div>
        <ReportPanel projectId={project.id} readiness={readiness} />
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

/** The five counts as figures over their names, and one bar of them in proportion. */
function SeverityCountsRow({ counts, total }: { counts: SeverityCounts; total: number }) {
  return (
    <section aria-label="Severity">
      <ul className="grid grid-cols-5 gap-x-2 @[480px]:gap-x-4" aria-label="Findings by severity">
        {SEVERITIES.map((s) => (
          <li key={s} className="min-w-0">
            <p
              className={cx(
                "text-[22px] font-semibold leading-7 tabular-nums",
                counts[s] === 0 ? "text-ink-faint" : "text-ink",
              )}
            >
              {counts[s]}
            </p>
            <p
              className={cx(
                "flex items-center gap-1.5 text-small",
                counts[s] === 0 ? "text-ink-faint" : "text-ink-muted",
              )}
            >
              <span
                aria-hidden="true"
                className={cx(
                  "hidden size-2 shrink-0 rounded-full @[480px]:block",
                  SEVERITY_CLASS[s].dot,
                  counts[s] === 0 && "opacity-40",
                )}
              />
              <span className="truncate">{s}</span>
            </p>
          </li>
        ))}
      </ul>
      <div aria-hidden="true" className="mt-3 flex h-1.5 gap-0.5 overflow-hidden rounded-full">
        {SEVERITIES.filter((s) => counts[s] > 0).map((s) => (
          <span
            key={s}
            className={SEVERITY_CLASS[s].dot}
            style={{ width: `${(counts[s] / total) * 100}%` }}
          />
        ))}
      </div>
    </section>
  );
}

function FindingsTable({
  projectId,
  findings,
  refs,
  gaps,
  onNewFinding,
  onOpenLibrary,
}: {
  projectId: string;
  findings: Finding[];
  refs: Map<string, string>;
  gaps: ReadonlyMap<string, string[]> | null;
  onNewFinding: () => void;
  onOpenLibrary: (start?: LibraryStart) => void;
}) {
  return (
    <section aria-labelledby="findings-title" className="@container/table mt-10">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="findings-title" className="mr-auto text-ui font-semibold">
          Findings{" "}
          <span className="font-normal tabular-nums text-ink-faint">{findings.length}</span>
        </h2>
        <Button size="sm" variant="primary" icon={<BookOpen />} onClick={() => onOpenLibrary()}>
          Add from the library
        </Button>
        <Button size="sm" icon={<FilePlus2 />} onClick={onNewFinding}>
          Blank finding
        </Button>
      </div>
      <table className="mt-3 w-full table-fixed border-separate border-spacing-0 text-ui">
        <thead className="sticky top-0 z-[1] bg-surface-1">
          <tr className="text-left text-small text-ink-faint [&>th]:h-8 [&>th]:border-b [&>th]:border-line [&>th]:font-medium">
            <th scope="col" className="w-[68px] pl-2 @max-[440px]/table:hidden">
              ID
            </th>
            <th scope="col" className="pl-2">
              Title
            </th>
            <th scope="col" className="w-[92px] pl-2">
              Severity
            </th>
            <th scope="col" className="w-14 pr-3 text-right @max-[600px]/table:hidden">
              CVSS
            </th>
            <th scope="col" className="w-[136px] pl-2 @max-[720px]/table:hidden">
              Status
            </th>
            <th scope="col" className="w-8">
              <span className="sr-only">Ready</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {findings.map((f) => {
            const r = rate(f);
            const needs = gaps?.get(f.id);
            return (
              <tr
                key={f.id}
                className="relative transition-colors duration-(--dur-press) hover:bg-hover [&>td]:h-9 [&>td]:border-b [&>td]:border-line"
              >
                <td className="pl-2 font-mono text-small text-ink-faint @max-[440px]/table:hidden">
                  {refs.get(f.id)}
                </td>
                <td className="pl-2">
                  {/* The title keeps its width; the first affected asset gets what is left. */}
                  <span className="flex min-w-0 items-baseline gap-3">
                    <a
                      href={href({ name: "finding", projectId, findingId: f.id })}
                      className={cx(
                        "max-w-full shrink-0 truncate outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent",
                        f.title ? "text-ink" : "text-ink-muted",
                      )}
                    >
                      {f.title || "Untitled finding"}
                    </a>
                    {f.assets.length > 0 ? (
                      <span className="min-w-0 truncate font-mono text-small text-ink-faint @max-[600px]/table:hidden">
                        <span className="sr-only">Affected: </span>
                        {f.assets[0]}
                        {f.assets.length > 1 ? ` +${f.assets.length - 1}` : ""}
                      </span>
                    ) : null}
                  </span>
                </td>
                <td className="pl-2 text-ink-muted">
                  <SeverityLabel severity={r.severity} />
                </td>
                <td className="pr-3 text-right font-mono text-small text-ink-muted @max-[600px]/table:hidden">
                  {r.cvss ? formatScore(r.cvss.score) : ""}
                </td>
                <td className="pl-2 @max-[720px]/table:hidden">
                  <StatusLabel status={f.status} className="align-middle" />
                </td>
                <td className="text-center">
                  <ReadyMark gaps={needs} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** A finding's readiness at a glance: a tick, or a hollow ring that says what it needs. */
function ReadyMark({ gaps }: { gaps: string[] | undefined }) {
  if (!gaps) return null;
  // Above the row's link, so the tooltip shows; a click still lands on the row.
  return gaps.length > 0 ? (
    <Tooltip
      label={`Needs ${listInWords(gaps)}`}
      className="relative z-[1] inline-flex align-middle"
    >
      <span
        role="img"
        aria-label={`Needs ${listInWords(gaps)}`}
        className="flex size-4 items-center justify-center before:size-2 before:rounded-full before:border-[1.5px] before:border-ink-faint"
      />
    </Tooltip>
  ) : (
    <Tooltip label="Ready for the report" className="relative z-[1] inline-flex align-middle">
      <FileCheck role="img" aria-label="Ready for the report" className="size-4 text-ok" />
    </Tooltip>
  );
}

/** What the report still needs before it is sent, each line a link to where it is fixed. */
function ReportPanel({ projectId, readiness }: { projectId: string; readiness: Readiness | null }) {
  const open = readiness?.checks.filter((c) => !c.ok) ?? [];
  const more = open.length - CHECKS_SHOWN;
  const preview = href({ name: "project", projectId, view: "report" });
  return (
    <section
      aria-labelledby="report-title"
      className="rounded-card border border-line p-4 @[1100px]:sticky @[1100px]:top-6"
    >
      <h2 id="report-title" className="text-ui font-semibold">
        Report
      </h2>
      {readiness === null ? (
        <p className="mt-1 text-ui text-ink-faint">Checking the report</p>
      ) : open.length === 0 ? (
        <p className="mt-1 flex items-center gap-1.5 text-ui text-ok">
          <FileCheck aria-hidden="true" className="size-4 shrink-0" />
          Ready to send
        </p>
      ) : (
        <>
          <p className="mt-0.5 text-ui text-ink-muted">{open.length} to review before sending</p>
          <ul className="-mx-2 mt-2">
            {open.slice(0, CHECKS_SHOWN).map((c) => (
              <li key={c.id}>
                <a
                  href={c.link ?? preview}
                  onClick={() => followCheck(c)}
                  className="flex gap-2 rounded-control px-2 py-1 text-ui text-ink transition-colors duration-(--dur-press) hover:bg-hover"
                >
                  <CircleAlert className="mt-0.5 size-4 shrink-0 text-warn" />
                  <span className="min-w-0">{c.label}</span>
                </a>
              </li>
            ))}
          </ul>
          {more > 0 ? (
            <a href={preview} className="mt-1 block text-ui text-ink-muted hover:text-ink">
              and {more} more
            </a>
          ) : null}
        </>
      )}
      <LinkButton href={preview} size="sm" icon={<FileDown />} className="mt-4 w-full">
        Preview and export
      </LinkButton>
    </section>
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
    <section aria-labelledby="first-title">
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
        <Kbd className="mr-2 @max-[560px]:hidden">{SHORTCUTS.library.keys}</Kbd>
        <Button icon={<FilePlus2 />} onClick={onNewFinding}>
          Blank finding
        </Button>
      </div>

      <h3 className="mt-10 text-small font-medium text-ink-faint">Where most reports begin</h3>
      <ul className="mt-2 border-t border-line" aria-label="Starter findings">
        {starters.map((entry) => {
          const score = scoreVector(entry.vector);
          return (
            <li key={entry.id} className="border-b border-line">
              <button
                type="button"
                onClick={() => onOpenLibrary({ entryId: entry.id })}
                className="flex h-9 w-full items-center gap-3 px-2 text-left text-ui transition-colors duration-(--dur-press) hover:bg-hover"
              >
                <span className="min-w-0 flex-1 truncate text-ink">{entry.title}</span>
                {score ? (
                  <>
                    <SeverityLabel
                      severity={score.severity}
                      className="w-[84px] shrink-0 text-ink-muted @max-[440px]:hidden"
                    />
                    <span className="w-8 shrink-0 text-right font-mono text-small text-ink-muted">
                      {formatScore(score.score)}
                    </span>
                  </>
                ) : null}
                <span className="w-[68px] shrink-0 text-right font-mono text-small text-ink-faint @max-[560px]:hidden">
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

/** The library's entries, loaded apart from the project; null until they arrive. */
function useLibrary(): LibraryEntry[] | null {
  const [entries, setEntries] = useState<LibraryEntry[] | null>(null);
  useEffect(() => {
    let live = true;
    void import("../../data/library").then((m) => {
      if (live) setEntries(m.LIBRARY);
    });
    return () => {
      live = false;
    };
  }, []);
  return entries;
}
