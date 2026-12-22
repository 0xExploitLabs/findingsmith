import { ChevronDown, ChevronUp, LoaderCircle } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { APP_NAME } from "../../brand";
import * as db from "../../data/db";
import { listInWords } from "../../domain/completeness";
import { findingRef } from "../../domain/numbering";
import { compareFindings } from "../../domain/severity";
import type { Finding } from "../../domain/types";
import { headingLines } from "../../markdown/sections";
import { showWhole, useAgents } from "../../state/agents";
import { requestFocus } from "../../state/focus";
import { href, navigate, type Route } from "../../state/router";
import { useWorkspace } from "../../state/useWorkspace";
import { useConfirm } from "../../ui/Confirm";
import { toggleRail, useRail } from "../../ui/Rail";
import { toast } from "../../ui/toast";
import { useEvent } from "../../ui/useEvent";
import { FindingEditor } from "../finding/FindingEditor";
import { findingFrom, type LibraryItem } from "../library/items";
import { LibraryDialog, type LibraryStart } from "../library/LibraryDialog";
import { downloadProject, duplicateProject, plural } from "../projects/shared";
import { ReportView } from "../report/ReportView";
import { ProjectHome } from "./ProjectHome";
import { ProjectPage } from "./ProjectPage";
import { QuickSwitcher, SWITCHER_ICONS, type SwitcherAction } from "./QuickSwitcher";
import { SaveState } from "./SaveState";
import { Sidebar } from "./Sidebar";
import { SHORTCUTS, type Shortcut } from "./shortcuts";
import { type Shell, ShellContext } from "./TopBar";
import { useReadiness } from "./useReadiness";

// Saving to the library compares with its entries, which load on first use.
const SaveToLibrary = lazy(() =>
  import("../library/SaveToLibrary").then((m) => ({ default: m.SaveToLibrary })),
);

const SIDEBAR_KEY = "debrief-sidebar";

/** Keeps the array it was last given while the new one holds the same entries, for memoised children. */
function useStable<T>(next: T[], same: (a: T, b: T) => boolean): T[] {
  const kept = useRef(next);
  const before = kept.current;
  if (before.length !== next.length || next.some((v, i) => !same(v, before[i] as T))) {
    kept.current = next;
  }
  return kept.current;
}

export function Workspace({ route }: { route: Extract<Route, { projectId: string }> }) {
  const ws = useWorkspace(route.projectId);
  // The library, when open: on everything, in one category or at one entry.
  const [library, setLibrary] = useState<LibraryStart | null>(null);
  // The finding being saved to the library, while its dialog is open.
  const [saving, setSaving] = useState<Finding | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  // A section of the report's text to scroll to; `n` asks again for the same one.
  const [reveal, setReveal] = useState<{ title: string; n: number } | null>(null);
  const { confirm, dialog } = useConfirm();
  const { project, findings } = ws;

  // What the lists show of a finding. Typing a write-up changes none of it, so
  // the same array is handed on and the sidebar is left alone.
  const listed = useStable(
    findings,
    (f, b) =>
      b !== undefined &&
      b.id === f.id &&
      b.title === f.title &&
      b.cvss === f.cvss &&
      b.manualSeverity === f.manualSeverity &&
      b.override === f.override &&
      b.status === f.status &&
      b.number === f.number &&
      b.order === f.order,
  );
  const sequence = useMemo(() => [...listed].sort(compareFindings), [listed]);

  const idPrefix = project?.idPrefix ?? "";
  const refs = useMemo(
    () => new Map(listed.map((f) => [f.id, findingRef(idPrefix, f.number)])),
    [listed, idPrefix],
  );

  // The report's outline, read as it is typed; the same array while its headings stay.
  const body = project?.body ?? "";
  const outline = useMemo(() => headingLines(body).map((h) => h.title), [body]);
  const sections = useStable(outline, (a, b) => a === b);

  const readiness = useReadiness(project, findings, refs);

  // On a wide screen the sidebar folds to a rail; the choice is kept.
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toggleSidebar = useCallback(() => {
    setCollapsed((was) => {
      try {
        localStorage.setItem(SIDEBAR_KEY, was ? "0" : "1");
      } catch {
        // Storage blocked: the choice still holds for this visit.
      }
      return !was;
    });
  }, []);

  const finding =
    route.name === "finding" ? findings.find((f) => f.id === route.findingId) : undefined;
  const at = finding ? sequence.findIndex((f) => f.id === finding.id) : -1;
  const previous = at > 0 ? sequence[at - 1] : undefined;
  const next = at >= 0 ? sequence[at + 1] : undefined;
  const onDetails = route.name === "project" && route.view === "details";

  useEffect(() => {
    if (ws.status === "ready" && route.name === "finding" && !finding) {
      navigate({ name: "project", projectId: route.projectId, view: "overview" }, true);
    }
  }, [ws.status, route, finding]);

  // Following an agent: to the finding it works on, once that has been read here.
  // It takes the place of the last one, so Back leads to where the tester was.
  const { agents, place } = useAgents();
  const followTo =
    ws.status === "ready" && place && place.kind !== "project"
      ? findings.find((f) => f.id === place.findingId)?.id
      : undefined;
  useEffect(() => {
    if (followTo) {
      navigate({ name: "finding", projectId: route.projectId, findingId: followTo }, true);
    }
  }, [followTo, route.projectId]);
  /** An agent has just added the finding on screen. */
  const isAdded = agents.some(
    ({ doing }) => doing?.kind === "finding" && doing.findingId === finding?.id,
  );

  // Going anywhere puts the drawer away, and leaving report details forgets the section asked for.
  const here = href(route);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the address changes
  useEffect(() => {
    setNavOpen(false);
    if (!onDetails) setReveal(null);
  }, [here]);

  // The drawer belongs to a narrow window: widened, the sidebar is back in the page.
  useEffect(() => {
    if (!navOpen) return;
    const wide = window.matchMedia("(min-width: 768px)");
    const onChange = () => wide.matches && setNavOpen(false);
    wide.addEventListener("change", onChange);
    return () => wide.removeEventListener("change", onChange);
  }, [navOpen]);

  useEffect(() => {
    document.title = project ? `${project.name || "Untitled project"} - ${APP_NAME}` : APP_NAME;
  }, [project]);

  const open = useCallback(
    (f: Finding) => navigate({ name: "finding", projectId: route.projectId, findingId: f.id }),
    [route.projectId],
  );

  const addBlank = useEvent(async () => {
    const added = await ws.addFinding();
    if (added) open(added);
  });
  const openLibrary = useCallback(() => setLibrary({}), []);
  const openSwitcher = useCallback(() => setSwitcherOpen(true), []);
  const openNav = useCallback(() => setNavOpen(true), []);
  const closeNav = useCallback(() => setNavOpen(false), []);
  const openSection = useEvent((title: string) => {
    if (!onDetails) navigate({ name: "project", projectId: route.projectId, view: "details" });
    setReveal((r) => ({ title, n: (r?.n ?? 0) + 1 }));
  });
  const addFromLibrary = async (items: LibraryItem[]) => {
    setLibrary(null);
    const added = await ws.addFindings(items.map(findingFrom));
    const [first] = added;
    if (!first) return;
    open(first);
    toast(added.length === 1 ? `Added “${first.title}”` : `Added ${added.length} findings`);
  };
  const titles = useMemo(
    () => new Set(listed.map((f) => f.title.trim().toLowerCase()).filter(Boolean)),
    [listed],
  );

  useEffect(() => {
    const bindings: [Shortcut, (() => void) | null][] = [
      [SHORTCUTS.search, () => setSwitcherOpen(true)],
      [SHORTCUTS.sidebar, toggleSidebar],
      [SHORTCUTS.rail, toggleRail],
      [SHORTCUTS.newFinding, () => void addBlank()],
      [SHORTCUTS.library, () => setLibrary({})],
      [SHORTCUTS.previous, previous ? () => open(previous) : null],
      [SHORTCUTS.next, next ? () => open(next) : null],
    ];
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && navOpen && !e.defaultPrevented) setNavOpen(false);
      for (const [shortcut, run] of bindings) {
        if (run && shortcut.matches(e)) {
          e.preventDefault();
          run();
          return;
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const saveState = ws.saveState;
  const retrySave = ws.retrySave;
  const projectName = project?.name ?? "";
  const shell = useMemo<Shell>(
    () => ({
      projectId: route.projectId,
      projectName,
      navOpen,
      openNav,
      saveState: <SaveState state={saveState} onRetry={retrySave} compact />,
    }),
    [route.projectId, projectName, navOpen, openNav, saveState, retrySave],
  );

  // The overview opens whole: which columns it has depends on what the findings
  // lack, so it waits for the first pass over them instead of redrawing after it.
  const overview = route.name === "project" && route.view === "overview";
  if (ws.status === "loading" || (overview && project && !readiness)) {
    return (
      <div className="flex h-full items-center justify-center">
        <LoaderCircle className="size-5 animate-spin text-accent" />
      </div>
    );
  }
  if (ws.status === "failed") {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-[15px] font-medium">This project could not be opened.</p>
        <p className="max-w-[60ch] text-ui text-ink-muted [overflow-wrap:anywhere]">{ws.problem}</p>
        <a href={href({ name: "projects" })} className="text-ui text-accent hover:underline">
          Back to projects
        </a>
      </div>
    );
  }
  if (ws.status === "missing" || !project) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
        <p className="text-[15px] font-medium">This project does not exist {db.place.within}.</p>
        <a href={href({ name: "projects" })} className="text-ui text-accent hover:underline">
          Back to projects
        </a>
      </div>
    );
  }

  const deleteProject = () =>
    confirm({
      title: "Delete this project?",
      body: `“${project.name || "Untitled project"}”, its ${plural(findings.length, "finding")} and all screenshots will be removed from ${db.place.name}. Export it first if you may need it again.`,
      action: "Delete project",
      onConfirm: async () => {
        // Nothing is left waiting to be written: a late save would bring the project back.
        await ws.flush();
        await db.deleteProject(project.id);
        navigate({ name: "projects" }, true);
        toast("Project deleted");
      },
    });

  /**
   * Deletes findings after asking, one or many the same way. The others keep
   * their IDs, and one Undo puts every deleted finding back in its place.
   */
  const deleteFindings = (ids: string[], then?: () => void) => {
    const one = ids.length === 1 ? findings.find((f) => f.id === ids[0]) : undefined;
    const names = ids.map((id) => refs.get(id) ?? "").filter(Boolean);
    const listed =
      names.length > 4
        ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`
        : listInWords(names);
    confirm({
      title: one ? "Delete this finding?" : `Delete ${ids.length} findings?`,
      body: one
        ? `“${one.title || "Untitled finding"}” will be removed from the project.`
        : `${listed} will be removed from the project. The other findings keep their IDs.`,
      action: one ? "Delete finding" : `Delete ${ids.length} findings`,
      onConfirm: async () => {
        await ws.removeFindings(ids);
        then?.();
      },
    });
  };

  const renumberFindings = () =>
    confirm({
      title: "Renumber findings?",
      body: "Every finding gets a new ID, from 1 up in severity order. IDs already sent to the client will no longer match.",
      action: "Renumber",
      onConfirm: () => {
        ws.renumberFindings();
        toast("Findings renumbered");
      },
    });

  const exportToFile = async () => {
    await ws.flush();
    await downloadProject(project);
  };

  const copyProject = async () => {
    await ws.flush();
    try {
      const copy = await duplicateProject(project);
      navigate({ name: "project", projectId: copy.id, view: "overview" });
      toast("Project duplicated");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not duplicate the project", "error");
    }
  };

  return (
    <ShellContext.Provider value={shell}>
      <div className="flex h-full bg-surface-1">
        <Sidebar
          projectId={project.id}
          projectName={project.name}
          client={project.client}
          findings={listed}
          refs={refs}
          gaps={readiness?.gaps ?? null}
          sections={sections}
          issues={readiness?.issues ?? null}
          route={route}
          onNewFinding={addBlank}
          onOpenLibrary={openLibrary}
          onReorder={ws.reorder}
          onOpenSwitcher={openSwitcher}
          onOpenSection={openSection}
          saveState={ws.saveState}
          onRetrySave={ws.retrySave}
          open={navOpen}
          onClose={closeNav}
          collapsed={collapsed}
          onToggle={toggleSidebar}
        />
        {navOpen ? (
          <button
            type="button"
            aria-label="Close project menu"
            tabIndex={-1}
            onClick={() => setNavOpen(false)}
            className="fixed inset-0 z-30 cursor-default animate-scrim bg-scrim md:hidden"
          />
        ) : null}
        <main
          inert={navOpen}
          data-agent-set={isAdded ? "" : undefined}
          className="flex min-w-0 flex-1"
        >
          {route.name === "project" && route.view === "report" ? (
            <ReportView
              project={project}
              findings={findings}
              refs={refs}
              onChange={ws.updateProject}
            />
          ) : finding ? (
            <FindingEditor
              finding={finding}
              reference={refs.get(finding.id) ?? ""}
              onChange={(patch) => {
                showWhole(finding.id);
                ws.updateFinding(finding.id, patch);
              }}
              onSaveToLibrary={() => setSaving(finding)}
              onPreview={() => {
                requestFocus(`report:${route.projectId}`, { anchor: `f-${finding.id}` });
                navigate({ name: "project", projectId: route.projectId, view: "report" });
              }}
              onPrevious={previous ? () => open(previous) : undefined}
              onNext={next ? () => open(next) : undefined}
              onDuplicate={async () => {
                const { id: _id, createdAt: _c, updatedAt: _u, order: _o, ...rest } = finding;
                const copy = await ws.addFinding({
                  ...rest,
                  title: `${finding.title} (copy)`.trim(),
                });
                if (!copy) return;
                open(copy);
                toast("Finding duplicated");
              }}
              onDelete={() =>
                deleteFindings([finding.id], () =>
                  navigate({ name: "project", projectId: project.id, view: "overview" }, true),
                )
              }
            />
          ) : onDetails ? (
            <ProjectPage project={project} onChange={ws.updateProject} reveal={reveal} />
          ) : readiness ? (
            <ProjectHome
              project={project}
              findings={findings}
              refs={refs}
              readiness={readiness}
              onChange={ws.updateProject}
              onRenumber={renumberFindings}
              onNewFinding={addBlank}
              onOpenLibrary={(start) => setLibrary(start ?? {})}
              onDuplicate={() => void copyProject()}
              onExport={() => void exportToFile()}
              onDelete={deleteProject}
              onDeleteFindings={deleteFindings}
            />
          ) : null}
        </main>
        {switcherOpen ? (
          <Palette
            projectId={project.id}
            findings={findings}
            refs={refs}
            sections={sections}
            collapsed={collapsed}
            previous={previous}
            next={next}
            onClose={() => setSwitcherOpen(false)}
            onOpenFinding={open}
            onOpenSection={openSection}
            onNewFinding={() => void addBlank()}
            onOpenLibrary={openLibrary}
            onToggleSidebar={toggleSidebar}
          />
        ) : null}
        {library !== null ? (
          <LibraryDialog
            start={library}
            inReport={titles}
            onClose={() => setLibrary(null)}
            onAdd={(items) => void addFromLibrary(items)}
            onBlank={() => {
              setLibrary(null);
              void addBlank();
            }}
          />
        ) : null}
        <Suspense fallback={null}>
          {saving ? (
            <SaveToLibrary
              finding={saving}
              onClose={() => setSaving(null)}
              onSaved={(entry) => {
                setSaving(null);
                toast(`Saved “${entry.title}” to the library`, "ok", {
                  label: "Open library",
                  run: () => setLibrary({ source: "Mine", entryId: entry.id }),
                });
              }}
            />
          ) : null}
        </Suspense>
        {dialog}
      </div>
    </ShellContext.Provider>
  );
}

/** The search palette with this project's commands, each beside its shortcut. */
function Palette({
  projectId,
  findings,
  refs,
  sections,
  collapsed,
  previous,
  next,
  onClose,
  onOpenFinding,
  onOpenSection,
  onNewFinding,
  onOpenLibrary,
  onToggleSidebar,
}: {
  projectId: string;
  findings: Finding[];
  refs: Map<string, string>;
  sections: string[];
  collapsed: boolean;
  previous: Finding | undefined;
  next: Finding | undefined;
  onClose: () => void;
  onOpenFinding: (f: Finding) => void;
  onOpenSection: (title: string) => void;
  onNewFinding: () => void;
  onOpenLibrary: () => void;
  onToggleSidebar: () => void;
}) {
  const rail = useRail();
  const actions: SwitcherAction[] = [
    {
      id: "new",
      label: "New blank finding",
      icon: SWITCHER_ICONS.newFinding,
      shortcut: SHORTCUTS.newFinding.keys,
      run: onNewFinding,
    },
    {
      id: "library",
      label: "Add a finding from the library",
      icon: SWITCHER_ICONS.library,
      shortcut: SHORTCUTS.library.keys,
      run: onOpenLibrary,
    },
    ...(previous
      ? [
          {
            id: "previous",
            label: "Previous finding",
            icon: <ChevronUp />,
            shortcut: SHORTCUTS.previous.keys,
            run: () => onOpenFinding(previous),
          },
        ]
      : []),
    ...(next
      ? [
          {
            id: "next",
            label: "Next finding",
            icon: <ChevronDown />,
            shortcut: SHORTCUTS.next.keys,
            run: () => onOpenFinding(next),
          },
        ]
      : []),
    {
      id: "overview",
      label: "Overview",
      icon: SWITCHER_ICONS.project,
      run: () => navigate({ name: "project", projectId, view: "overview" }),
    },
    {
      id: "details",
      label: "Report details: summary, scope and dates",
      icon: SWITCHER_ICONS.details,
      run: () => navigate({ name: "project", projectId, view: "details" }),
    },
    {
      id: "export",
      label: "Preview and export the PDF",
      icon: SWITCHER_ICONS.export,
      run: () => navigate({ name: "project", projectId, view: "report" }),
    },
    {
      id: "sidebar",
      label: collapsed ? "Unfold the sidebar" : "Fold the sidebar",
      icon: SWITCHER_ICONS.sidebar,
      shortcut: SHORTCUTS.sidebar.keys,
      run: onToggleSidebar,
    },
    ...(rail.present
      ? [
          {
            id: "rail",
            label: rail.open ? "Hide the side panel" : "Show the side panel",
            icon: SWITCHER_ICONS.rail,
            shortcut: SHORTCUTS.rail.keys,
            run: rail.toggle,
          },
        ]
      : []),
    {
      id: "projects",
      label: "All projects",
      icon: SWITCHER_ICONS.projects,
      run: () => navigate({ name: "projects" }),
    },
  ];
  return (
    <QuickSwitcher
      open
      onClose={onClose}
      findings={findings}
      refs={refs}
      sections={sections}
      onOpenFinding={onOpenFinding}
      onOpenSection={onOpenSection}
      actions={actions}
    />
  );
}
