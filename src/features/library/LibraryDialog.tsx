import { Check, Download, MoreHorizontal, Plus, Search, Upload, X } from "lucide-react";
import { type KeyboardEvent, useMemo, useRef, useState } from "react";
import { APP_NAME } from "../../brand";
import { LIBRARY, LIBRARY_KINDS, type LibraryCategory } from "../../data/library";
import {
  type CustomEntry,
  copyBuiltIn,
  copyCustom,
  createCustomEntry,
  libraryFile,
} from "../../data/myLibrary";
import { download } from "../../data/transfer";
import { formatScore } from "../../domain/cvss";
import { SEVERITIES } from "../../domain/types";
import {
  Badge,
  Button,
  cx,
  Dialog,
  EmptyState,
  IconButton,
  Menu,
  SEVERITY_CLASS,
  SelectButton,
} from "../../ui/primitives";
import { TabPanel, Tabs } from "../../ui/Tabs";
import { toast } from "../../ui/toast";
import { EntryForm, entryProblem } from "./EntryForm";
import { EntryPreview } from "./EntryPreview";
import {
  builtInItem,
  bySeverity,
  customItem,
  type Filters,
  filterItems,
  hasFilters,
  kindCounts,
  type LibraryItem,
  NO_FILTERS,
  SOURCES,
  type Source,
} from "./items";
import { useMyLibrary } from "./useMyLibrary";

/** Where the library opens: at one entry, in one category or source, or on everything. */
export interface LibraryStart {
  entryId?: string;
  category?: LibraryCategory;
  source?: Source;
}

const BUILT_IN = LIBRARY.map(builtInItem);
const ALL_FILTERS: Filters = { query: "", kind: "All", ...NO_FILTERS };

/**
 * The library: the place to add findings to a project and to keep entries of
 * your own. Search, a tab per kind of test and filters narrow the list; the
 * highlighted entry is previewed beside it, and ticked entries are added at once.
 */
export function LibraryDialog({
  start,
  inReport,
  onClose,
  onAdd,
  onBlank,
}: {
  start: LibraryStart;
  /** Titles of the findings already in the project, in lower case. */
  inReport: Set<string>;
  onClose: () => void;
  onAdd: (items: LibraryItem[]) => void;
  onBlank: () => void;
}) {
  const mine = useMyLibrary();
  const [filters, setFilters] = useState<Filters>({
    ...ALL_FILTERS,
    category: start.category ?? "Any",
    source: start.source ?? "All",
  });
  const [highlightId, setHighlightId] = useState<string | null>(start.entryId ?? null);
  const [ticked, setTicked] = useState<string[]>([]);
  // A phone shows one step at a time: the list, then the entry.
  const [reading, setReading] = useState(!!start.entryId);
  const [editing, setEditing] = useState<{ draft: CustomEntry; isNew: boolean } | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const items = useMemo(
    () => [...(mine.entries ?? []).map(customItem), ...BUILT_IN],
    [mine.entries],
  );
  const results = useMemo(() => filterItems(items, filters), [items, filters]);
  const counts = useMemo(() => kindCounts(items, filters), [items, filters]);
  const categories = useMemo(() => {
    const present = new Set(
      filterItems(items, { ...filters, query: "", category: "Any" }).map((i) => i.category),
    );
    return [...new Set([...present, filters.category])].filter(
      (c): c is LibraryCategory => c !== "" && c !== "Any",
    );
  }, [items, filters]);
  const highlighted = results.find((i) => i.id === highlightId) ?? results[0] ?? null;
  const tickedItems = ticked
    .map((id) => items.find((i) => i.id === id))
    .filter((i) => i !== undefined);
  const ownCount = mine.entries?.length ?? 0;

  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));
  const clearFilters = () => set(NO_FILTERS);

  const scrollTo = (id: string, block: ScrollLogicalPosition = "nearest") =>
    requestAnimationFrame(() =>
      list.current?.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block }),
    );

  const move = (to: "next" | "previous" | "first" | "last") => {
    if (results.length === 0) return;
    const at = highlighted ? results.indexOf(highlighted) : -1;
    const index =
      to === "first"
        ? 0
        : to === "last"
          ? results.length - 1
          : Math.min(results.length - 1, Math.max(0, at + (to === "next" ? 1 : -1)));
    const next = results[index];
    if (!next) return;
    setHighlightId(next.id);
    scrollTo(next.id);
  };

  const toggle = (id: string) =>
    setTicked((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));

  const add = () => {
    if (tickedItems.length > 0) onAdd(bySeverity(tickedItems));
    else if (highlighted) onAdd([highlighted]);
  };

  /** Brings an entry of your own into view and highlights it. */
  const reveal = (entry: CustomEntry) => {
    const visible = filterItems([customItem(entry)], filters).length > 0;
    if (!visible) setFilters({ ...ALL_FILTERS, source: "Mine" });
    setHighlightId(entry.id);
    setReading(true);
    scrollTo(entry.id, "center");
  };

  const duplicate = async (item: LibraryItem) => {
    const copy = item.source === "builtin" ? copyBuiltIn(item.entry) : copyCustom(item.entry);
    const saved = await mine.save(copy);
    reveal(saved);
    setEditing({ draft: saved, isNew: false });
  };

  const remove = async (entry: CustomEntry) => {
    await mine.remove(entry.id);
    setTicked((t) => t.filter((id) => id !== entry.id));
    toast(`Deleted “${entry.title || "Untitled entry"}”`, "ok", {
      label: "Undo",
      run: () => void mine.save(entry),
    });
  };

  const saveDraft = async () => {
    if (!editing || entryProblem(editing.draft)) return;
    const saved = await mine.save(editing.draft);
    setEditing(null);
    reveal(saved);
  };

  const importFile = async (file: File) => {
    try {
      const { added, updated } = await mine.importFile(await file.text());
      const parts = [
        added > 0 ? `${added} new` : "",
        updated > 0 ? `${updated} updated` : "",
      ].filter(Boolean);
      toast(parts.length > 0 ? `Imported ${parts.join(", ")}` : "Nothing new to import");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not import the library", "error");
    }
  };

  const exportFile = () => {
    if (!mine.entries?.length) {
      toast("There are no entries of your own to export yet", "error");
      return;
    }
    download(libraryFile(mine.entries), `${APP_NAME.toLowerCase()}-library.json`);
  };

  const newEntry = () => {
    setEditing({
      draft: createCustomEntry({ kind: filters.kind === "All" ? "Web" : filters.kind }),
      isNew: true,
    });
    setReading(true);
  };

  /** The keys of the list, also taken by the search field so typing never stops. */
  const onListKey = (e: KeyboardEvent, fromSearch: boolean) => {
    const to =
      e.key === "ArrowDown"
        ? "next"
        : e.key === "ArrowUp"
          ? "previous"
          : !fromSearch && e.key === "Home"
            ? "first"
            : !fromSearch && e.key === "End"
              ? "last"
              : null;
    if (to) {
      e.preventDefault();
      move(to);
    } else if (e.key === "Enter" && highlighted && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onAdd([highlighted]);
    } else if (!fromSearch && e.key === " " && highlighted) {
      e.preventDefault();
      toggle(highlighted.id);
    }
  };

  const addLabel =
    tickedItems.length === 0
      ? "Add finding"
      : `Add ${tickedItems.length} ${tickedItems.length === 1 ? "finding" : "findings"}`;
  const problem = editing ? entryProblem(editing.draft) : null;
  const queryOrFilters = !!filters.query.trim() || hasFilters(filters);

  return (
    <Dialog open onClose={onClose} width={1080} bare>
      <div className="flex h-[calc(100dvh-2rem)] min-h-0 flex-col sm:h-[calc(100dvh-4rem)]">
        <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-2.5">
          <h2 className="text-[15px] font-semibold leading-6">Library</h2>
          <label className="flex h-control min-w-0 flex-1 items-center gap-2 rounded-control border border-line-strong bg-surface-1 px-2.5 transition-colors duration-(--dur-press) focus-within:outline-2 focus-within:-outline-offset-1 focus-within:outline-accent hover:border-line-hover max-sm:order-last max-sm:basis-full sm:max-w-[420px]">
            <Search aria-hidden="true" className="size-4 shrink-0 text-ink-faint" />
            <input
              data-autofocus
              value={filters.query}
              onChange={(e) => {
                set({ query: e.target.value });
                setHighlightId(null);
              }}
              onKeyDown={(e) => onListKey(e, true)}
              placeholder="Search by name, CWE or tag"
              spellCheck={false}
              autoComplete="off"
              aria-label="Search the library"
              aria-controls="library-results"
              aria-activedescendant={highlighted ? `library-option-${highlighted.id}` : undefined}
              disabled={!!editing}
              className="h-full min-w-0 flex-1 bg-transparent text-ui text-ink outline-none placeholder:text-ink-faint"
            />
          </label>
          <div className="ml-auto flex items-center gap-1">
            {filters.source === "Mine" && !editing ? (
              <>
                <Button size="sm" icon={<Plus />} onClick={newEntry}>
                  New entry
                </Button>
                <Menu
                  align="end"
                  width={200}
                  trigger={({ toggle: open, ref, open: isOpen }) => (
                    <IconButton
                      ref={ref}
                      label="Import or export"
                      onClick={open}
                      aria-expanded={isOpen}
                    >
                      <MoreHorizontal />
                    </IconButton>
                  )}
                  items={[
                    {
                      value: "import",
                      label: "Import",
                      hint: "Merge entries from a file",
                      icon: <Upload />,
                    },
                    {
                      value: "export",
                      label: "Export",
                      hint: "Your entries as one file",
                      icon: <Download />,
                    },
                  ]}
                  onSelect={(v) => (v === "import" ? fileInput.current?.click() : exportFile())}
                />
              </>
            ) : null}
            <IconButton label="Close library" onClick={onClose}>
              <X />
            </IconButton>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void importFile(file);
            }}
          />
        </header>

        <div
          inert={!!editing}
          className={cx(
            "shrink-0 transition-opacity duration-(--dur-menu)",
            editing && "opacity-50",
          )}
        >
          <div className="h-10 overflow-x-auto border-b border-line px-4 [scrollbar-width:none]">
            <Tabs
              id="library-kind"
              label="Kind of test"
              value={filters.kind}
              onChange={(kind) => {
                set({ kind });
                setHighlightId(null);
              }}
              tabs={(["All", ...LIBRARY_KINDS] as const).map((k) => ({
                value: k,
                label: k,
                badge: (
                  <span className="text-small font-normal tabular-nums text-ink-faint">
                    {counts.get(k) ?? 0}
                  </span>
                ),
              }))}
              className="w-max"
            />
          </div>
          <div className="flex h-10 items-center gap-0.5 overflow-x-auto border-b border-line px-2.5 [scrollbar-width:none]">
            <Menu
              value={filters.severity}
              items={(["Any", ...SEVERITIES] as const).map((s) => ({ value: s, label: s }))}
              onSelect={(severity) => set({ severity })}
              trigger={({ toggle: open, ref, open: isOpen }) => (
                <SelectButton
                  ref={ref}
                  open={isOpen}
                  onClick={open}
                  label={<FilterLabel name="Severity" value={filters.severity} />}
                />
              )}
            />
            <Menu
              value={filters.category}
              width={240}
              items={(["Any", ...categories] as const).map((c) => ({ value: c, label: c }))}
              onSelect={(category) => set({ category })}
              trigger={({ toggle: open, ref, open: isOpen }) => (
                <SelectButton
                  ref={ref}
                  open={isOpen}
                  onClick={open}
                  label={<FilterLabel name="Category" value={filters.category} />}
                />
              )}
            />
            <Menu
              value={filters.source}
              items={SOURCES.map((s) => ({
                value: s,
                label: s,
                detail: s === "Mine" ? String(ownCount) : undefined,
              }))}
              onSelect={(source) => set({ source })}
              trigger={({ toggle: open, ref, open: isOpen }) => (
                <SelectButton
                  ref={ref}
                  open={isOpen}
                  onClick={open}
                  label={<FilterLabel name="Source" value={filters.source} />}
                />
              )}
            />
            {hasFilters(filters) ? (
              <button
                type="button"
                onClick={clearFilters}
                className="h-control-sm shrink-0 rounded-control px-2 text-ui text-accent transition-colors duration-(--dur-press) hover:bg-hover"
              >
                Clear filters
              </button>
            ) : null}
            <p
              className="ml-auto shrink-0 pl-3 pr-1.5 text-small tabular-nums text-ink-faint"
              aria-live="polite"
            >
              {results.length} of {items.length}
            </p>
          </div>
        </div>

        <div className="flex min-h-0 flex-1">
          <div
            inert={!!editing}
            className={cx(
              "flex min-h-0 shrink-0 flex-col border-line max-md:w-full md:w-[360px] md:border-r",
              reading && "max-md:hidden",
              editing && "opacity-50",
            )}
          >
            <TabPanel
              id="library-kind"
              value={filters.kind}
              current={filters.kind}
              className="flex min-h-0 flex-1 flex-col"
            >
              {results.length === 0 ? (
                <div className="p-4">
                  {mine.entries !== null && filters.source === "Mine" && ownCount === 0 ? (
                    <EmptyState
                      title="No entries of your own yet"
                      actions={
                        <>
                          <Button size="sm" icon={<Plus />} onClick={newEntry}>
                            New entry
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={<Upload />}
                            onClick={() => fileInput.current?.click()}
                          >
                            Import
                          </Button>
                        </>
                      }
                    >
                      Save a finding to the library from its menu to keep your wording here.
                    </EmptyState>
                  ) : (
                    <EmptyState
                      title="No finding matches"
                      actions={
                        <>
                          {queryOrFilters ? (
                            <Button
                              size="sm"
                              onClick={() =>
                                setFilters((f) => ({ ...f, ...NO_FILTERS, query: "" }))
                              }
                            >
                              Clear filters
                            </Button>
                          ) : null}
                          <Button size="sm" variant="ghost" onClick={onBlank}>
                            Start a blank finding
                          </Button>
                        </>
                      }
                    />
                  )}
                </div>
              ) : (
                <div
                  ref={list}
                  id="library-results"
                  role="listbox"
                  aria-label="Library entries"
                  aria-multiselectable="true"
                  aria-activedescendant={
                    highlighted ? `library-option-${highlighted.id}` : undefined
                  }
                  tabIndex={0}
                  onKeyDown={(e) => onListKey(e, false)}
                  className="min-h-0 flex-1 overflow-y-auto p-1.5 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                >
                  {results.map((item) => (
                    <Row
                      key={item.id}
                      item={item}
                      highlighted={item.id === highlighted?.id}
                      ticked={ticked.includes(item.id)}
                      inReport={inReport.has(item.title.trim().toLowerCase())}
                      onHighlight={() => {
                        setHighlightId(item.id);
                        setReading(true);
                      }}
                      onToggle={() => toggle(item.id)}
                      onAdd={() => onAdd([item])}
                    />
                  ))}
                </div>
              )}
            </TabPanel>
          </div>

          <section
            aria-label={editing ? "Edit entry" : "Entry preview"}
            className={cx("min-w-0 flex-1 flex-col", reading ? "flex" : "max-md:hidden md:flex")}
          >
            {editing ? (
              // biome-ignore lint/a11y/noStaticElementInteractions: Escape leaves the editor before it closes the library
              <div
                className="min-h-0 flex-1 overflow-y-auto"
                onKeyDown={(e) => {
                  if (e.key === "Escape" && !e.defaultPrevented) {
                    e.preventDefault();
                    setEditing(null);
                  }
                }}
              >
                <div className="mx-auto max-w-column px-5 pb-10 pt-5 sm:px-8">
                  <h3 className="mb-4 text-[15px] font-semibold leading-6">
                    {editing.isNew ? "New entry" : "Edit entry"}
                  </h3>
                  <EntryForm
                    key={editing.draft.id}
                    entry={editing.draft}
                    autoFocus
                    onChange={(patch) =>
                      setEditing((e) => (e ? { ...e, draft: { ...e.draft, ...patch } } : e))
                    }
                  />
                </div>
              </div>
            ) : highlighted ? (
              <EntryPreview
                item={highlighted}
                inReport={inReport.has(highlighted.title.trim().toLowerCase())}
                onBack={() => setReading(false)}
                onEdit={() =>
                  highlighted.source === "mine" &&
                  setEditing({ draft: highlighted.entry, isNew: false })
                }
                onDuplicate={() => void duplicate(highlighted)}
                onDelete={() => highlighted.source === "mine" && void remove(highlighted.entry)}
              />
            ) : null}
          </section>
        </div>

        <footer
          className={cx(
            "flex shrink-0 items-center gap-2 border-t border-line px-4 py-2.5",
            // A phone's list step has nothing to add until an entry is ticked or opened.
            !editing && tickedItems.length === 0 && !reading && "max-md:hidden",
          )}
        >
          {editing ? (
            <>
              <p className="mr-auto min-w-0 truncate text-small text-ink-muted">{problem}</p>
              <Button variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                icon={<Check />}
                disabled={!!problem}
                onClick={() => void saveDraft()}
              >
                Save entry
              </Button>
            </>
          ) : (
            <>
              <div className="mr-auto flex min-w-0 items-center gap-1">
                {tickedItems.length > 0 ? (
                  <>
                    <span className="text-ui text-ink">{tickedItems.length} selected</span>
                    <Button size="sm" variant="ghost" onClick={() => setTicked([])}>
                      Clear
                    </Button>
                  </>
                ) : (
                  <p className="truncate text-small text-ink-faint max-md:hidden">
                    Space ticks an entry, Enter adds the highlighted one.
                  </p>
                )}
              </div>
              <Button variant="ghost" onClick={onClose} className="max-sm:hidden">
                Cancel
              </Button>
              <Button
                variant="primary"
                icon={<Plus />}
                disabled={tickedItems.length === 0 && !highlighted}
                onClick={add}
              >
                {addLabel}
              </Button>
            </>
          )}
        </footer>
      </div>
    </Dialog>
  );
}

function FilterLabel({ name, value }: { name: string; value: string }) {
  const set = value !== "Any" && value !== "All";
  return (
    <span className="whitespace-nowrap">
      <span className="text-ink-muted">{name}:</span>{" "}
      <span className={cx(set && "font-medium text-accent")}>{value}</span>
    </span>
  );
}

/** One entry in the list: a box to tick it, its title and place, and its score. */
function Row({
  item,
  highlighted,
  ticked,
  inReport,
  onHighlight,
  onToggle,
  onAdd,
}: {
  item: LibraryItem;
  highlighted: boolean;
  ticked: boolean;
  inReport: boolean;
  onHighlight: () => void;
  onToggle: () => void;
  onAdd: () => void;
}) {
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the listbox around it takes the keys
    <div
      id={`library-option-${item.id}`}
      data-id={item.id}
      role="option"
      aria-selected={ticked}
      // The listbox holds the focus and points at the highlighted option.
      tabIndex={-1}
      onClick={onHighlight}
      onDoubleClick={onAdd}
      className={cx(
        "group flex cursor-default items-start gap-2 rounded-control px-1.5 py-1.5 transition-colors duration-(--dur-press)",
        highlighted ? "bg-press" : "hover:bg-hover",
      )}
    >
      {/* A pointer shortcut for Space on the option. */}
      <span
        aria-hidden="true"
        data-tick
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        onDoubleClick={(e) => e.stopPropagation()}
        className="flex size-5 shrink-0 cursor-pointer items-center justify-center"
      >
        <span
          className={cx(
            "flex size-4 items-center justify-center rounded-[4px] border transition-colors duration-(--dur-press)",
            ticked
              ? "border-accent bg-accent text-ink-inverse"
              : "border-line-strong bg-surface-1 group-hover:border-line-hover",
          )}
        >
          {ticked ? <Check className="size-3" strokeWidth={3} /> : null}
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ui text-ink">{item.title || "Untitled entry"}</span>
        <span className="flex min-w-0 items-center gap-1.5 text-small text-ink-faint">
          <span className="truncate">{[item.kind, item.category].filter(Boolean).join(" · ")}</span>
          {item.source === "mine" ? <Badge>Mine</Badge> : null}
          {inReport ? <Badge>In report</Badge> : null}
        </span>
      </span>
      <span
        className={cx(
          "mt-0.5 shrink-0 font-mono text-small font-semibold tabular-nums",
          item.score && SEVERITY_CLASS[item.score.severity].text,
        )}
      >
        {item.score ? formatScore(item.score.score) : ""}
      </span>
    </div>
  );
}
