import {
  ArrowUpRight,
  Copy,
  Download,
  FileText,
  FileUp,
  FolderOpen,
  MoreHorizontal,
  PencilLine,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { APP_NAME } from "../../brand";
import * as db from "../../data/db";
import { download, exportProject, safeFilename } from "../../data/transfer";
import { findingRef } from "../../domain/numbering";
import { compareFindings, rate, SEVERITY_HEX } from "../../domain/severity";
import type { Project } from "../../domain/types";
import { isHexColor, onColor } from "../../pdf/palette";
import { href, navigate } from "../../state/router";
import { useConfirm } from "../../ui/Confirm";
import { SheetMark } from "../../ui/Plot";
import {
  Button,
  cx,
  Dialog,
  Field,
  IconButton,
  Menu,
  SelectButton,
  TextInput,
} from "../../ui/primitives";
import { countSeverities, SeverityMix } from "../../ui/SeverityMix";
import { toast } from "../../ui/toast";
import { SiteShell, siteButton } from "./SiteShell";
import {
  duplicateProject,
  type ProjectRow,
  relative,
  useProjectActions,
  useProjects,
} from "./shared";

const SORTS = [
  { value: "edited", label: "Last edited" },
  { value: "name", label: "Name" },
  { value: "client", label: "Client" },
] as const;
type Sort = (typeof SORTS)[number]["value"];

/** The search field shows once there are more projects than fit on a screen. */
const SEARCH_FROM = 9;

const byText = (a: string, b: string) =>
  // Empty last, then in the reader's alphabetical order.
  !a !== !b ? (a ? -1 : 1) : a.localeCompare(b, undefined, { sensitivity: "base" });

/** Every project in this browser: open one to write, or go straight to its report. */
export function Projects() {
  const { rows, reload } = useProjects();
  const actions = useProjectActions();
  const { confirm, dialog } = useConfirm();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("edited");
  const [renaming, setRenaming] = useState<Project | null>(null);

  useEffect(() => {
    document.title = `Projects - ${APP_NAME}`;
  }, []);

  const shown = useMemo(() => {
    if (!rows) return rows;
    const q = query.trim().toLowerCase();
    const found = q
      ? rows.filter(({ project }) => `${project.name} ${project.client}`.toLowerCase().includes(q))
      : [...rows];
    // The rows come newest first, which is "Last edited"; a stable sort keeps that as the tie-break.
    if (sort === "name") found.sort((a, b) => byText(a.project.name, b.project.name));
    if (sort === "client") found.sort((a, b) => byText(a.project.client, b.project.client));
    return found;
  }, [rows, query, sort]);

  const remove = ({ project, findings }: ProjectRow) =>
    confirm({
      title: "Delete this project?",
      body: `“${project.name || "Untitled project"}”, its ${findings.length} findings and all screenshots will be removed from this browser.`,
      action: "Delete project",
      onConfirm: async () => {
        await db.deleteProject(project.id);
        await reload();
        toast("Project deleted");
      },
    });

  const duplicate = async (project: Project) => {
    try {
      await duplicateProject(project);
      await reload();
      toast("Project duplicated");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not duplicate the project", "error");
    }
  };

  return (
    <SiteShell current="projects" projectCount={rows?.length ?? null} onNewProject={actions.create}>
      <section className="mx-auto max-w-[1240px] px-6 pb-24 pt-8 sm:pt-12">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-5">
          <div className="min-w-[16rem] flex-1">
            <h1 className="font-display text-[56px] italic leading-none tracking-[-0.02em] sm:text-[72px]">
              Projects
            </h1>
            <p className="mt-3 text-[14.5px] text-ink-muted">
              One project per report, stored in this browser.
            </p>
          </div>
          {/* With no projects yet, the empty state below carries these. */}
          <div className={cx("flex flex-wrap gap-2.5", rows?.length === 0 && "hidden")}>
            <button type="button" onClick={actions.create} className={siteButton("solid")}>
              <Plus aria-hidden="true" />
              New project
            </button>
            <button type="button" onClick={actions.pickFile} className={siteButton("soft")}>
              <FileUp aria-hidden="true" />
              Import project file
            </button>
          </div>
        </div>

        {rows === null ? null : rows.length === 0 ? (
          <div className="mt-10 flex flex-col items-center rounded-dialog border border-line bg-surface-1 px-6 py-16 text-center">
            <SheetMark className="size-16" />
            <h2 className="mt-4 text-[16px] font-semibold">No projects yet</h2>
            <p className="mt-1 max-w-[44ch] text-[14px] text-ink-muted">
              Start a report, or drop a project file anywhere on this page.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              <button type="button" onClick={actions.create} className={siteButton("solid")}>
                <Plus aria-hidden="true" />
                New project
              </button>
              <button type="button" onClick={actions.pickFile} className={siteButton("soft")}>
                <FileUp aria-hidden="true" />
                Import project file
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-10 flex flex-wrap items-center gap-2 border-b border-line pb-3">
              {rows.length >= SEARCH_FROM ? (
                <label className="flex h-control w-full max-w-[320px] items-center gap-2 rounded-control border border-line-strong bg-surface-1 px-2.5 text-ink-faint transition-colors duration-(--dur-press) hover:border-line-hover focus-within:outline-2 focus-within:-outline-offset-1 focus-within:outline-accent">
                  <Search aria-hidden="true" className="size-4 shrink-0" />
                  <span className="sr-only">Search projects</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search by name or client"
                    spellCheck={false}
                    autoComplete="off"
                    className="min-w-0 flex-1 bg-transparent text-ui text-ink outline-none placeholder:text-ink-faint"
                  />
                </label>
              ) : null}
              <p className="text-ui text-ink-muted">
                {rows.length} {rows.length === 1 ? "project" : "projects"}
              </p>
              <Menu
                align="end"
                width={180}
                value={sort}
                heading="Sort by"
                items={[...SORTS]}
                onSelect={setSort}
                trigger={({ toggle, ref, open }) => (
                  <SelectButton
                    ref={ref}
                    open={open}
                    onClick={toggle}
                    aria-label={`Sort by: ${SORTS.find((s) => s.value === sort)?.label}`}
                    className="ml-auto"
                    label={
                      <span>
                        <span className="text-ink-muted">Sort by:</span>{" "}
                        {SORTS.find((s) => s.value === sort)?.label}
                      </span>
                    }
                  />
                )}
              />
            </div>
            <ul aria-label="Projects" className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {shown?.map((row) => (
                <Card
                  key={row.project.id}
                  row={row}
                  onRename={() => setRenaming(row.project)}
                  onDuplicate={() => void duplicate(row.project)}
                  onDelete={() => remove(row)}
                  onExport={async () =>
                    download(
                      await exportProject(row.project),
                      `${safeFilename(row.project.name)}.findingsmith.json`,
                    )
                  }
                />
              ))}
            </ul>
            {shown?.length === 0 ? (
              <p className="py-10 text-[14px] text-ink-faint">
                No project matches “{query.trim()}”.
              </p>
            ) : null}
          </>
        )}
      </section>
      {actions.parts}
      {dialog}
      <RenameDialog project={renaming} onClose={() => setRenaming(null)} onDone={reload} />
    </SiteShell>
  );
}

/** How many finding pages show behind a cover, however many findings there are. */
const STACK = 3;

/**
 * One project as the report it will become: its cover in miniature with a
 * page behind it for each of its gravest findings, then its name, what it
 * holds and the way to its PDF.
 */
function Card({
  row: { project, findings },
  onRename,
  onDuplicate,
  onExport,
  onDelete,
}: {
  row: ProjectRow;
  onRename: () => void;
  onDuplicate: () => void;
  onExport: () => void;
  onDelete: () => void;
}) {
  const name = project.name || "Untitled project";
  const accent = isHexColor(project.accent) ? project.accent : "#036877";
  const pages = useMemo(() => [...findings].sort(compareFindings).slice(0, STACK), [findings]);
  return (
    <li className="group relative flex flex-col overflow-hidden rounded-dialog border border-line bg-surface-1 transition-[border-color,box-shadow] duration-(--dur-press) hover:border-line-hover hover:shadow-page">
      <div
        aria-hidden="true"
        data-pages={pages.length}
        className="relative h-[164px] overflow-hidden bg-surface-2"
      >
        {[...pages].reverse().map((finding, i) => {
          const depth = pages.length - i;
          const severity = rate(finding).severity;
          return (
            <div
              key={finding.id}
              className="stack-page sheet absolute left-7 top-7 h-[240px] overflow-hidden bg-sheet shadow-page"
              style={{ "--k": depth, right: 28 + pages.length * 10 } as CSSProperties}
            >
              <span
                className="absolute inset-x-0 top-0 h-[3px]"
                style={{ background: SEVERITY_HEX[severity] }}
              />
              <p className="flex items-center justify-end gap-1.5 pr-2.5 pt-3 font-mono text-[7px] font-bold leading-none text-sheet-muted">
                {severity}
                <span style={{ color: SEVERITY_HEX[severity] }}>
                  {findingRef(project.idPrefix, finding.number)}
                </span>
              </p>
              <div className="ml-auto mt-3 w-2/5 space-y-[5px] pr-2.5">
                {[100, 82, 94, 60].map((width) => (
                  <span
                    key={width}
                    className="ml-auto block h-[3px] rounded-full bg-sheet-rule"
                    style={{ width: `${width}%` }}
                  />
                ))}
              </div>
            </div>
          );
        })}
        <div
          className="stack-cover sheet absolute left-7 top-7 h-[240px] overflow-hidden bg-sheet shadow-page"
          style={{ right: 28 + pages.length * 10 }}
        >
          {/* The cover in miniature: a white head, then the block of colour with the title. */}
          <div className="flex h-[22px] items-center justify-between px-4">
            <span className="h-[3px] w-10 rounded-full bg-sheet-rule" />
            <span className="h-[7px] w-9 rounded-[2px] border" style={{ borderColor: accent }} />
          </div>
          <div className="h-full px-4 pt-7" style={{ background: accent, color: onColor(accent) }}>
            <p className="font-report text-[6.5px] font-bold uppercase leading-none tracking-[1.4px] opacity-80">
              Penetration test report
            </p>
            <p className="mt-2 line-clamp-2 font-report text-[15px] font-extrabold leading-[1.15]">
              {name}
            </p>
            {project.client ? (
              <p className="mt-1.5 truncate font-report text-[8.5px] opacity-85">
                {project.client}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <a
          href={href({ name: "project", projectId: project.id, view: "overview" })}
          className="flex items-start gap-1.5 rounded-sm text-[16px] font-semibold leading-snug tracking-[-0.01em] text-ink after:absolute after:inset-0 after:rounded-dialog"
        >
          <span className="line-clamp-2">{name}</span>
          <ArrowUpRight className="mt-[3px] size-4 shrink-0 -translate-x-1 text-ink-faint opacity-0 transition-[opacity,translate] duration-(--dur-short) ease-(--ease-out) group-hover:translate-x-0 group-hover:opacity-100 group-focus-within:translate-x-0 group-focus-within:opacity-100" />
        </a>
        <p className="mt-0.5 truncate text-[13px] text-ink-faint">
          {project.client ? `${project.client} · ` : ""}
          {findings.length === 0
            ? "No findings yet"
            : `${findings.length} finding${findings.length === 1 ? "" : "s"}`}
          {" · edited "}
          <time dateTime={project.updatedAt}>{relative(project.updatedAt)}</time>
        </p>
        <div className="mt-4 min-h-9 flex-1">
          {findings.length === 0 ? (
            <span className="text-[13px] text-ink-faint">
              Open it to add the first from the library.
            </span>
          ) : (
            <SeverityMix counts={countSeverities(findings)} />
          )}
        </div>
        <div className="relative z-[1] mt-4 flex items-center justify-between gap-2">
          <a
            href={href({ name: "project", projectId: project.id, view: "report" })}
            aria-label={`Report for ${name}`}
            className="btn btn-raised flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-line-strong bg-surface-1 px-2.5 text-[13px] text-ink hover:border-line-hover [&_svg]:size-4"
          >
            <FileText />
            Report
          </a>
          <Menu
            align="end"
            width={190}
            items={[
              { value: "open", label: "Open", icon: <FolderOpen /> },
              { value: "rename", label: "Rename", icon: <PencilLine /> },
              { value: "duplicate", label: "Duplicate", icon: <Copy /> },
              { value: "export", label: "Export file", icon: <Download /> },
              { value: "delete", label: "Delete", icon: <Trash2 />, danger: true },
            ]}
            onSelect={(v) =>
              ({
                open: () => navigate({ name: "project", projectId: project.id, view: "overview" }),
                rename: onRename,
                duplicate: onDuplicate,
                export: onExport,
                delete: onDelete,
              })[v]()
            }
            trigger={({ toggle, ref, open }) => (
              <IconButton
                ref={ref}
                label={`Actions for ${name}`}
                aria-expanded={open}
                onClick={toggle}
              >
                <MoreHorizontal />
              </IconButton>
            )}
          />
        </div>
      </div>
    </li>
  );
}

function RenameDialog({
  project,
  onClose,
  onDone,
}: {
  project: Project | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [name, setName] = useState("");
  useEffect(() => {
    if (project) setName(project.name);
  }, [project]);
  const save = async () => {
    if (!project) return;
    await db.putProject({
      ...project,
      name: name.trim() || "Untitled project",
      updatedAt: new Date().toISOString(),
    });
    onClose();
    onDone();
  };
  return (
    <Dialog
      open={!!project}
      onClose={onClose}
      width={440}
      title="Rename project"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save}>
            Rename
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field label="Project name">
          {(id) => (
            <TextInput
              id={id}
              data-autofocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onFocus={(e) => e.target.select()}
            />
          )}
        </Field>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
