import { Check, Download, MoreHorizontal, Plus, Search, Upload, X } from "lucide-react";
import { type KeyboardEvent, useMemo, useRef, useState } from "react";
import { APP_NAME } from "../../brand";
import type { LibraryCategory } from "../../data/libraryEntry";
import {
  type CustomEntry,
  copyBuiltIn,
  copyCustom,
  createCustomEntry,
  entryProblem,
  libraryFile,
} from "../../data/myLibrary";
import { download } from "../../data/transfer";
import { Button, cx, Dialog, EmptyState, IconButton, Menu } from "../../ui/primitives";
import { TabPanel } from "../../ui/Tabs";
import { toast } from "../../ui/toast";
import { EntryForm } from "./EntryForm";
import { EntryPreview } from "./EntryPreview";
import { FilterBar } from "./FilterBar";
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
  type Source,
} from "./items";
import { Row } from "./LibraryRow";
import { useLibrary } from "./useLibrary";
import { useMyLibrary } from "./useMyLibrary";

/** Where the library opens: at one entry, in one category or source, or on everything. */
export interface LibraryStart {
  entryId?: string;
  category?: LibraryCategory;
  source?: Source;
}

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

  // The dialog opens at once, its search focused; the built-in entries follow.
  const library = useLibrary();
  const builtIn = useMemo(() => (library ?? []).map(builtInItem), [library]);
  const items = useMemo(
    () => [...(mine.entries ?? []).map(customItem), ...builtIn],
    [mine.entries, builtIn],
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

  const toggleTick = (id: string) =>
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
      toggleTick(highlighted.id);
    }
  };

  const addLabel =
    tickedItems.length === 0
      ? "Add finding"
      : `Add ${tickedItems.length} ${tickedItems.length === 1 ? "finding" : "findings"}`;
  const problem = editing ? entryProblem(editing.draft) : null;
  const queryOrFilters = !!filters.query.trim() || hasFilters(filters);

  return (
    <Dialog open onClose={onClose} width={1080} bare label="Library">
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
                  trigger={({ toggle, ref, open }) => (
                    <IconButton
                      ref={ref}
                      label="Import or export"
                      onClick={toggle}
                      aria-expanded={open}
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
          <FilterBar
            filters={filters}
            onChange={set}
            counts={counts}
            categories={categories}
            ownCount={ownCount}
            shown={results.length}
            total={items.length}
          />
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
              {library === null ? null : results.length === 0 ? (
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
                  className="min-h-0 flex-1 overflow-y-auto p-1.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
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
                      onToggle={() => toggleTick(item.id)}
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
                onEdit={(entry) => setEditing({ draft: entry, isNew: false })}
                onDuplicate={() => void duplicate(highlighted)}
                onDelete={(entry) => void remove(entry)}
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
