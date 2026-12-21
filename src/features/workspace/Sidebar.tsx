import {
  ArrowDownWideNarrow,
  BookOpen,
  ChevronLeft,
  FileDown,
  FilePlus2,
  FileText,
  LayoutDashboard,
  ListTree,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  X,
} from "lucide-react";
import { memo, type ReactNode, useMemo, useState } from "react";
import { listInWords } from "../../domain/completeness";
import { compareFindings, rate } from "../../domain/severity";
import { type Finding, SEVERITIES, type Severity } from "../../domain/types";
import { href, navigate, type Route } from "../../state/router";
import type { SaveState as SaveStateValue } from "../../state/useWorkspace";
import {
  Badge,
  Button,
  cx,
  IconButton,
  Kbd,
  Menu,
  SEVERITY_CLASS,
  SeverityLabel,
  STATUS_ICON,
} from "../../ui/primitives";
import { countSeverities } from "../../ui/SeverityMix";
import { ThemeToggle } from "../../ui/ThemeToggle";
import { Tooltip, useTooltip } from "../../ui/Tooltip";
import { SaveState } from "./SaveState";
import { SHORTCUTS } from "./shortcuts";

type SortMode = "severity" | "id" | "manual";

interface Props {
  projectId: string;
  projectName: string;
  client: string;
  findings: Finding[];
  refs: Map<string, string>;
  /** What each finding still needs; null until it has been worked out. */
  gaps: ReadonlyMap<string, string[]> | null;
  /** The `##` sections of the report's text, in order. */
  sections: string[];
  /** Checks the preview screen asks to review; null until worked out. */
  issues: number | null;
  route: Route;
  onNewFinding: () => void;
  onOpenLibrary: () => void;
  onReorder: (ids: string[]) => void;
  onOpenSwitcher: () => void;
  onOpenSection: (title: string) => void;
  saveState: SaveStateValue;
  onRetrySave: () => void;
  /** On a narrow screen the sidebar is a drawer; this is whether it is out. */
  open: boolean;
  onClose: () => void;
  /** On a wide screen it folds down to a rail of icons. */
  collapsed: boolean;
  onToggle: () => void;
}

const ADD_ITEMS = [
  {
    value: "library" as const,
    label: "From the library",
    icon: <BookOpen />,
    detail: SHORTCUTS.library.keys,
  },
  {
    value: "blank" as const,
    label: "Blank finding",
    icon: <FilePlus2 />,
    detail: SHORTCUTS.newFinding.keys,
  },
];

const SORTS: { value: SortMode; label: string; hint?: string }[] = [
  { value: "severity", label: "By severity" },
  { value: "id", label: "By ID" },
  { value: "manual", label: "Manual order", hint: "Drag findings to reorder" },
];

/**
 * The project's sidebar: the report's shape from top to bottom, the way its
 * contents page reads. Flush with the window, it folds to a rail of icons on
 * a wide screen and is a drawer on a narrow one. It re-renders only when what
 * it lists changes, never while a write-up is being typed.
 */
export const Sidebar = memo(function Sidebar(props: Props) {
  const { open, collapsed } = props;
  return (
    <aside
      id="project-nav"
      aria-label="Project"
      data-collapsed={collapsed || undefined}
      className={cx(
        "flex shrink-0 flex-col border-r border-line bg-bg",
        collapsed ? "md:w-sidebar-folded" : "md:w-sidebar",
        // Narrow: a drawer over the page, always at its full width.
        "max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:w-[min(300px,calc(100vw-3rem))] max-md:shadow-float max-md:transition-[translate,visibility] max-md:duration-(--dur-menu) max-md:ease-(--ease-enter)",
        !open && "max-md:invisible max-md:-translate-x-full",
      )}
    >
      {collapsed ? (
        <div className="flex min-h-0 flex-1 flex-col max-md:hidden">
          <Folded {...props} />
        </div>
      ) : null}
      <div className={cx("flex min-h-0 flex-1 flex-col", collapsed && "md:hidden")}>
        <Panel {...props} />
      </div>
    </aside>
  );
});

function Panel(props: Props) {
  const {
    projectId,
    projectName,
    client,
    sections,
    issues,
    route,
    onOpenLibrary,
    onOpenSwitcher,
    onOpenSection,
    saveState,
    onRetrySave,
    onClose,
    onToggle,
  } = props;
  const view = route.name === "project" ? route.view : null;
  return (
    <>
      <div className="flex h-topbar shrink-0 items-center gap-1 pl-2 pr-2">
        <a
          href={href({ name: "projects" })}
          className="flex h-control-sm items-center gap-0.5 rounded-control pl-1 pr-2 text-ui text-ink-muted transition-colors duration-(--dur-press) hover:bg-hover hover:text-ink"
        >
          <ChevronLeft className="size-4" />
          Projects
        </a>
        <div className="flex-1" />
        <IconButton
          label="Fold sidebar"
          shortcut={SHORTCUTS.sidebar.keys}
          onClick={onToggle}
          aria-expanded="true"
          aria-controls="project-nav"
          className="max-md:hidden"
        >
          <PanelLeftClose />
        </IconButton>
        <IconButton label="Close project menu" onClick={onClose} className="md:hidden">
          <X />
        </IconButton>
      </div>

      <div className="px-4 pb-3">
        <p className="line-clamp-2 text-ui font-semibold text-ink">
          {projectName || "Untitled project"}
        </p>
        {client ? <p className="truncate text-small text-ink-muted">{client}</p> : null}
      </div>

      <div className="px-3">
        <button
          type="button"
          onClick={onOpenSwitcher}
          aria-keyshortcuts="Control+K Meta+K"
          className="flex h-control-sm w-full items-center gap-2 rounded-control border border-line bg-surface-1 pl-2 pr-1 text-ui text-ink-faint transition-colors duration-(--dur-press) hover:border-line-hover hover:text-ink-muted"
        >
          <Search className="size-3.5" />
          <span className="flex-1 text-left">Search</span>
          <Kbd>{SHORTCUTS.search.keys}</Kbd>
        </button>
      </div>

      <nav aria-label="Report" className="mt-3 flex shrink-0 flex-col">
        <NavItem
          href={href({ name: "project", projectId, view: "overview" })}
          current={view === "overview"}
          icon={<LayoutDashboard />}
        >
          Overview
        </NavItem>
        <GroupLabel>Report</GroupLabel>
        <NavItem
          href={href({ name: "project", projectId, view: "details" })}
          current={view === "details"}
          icon={<FileText />}
        >
          Report details
        </NavItem>
        {sections.length > 0 ? (
          <ul aria-label="Report sections">
            {sections.map((title, i) => (
              // Two sections may share a title; their place tells them apart.
              // biome-ignore lint/suspicious/noArrayIndexKey: the outline is its order
              <li key={`${i}-${title}`}>
                <a
                  href={href({ name: "project", projectId, view: "details" })}
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenSection(title);
                  }}
                  className="flex h-row items-center truncate pl-10 pr-3 text-ui text-ink-muted transition-colors duration-(--dur-press) hover:bg-hover hover:text-ink"
                >
                  <span className="truncate">{title}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </nav>

      <Findings {...props} />

      <nav aria-label="Library and export" className="shrink-0 border-t border-line py-1.5">
        <button
          type="button"
          onClick={onOpenLibrary}
          aria-keyshortcuts="Control+Alt+L"
          className={cx(ITEM, "w-full text-ink-muted hover:bg-hover hover:text-ink")}
        >
          <BookOpen />
          <span className="flex-1 text-left">Library</span>
          <span aria-hidden="true">
            <Kbd className="opacity-0 transition-opacity group-hover/item:opacity-100">
              {SHORTCUTS.library.keys}
            </Kbd>
          </span>
        </button>
        <NavItem
          href={href({ name: "project", projectId, view: "report" })}
          current={view === "report"}
          icon={<FileDown />}
          end={
            issues ? (
              <Badge tone="warn" className="ml-auto">
                <span className="sr-only">Checks to review: </span>
                {issues}
              </Badge>
            ) : null
          }
        >
          Preview and export
        </NavItem>
      </nav>

      <div className="flex h-11 shrink-0 items-center gap-2 border-t border-line pl-4 pr-2">
        <SaveState state={saveState} onRetry={onRetrySave} />
        <div className="flex-1" />
        <ThemeToggle />
      </div>
    </>
  );
}

const ITEM =
  "group/item relative flex h-row items-center gap-2 px-4 text-ui transition-colors duration-(--dur-press) [&>svg]:size-4 [&>svg]:shrink-0";

/** The mark of the current place: the surface colour and a 2px accent bar at the window edge. */
const CURRENT =
  "bg-surface-1 font-medium text-ink before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-accent";

function NavItem({
  href: to,
  current,
  icon,
  end,
  children,
}: {
  href: string;
  current: boolean;
  icon: ReactNode;
  end?: ReactNode;
  children: ReactNode;
}) {
  return (
    <a
      href={to}
      aria-current={current ? "page" : undefined}
      className={cx(
        ITEM,
        current ? CURRENT : "text-ink-muted hover:bg-hover hover:text-ink",
        current && "[&>svg]:text-ink",
      )}
    >
      {icon}
      <span className="truncate">{children}</span>
      {end}
    </a>
  );
}

function GroupLabel({ children }: { children: ReactNode }) {
  return (
    <h2 className="mt-3 flex h-row items-center pl-4 text-small font-medium text-ink-faint">
      {children}
    </h2>
  );
}

function Findings({
  projectId,
  findings,
  refs,
  gaps,
  route,
  onNewFinding,
  onOpenLibrary,
  onReorder,
}: Props) {
  const [sort, setSort] = useState<SortMode>("severity");
  const [filter, setFilter] = useState<Severity | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const ordered = useMemo(() => {
    const list = [...findings];
    if (sort === "severity") list.sort(compareFindings);
    else if (sort === "manual") list.sort((a, b) => a.order - b.order);
    else list.sort((a, b) => a.number - b.number);
    return list;
  }, [findings, sort]);
  const counts = useMemo(() => countSeverities(findings), [findings]);
  // A filter on a severity that no longer has findings lets go of the list.
  const active = filter && counts[filter] > 0 ? filter : null;
  const shown = active ? ordered.filter((f) => rate(f).severity === active) : ordered;

  const activeFinding = route.name === "finding" ? route.findingId : null;
  const canDrag = sort === "manual" && !active;

  const drop = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const ids = ordered.map((f) => f.id).filter((id) => id !== dragId);
    const at = ids.indexOf(targetId);
    const from = ordered.findIndex((f) => f.id === dragId);
    const to = ordered.findIndex((f) => f.id === targetId);
    ids.splice(from < to ? at + 1 : at, 0, dragId);
    onReorder(ids);
  };

  return (
    <section aria-labelledby="sidebar-findings" className="flex min-h-0 flex-1 flex-col">
      <div className="mt-3 flex h-row shrink-0 items-center gap-1 pl-4 pr-2">
        <h2 id="sidebar-findings" className="text-small font-medium text-ink-faint">
          Findings
        </h2>
        <span className="text-small tabular-nums text-ink-faint">{findings.length}</span>
        <div className="flex-1" />
        <Menu
          align="end"
          width={200}
          value={sort}
          heading="Sort"
          items={SORTS}
          onSelect={setSort}
          trigger={({ toggle, ref, open }) => (
            <IconButton
              ref={ref}
              label="Sort findings"
              onClick={toggle}
              aria-expanded={open}
              className="size-6"
            >
              <ArrowDownWideNarrow />
            </IconButton>
          )}
        />
        <Menu
          align="end"
          width={230}
          items={ADD_ITEMS}
          onSelect={(v) => (v === "blank" ? onNewFinding() : onOpenLibrary())}
          trigger={({ toggle, ref, open }) => (
            <IconButton
              ref={ref}
              label="Add finding"
              onClick={toggle}
              aria-expanded={open}
              className="size-6"
            >
              <Plus />
            </IconButton>
          )}
        />
      </div>

      {findings.length > 0 ? (
        <fieldset className="mx-3 mb-1 mt-1 flex h-6 shrink-0 overflow-hidden rounded-control border border-line">
          <legend className="sr-only">Show one severity</legend>
          {SEVERITIES.map((s) => (
            <Tooltip key={s} label={s} className="flex flex-1">
              <button
                type="button"
                aria-pressed={active === s}
                aria-label={`${s}: ${counts[s]}`}
                disabled={counts[s] === 0}
                onClick={() => setFilter(active === s ? null : s)}
                className={cx(
                  "flex flex-1 items-center justify-center gap-1 border-l border-line text-small tabular-nums transition-colors duration-(--dur-press) first:border-l-0",
                  active === s
                    ? "bg-surface-1 text-ink"
                    : "text-ink-muted enabled:hover:bg-hover enabled:hover:text-ink",
                  counts[s] === 0 && "text-ink-faint",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cx(
                    "size-1.5 rounded-full",
                    SEVERITY_CLASS[s].dot,
                    counts[s] === 0 && "opacity-40",
                  )}
                />
                {counts[s]}
              </button>
            </Tooltip>
          ))}
        </fieldset>
      ) : null}

      {findings.length === 0 ? (
        <div className="px-4 pt-1">
          <p className="text-ui text-ink-muted">No findings yet</p>
          <div className="mt-2 flex flex-col items-start gap-1">
            <Button size="sm" variant="ghost" icon={<BookOpen />} onClick={onOpenLibrary}>
              From the library
            </Button>
            <Button size="sm" variant="ghost" icon={<FilePlus2 />} onClick={onNewFinding}>
              Blank finding
            </Button>
          </div>
        </div>
      ) : (
        <ul aria-label="Findings" className="min-h-0 flex-1 overflow-y-auto pb-2">
          {shown.map((f) => (
            <FindingRow
              key={f.id}
              projectId={projectId}
              finding={f}
              reference={refs.get(f.id) ?? ""}
              gaps={gaps?.get(f.id)}
              active={activeFinding === f.id}
              draggable={canDrag}
              dragging={dragId === f.id}
              over={overId === f.id && dragId !== f.id}
              onDragStart={() => setDragId(f.id)}
              onDragOver={() => dragId && setOverId(f.id)}
              onDragLeave={() => setOverId((o) => (o === f.id ? null : o))}
              onDrop={() => {
                drop(f.id);
                setDragId(null);
                setOverId(null);
              }}
              onDragEnd={() => {
                setDragId(null);
                setOverId(null);
              }}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function FindingRow({
  projectId,
  finding: f,
  reference,
  gaps,
  active,
  draggable,
  dragging,
  over,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}: {
  projectId: string;
  finding: Finding;
  reference: string;
  gaps: string[] | undefined;
  active: boolean;
  draggable: boolean;
  dragging: boolean;
  over: boolean;
  onDragStart: () => void;
  onDragOver: () => void;
  onDragLeave: () => void;
  onDrop: () => void;
  onDragEnd: () => void;
}) {
  const severity = rate(f).severity;
  const StatusIcon = STATUS_ICON[f.status];
  const needs = gaps && gaps.length > 0 ? listInWords(gaps) : null;
  return (
    <li
      draggable={draggable}
      onDragStart={(e) => {
        onDragStart();
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => {
        e.preventDefault();
        onDragOver();
      }}
      onDragLeave={onDragLeave}
      onDrop={(e) => {
        e.preventDefault();
        onDrop();
      }}
      onDragEnd={onDragEnd}
      className={cx(
        "relative",
        draggable && "cursor-grab",
        dragging && "opacity-40",
        over && "after:absolute after:inset-x-3 after:-top-px after:h-0.5 after:bg-accent",
      )}
    >
      <a
        href={href({ name: "finding", projectId, findingId: f.id })}
        aria-current={active ? "page" : undefined}
        className={cx(
          ITEM,
          "gap-2",
          active ? CURRENT : "text-ink hover:bg-hover",
          active && "font-normal",
        )}
      >
        <SeverityLabel severity={severity} bare />
        <span className="shrink-0 font-mono text-small text-ink-faint">{reference}</span>
        {/* Relative, so the clipped title also clips its sr-only words: a long one would scroll the list sideways. */}
        <span className={cx("relative min-w-0 flex-1 truncate", !f.title && "text-ink-muted")}>
          {f.title || "Untitled finding"}
          {/* In words, what the dot and the icons show. */}
          <span className="sr-only">
            {[
              ", ",
              severity,
              f.status !== "Open" ? `, ${f.status}` : "",
              needs ? `, needs ${needs}` : "",
            ].join("")}
          </span>
        </span>
        {f.status !== "Open" ? (
          <Tooltip label={f.status}>
            <StatusIcon aria-hidden="true" className="size-3.5 text-ink-faint" />
          </Tooltip>
        ) : null}
        {needs ? (
          <Tooltip label={`Needs ${needs}`}>
            <span
              aria-hidden="true"
              className="flex size-3.5 items-center justify-center before:size-1.5 before:rounded-full before:border before:border-ink-faint"
            />
          </Tooltip>
        ) : null}
      </a>
    </li>
  );
}

/** The folded sidebar: the same places as icons, each named by a tooltip. */
function Folded({
  projectId,
  findings,
  refs,
  issues,
  route,
  onNewFinding,
  onOpenLibrary,
  onOpenSwitcher,
  saveState,
  onRetrySave,
  onToggle,
}: Props) {
  const ordered = useMemo(() => [...findings].sort(compareFindings), [findings]);
  const view = route.name === "project" ? route.view : null;
  const items = ordered.length
    ? ordered.map((f) => ({
        value: f.id,
        label: (
          <>
            <span className="mr-1 font-mono text-small text-ink-faint">{refs.get(f.id)}</span>{" "}
            {f.title || "Untitled finding"}
          </>
        ),
        icon: <SeverityLabel severity={rate(f).severity} bare />,
      }))
    : ADD_ITEMS;
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center gap-1 py-2">
      <IconButton
        label="Unfold sidebar"
        shortcut={SHORTCUTS.sidebar.keys}
        tooltipSide="right"
        onClick={onToggle}
        aria-expanded="false"
        aria-controls="project-nav"
      >
        <PanelLeftOpen />
      </IconButton>
      <IconButton
        label="Search"
        shortcut={SHORTCUTS.search.keys}
        tooltipSide="right"
        onClick={onOpenSwitcher}
      >
        <Search />
      </IconButton>
      <span aria-hidden="true" className="my-1 h-px w-5 bg-line" />
      <FoldedLink
        href={href({ name: "project", projectId, view: "overview" })}
        label="Overview"
        current={view === "overview"}
      >
        <LayoutDashboard />
      </FoldedLink>
      <FoldedLink
        href={href({ name: "project", projectId, view: "details" })}
        label="Report details"
        current={view === "details"}
      >
        <FileText />
      </FoldedLink>
      <Menu
        width={320}
        heading={ordered.length ? `${ordered.length} findings` : "No findings yet"}
        items={items}
        onSelect={(v) => {
          if (v === "blank") onNewFinding();
          else if (v === "library") onOpenLibrary();
          else navigate({ name: "finding", projectId, findingId: v });
        }}
        trigger={({ toggle, ref, open }) => (
          <IconButton
            ref={ref}
            label="Findings"
            tooltipSide="right"
            onClick={toggle}
            aria-expanded={open}
            aria-haspopup="menu"
            className={cx(route.name === "finding" && "bg-surface-1 text-ink")}
          >
            <ListTree />
          </IconButton>
        )}
      />
      <div className="flex-1" />
      <IconButton
        label="Library"
        shortcut={SHORTCUTS.library.keys}
        tooltipSide="right"
        onClick={onOpenLibrary}
      >
        <BookOpen />
      </IconButton>
      <FoldedLink
        href={href({ name: "project", projectId, view: "report" })}
        label={issues ? `Preview and export, ${issues} to review` : "Preview and export"}
        current={view === "report"}
        dot={!!issues}
      >
        <FileDown />
      </FoldedLink>
      <span aria-hidden="true" className="my-1 h-px w-5 bg-line" />
      <SaveState state={saveState} onRetry={onRetrySave} compact />
      <ThemeToggle />
    </div>
  );
}

function FoldedLink({
  href: to,
  label,
  current,
  dot,
  children,
}: {
  href: string;
  label: string;
  current: boolean;
  dot?: boolean;
  children: ReactNode;
}) {
  const { anchor, tooltip } = useTooltip<HTMLAnchorElement>(label, { side: "right" });
  return (
    <a
      {...anchor}
      href={to}
      aria-label={label}
      aria-current={current ? "page" : undefined}
      className={cx(
        "relative flex size-control-sm items-center justify-center rounded-control transition-colors duration-(--dur-press) [&>svg]:size-4",
        current ? "bg-surface-1 text-ink" : "text-ink-muted hover:bg-hover hover:text-ink",
      )}
    >
      {children}
      {dot ? (
        <span
          aria-hidden="true"
          className="absolute right-1 top-1 size-1.5 rounded-full bg-warn ring-2 ring-bg"
        />
      ) : null}
      {tooltip}
    </a>
  );
}
