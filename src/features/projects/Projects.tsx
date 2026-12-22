import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  FileDown,
  FileUp,
  FolderOpen,
  MoreHorizontal,
  PencilLine,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { APP_NAME } from "../../brand";
import * as db from "../../data/db";
import { type Project, SEVERITIES } from "../../domain/types";
import { useAgents } from "../../state/agents";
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
  SEVERITY_CLASS,
  TextInput,
} from "../../ui/primitives";
import { countSeverities } from "../../ui/SeverityMix";
import { toast } from "../../ui/toast";
import { AgentSetup } from "../agent-setup/AgentSetup";
import { SiteShell } from "./SiteShell";
import {
  downloadProject,
  duplicateProject,
  type ProjectRow,
  plural,
  relative,
  useProjectActions,
  useProjects,
} from "./shared";
import { siteButton } from "./site";
import { useOpenChecks } from "./useOpenChecks";

type SortKey = "name" | "client" | "edited";
type Direction = "ascending" | "descending";

/** The way each column sorts when it is first picked: text from A, dates from the newest. */
const FIRST: Record<SortKey, Direction> = {
  name: "ascending",
  client: "ascending",
  edited: "descending",
};

/** The search field shows once there are more projects than fit on a screen. */
const SEARCH_FROM = 9;

/** In the reader's alphabetical order either way, with the empty ones always last. */
function byText(a: string, b: string, direction: Direction): number {
  if (!a !== !b) return a ? -1 : 1;
  const order = a.localeCompare(b, undefined, { sensitivity: "base" });
  return direction === "ascending" ? order : -order;
}

/**
 * Every project stored here, one to a row: a tester with many engagements
 * finds one by its name, its client, how much it holds, what it still needs
 * and when it was last touched, and each of those is a column to run an eye
 * down or sort by.
 */
export function Projects() {
  const { rows, reload } = useProjects();
  const { agents } = useAgents();
  const open = useOpenChecks(rows);
  const actions = useProjectActions();
  const { confirm, dialog } = useConfirm();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; direction: Direction }>({
    key: "edited",
    direction: "descending",
  });
  const [renaming, setRenaming] = useState<Project | null>(null);

  useEffect(() => {
    document.title = `Projects - ${APP_NAME}`;
  }, []);

  const shown = useMemo(() => {
    if (!rows) return [];
    const q = query.trim().toLowerCase();
    const found = q
      ? rows.filter(({ project }) => `${project.name} ${project.client}`.toLowerCase().includes(q))
      : [...rows];
    // The rows come newest first; a stable sort keeps that as the tie-break.
    const { key, direction } = sort;
    if (key === "edited") return direction === "descending" ? found : found.reverse();
    return found.sort((a, b) => byText(a.project[key], b.project[key], direction));
  }, [rows, query, sort]);

  const sortBy = (key: SortKey) =>
    setSort((s) =>
      s.key === key
        ? { key, direction: s.direction === "ascending" ? "descending" : "ascending" }
        : { key, direction: FIRST[key] },
    );

  const remove = ({ project, findings }: ProjectRow) =>
    confirm({
      title: "Delete this project?",
      body: `“${project.name || "Untitled project"}”, its ${plural(findings.length, "finding")} and all screenshots will be removed from ${db.place.name}.`,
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

  const heading = (key: SortKey, label: string, className?: string) => (
    <th
      scope="col"
      aria-sort={sort.key === key ? sort.direction : undefined}
      className={cx("p-0", className)}
    >
      <button
        type="button"
        onClick={() => sortBy(key)}
        className={cx(
          "flex h-9 w-full items-center gap-1 px-4 text-left transition-colors duration-(--dur-press) hover:text-ink focus-visible:-outline-offset-2",
          sort.key === key && "text-ink",
        )}
      >
        {label}
        {sort.key === key ? (
          sort.direction === "ascending" ? (
            <ArrowUp aria-hidden="true" className="size-3.5" />
          ) : (
            <ArrowDown aria-hidden="true" className="size-3.5" />
          )
        ) : null}
      </button>
    </th>
  );

  return (
    <SiteShell current="projects" projectCount={rows?.length ?? null} onNewProject={actions.create}>
      <section className="mx-auto max-w-[1240px] px-6 pb-24 pt-8 sm:pt-10">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-5">
          <div className="min-w-[16rem] flex-1">
            <h1 className="font-display text-[48px] italic leading-none tracking-[-0.02em] sm:text-[56px]">
              Projects
            </h1>
            <p className="mt-2 text-[14.5px] text-ink-muted">
              One project per report, stored {db.place.within}.
            </p>
          </div>
          {/* With no projects yet, the empty state below carries these; until the list has loaded, neither shows. */}
          <div className={cx("flex flex-wrap gap-2.5", !rows?.length && "hidden")}>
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
          <div className="mt-8 flex flex-col items-center rounded-dialog border border-line bg-surface-1 px-6 py-16 text-center">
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
          <div className="mt-8 overflow-hidden rounded-dialog border border-line bg-surface-1">
            {rows.length >= SEARCH_FROM ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-2.5">
                <label className="flex h-control min-w-[200px] max-w-[320px] flex-1 items-center gap-2 rounded-control border border-line-strong bg-surface-1 px-2.5 text-ink-faint transition-colors duration-(--dur-press) hover:border-line-hover focus-within:outline-2 focus-within:-outline-offset-1 focus-within:outline-accent">
                  <Search aria-hidden="true" className="size-4 shrink-0" />
                  <span className="sr-only">Search projects</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Name or client"
                    spellCheck={false}
                    autoComplete="off"
                    className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink-faint sm:text-ui"
                  />
                </label>
                <p aria-live="polite" className="ml-auto whitespace-nowrap text-ui text-ink-muted">
                  {query.trim() ? `${shown.length} of ${rows.length}` : `${rows.length} projects`}
                </p>
              </div>
            ) : null}
            <table
              aria-label="Projects"
              className="w-full table-fixed border-collapse text-[13.5px]"
            >
              <thead>
                <tr className="border-b border-line text-left text-small font-medium text-ink-faint [&>th]:font-medium">
                  {heading("name", "Name")}
                  {heading("client", "Client", "w-[21%] max-md:hidden")}
                  <th scope="col" className="w-[88px] px-4 max-sm:hidden lg:w-[296px]">
                    Findings
                  </th>
                  <th scope="col" className="w-[136px] px-4 max-xl:hidden">
                    Before sending
                  </th>
                  {heading("edited", "Edited", "w-[128px] max-sm:hidden")}
                  <td className="w-12" />
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <Row
                    key={row.project.id}
                    row={row}
                    agents={agents
                      .filter((a) => a.last.projectId === row.project.id)
                      .map((a) => a.name)}
                    open={open.get(row.project.id)}
                    onRename={() => setRenaming(row.project)}
                    onDuplicate={() => void duplicate(row.project)}
                    onDelete={() => remove(row)}
                    onExport={() => void downloadProject(row.project)}
                  />
                ))}
              </tbody>
            </table>
            {shown.length === 0 ? (
              <p className="px-4 py-10 text-center text-[14px] text-ink-muted">
                No project matches “{query.trim()}”.
              </p>
            ) : null}
          </div>
        )}
        {rows ? <AgentSetup className="mt-6" /> : null}
      </section>
      {actions.parts}
      {dialog}
      <RenameDialog project={renaming} onClose={() => setRenaming(null)} onDone={reload} />
    </SiteShell>
  );
}

/**
 * One project on one line, the whole of it a link into the project. On a
 * phone the columns fold into a second line under the name.
 */
function Row({
  row: { project, findings },
  agents,
  open,
  onRename,
  onDuplicate,
  onExport,
  onDelete,
}: {
  row: ProjectRow;
  /** The names of the AI agents that work in it. */
  agents: string[];
  /** Checks still open on its report; undefined until they have been counted. */
  open: number | undefined;
  onRename: () => void;
  onDuplicate: () => void;
  onExport: () => void;
  onDelete: () => void;
}) {
  const name = project.name || "Untitled project";
  const counts = useMemo(() => countSeverities(findings), [findings]);
  const edited = <time dateTime={project.updatedAt}>{relative(project.updatedAt)}</time>;
  return (
    <tr className="relative border-b border-line last:border-b-0 hover:bg-hover [&>td]:h-12">
      <td className="px-4 max-sm:py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <a
            href={href({ name: "project", projectId: project.id, view: "overview" })}
            className="block min-w-0 truncate font-medium text-ink outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent"
          >
            {name}
          </a>
          {agents.length > 0 ? (
            <span className="flex min-w-0 shrink-[2] items-center gap-1.5 text-small text-ink-muted">
              <span aria-hidden="true" className="h-3 w-0.5 shrink-0 rounded-full bg-accent" />
              <span className="sr-only">Works here: </span>
              <span className="truncate">{[...new Set(agents)].join(", ")}</span>
            </span>
          ) : null}
        </div>
        <p className="truncate text-small text-ink-muted sm:hidden">
          {project.client ? `${project.client} · ` : ""}
          {plural(findings.length, "finding")} · {edited}
        </p>
        {project.client ? (
          <p className="truncate text-small text-ink-muted max-sm:hidden md:hidden">
            {project.client}
          </p>
        ) : null}
      </td>
      <td className="truncate px-4 text-ink-muted max-md:hidden">{project.client}</td>
      <td className="px-4 max-sm:hidden">
        <span className="flex items-center gap-3">
          <span
            className={cx(
              "w-6 shrink-0 tabular-nums",
              findings.length ? "text-ink" : "text-ink-faint",
            )}
          >
            {findings.length}
          </span>
          {/* Each severity that is present, most severe first: its dot, its count and its initial, never the colour alone. */}
          <span className="flex min-w-0 items-center gap-2.5 overflow-hidden text-small text-ink-muted max-lg:hidden">
            {SEVERITIES.filter((s) => counts[s] > 0).map((s) => (
              <span key={s} title={`${counts[s]} ${s}`} className="flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className={cx("size-2 rounded-full", SEVERITY_CLASS[s].dot)}
                />
                <span className="tabular-nums">{counts[s]}</span>
                <span aria-hidden="true" className="text-ink-faint">
                  {s[0]}
                </span>
                <span className="sr-only">{s}</span>
              </span>
            ))}
          </span>
        </span>
      </td>
      <td className="truncate px-4 text-ink-muted max-xl:hidden">
        {open ? `${open} to review` : null}
      </td>
      <td className="truncate px-4 text-ink-muted max-sm:hidden">{edited}</td>
      <td className="pr-2 text-right">
        <Menu
          align="end"
          width={200}
          items={[
            { value: "open", label: "Open", icon: <FolderOpen /> },
            { value: "preview", label: "Preview and export", icon: <FileDown /> },
            { value: "rename", label: "Rename", icon: <PencilLine /> },
            { value: "duplicate", label: "Duplicate", icon: <Copy /> },
            { value: "export", label: "Export project file", icon: <Download /> },
            { value: "delete", label: "Delete", icon: <Trash2 />, danger: true },
          ]}
          onSelect={(v) =>
            ({
              open: () => navigate({ name: "project", projectId: project.id, view: "overview" }),
              preview: () => navigate({ name: "project", projectId: project.id, view: "report" }),
              rename: onRename,
              duplicate: onDuplicate,
              export: onExport,
              delete: onDelete,
            })[v]()
          }
          trigger={({ toggle, ref, open: shown }) => (
            <IconButton
              ref={ref}
              label={`Actions for ${name}`}
              aria-expanded={shown}
              onClick={toggle}
              className="relative z-[1]"
            >
              <MoreHorizontal />
            </IconButton>
          )}
        />
      </td>
    </tr>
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
    const renamed = await db.renameProject(project.id, name.trim() || "Untitled project");
    if (!renamed) toast(db.PROJECT_GONE, "error");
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
