import {
  BookOpen,
  CornerDownLeft,
  FileDown,
  FilePlus2,
  FileText,
  FolderOpen,
  Hash,
  LayoutDashboard,
  PanelLeft,
  PanelRight,
  Search,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { rate } from "../../domain/severity";
import type { Finding } from "../../domain/types";
import { cx, Dialog, Kbd, SeverityLabel } from "../../ui/primitives";
import { fuzzyFilter } from "./fuzzy";

export interface SwitcherAction {
  id: string;
  label: string;
  icon: ReactNode;
  /** The command's keyboard shortcut, as it is written: "Ctrl Alt N". */
  shortcut?: string;
  run: () => void;
}

interface Entry {
  id: string;
  label: string;
  /** Extra text the query may match, such as a finding's ID. */
  keywords?: string;
  detail?: ReactNode;
  icon: ReactNode;
  run: () => void;
}

/**
 * Jump to any finding or section of the report, or run a command, from the
 * keyboard: opened with Ctrl+K (Cmd+K on macOS), as in Obsidian's quick switcher.
 */
export function QuickSwitcher({
  open,
  onClose,
  findings,
  refs,
  sections,
  onOpenFinding,
  onOpenSection,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  findings: Finding[];
  refs: Map<string, string>;
  /** The `##` sections of the report's text. */
  sections: string[];
  onOpenFinding: (f: Finding) => void;
  onOpenSection: (title: string) => void;
  actions: SwitcherAction[];
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
    }
  }, [open]);

  const entries = useMemo<Entry[]>(() => {
    const found: Entry[] = [...findings]
      .sort((a, b) =>
        (refs.get(a.id) ?? "").localeCompare(refs.get(b.id) ?? "", undefined, { numeric: true }),
      )
      .map((f) => ({
        id: f.id,
        label: f.title || "Untitled finding",
        keywords: refs.get(f.id),
        detail: <span className="font-mono text-small text-ink-faint">{refs.get(f.id)}</span>,
        icon: <SeverityLabel severity={rate(f).severity} bare className="w-4 justify-center" />,
        run: () => onOpenFinding(f),
      }));
    const parts: Entry[] = sections.map((title, i) => ({
      id: `section-${i}`,
      label: title,
      keywords: "report section",
      detail: <span className="text-small text-ink-faint">Report details</span>,
      icon: <Hash />,
      run: () => onOpenSection(title),
    }));
    const commands: Entry[] = actions.map((a) => ({
      ...a,
      detail: a.shortcut ? <Kbd>{a.shortcut}</Kbd> : undefined,
    }));
    return fuzzyFilter(
      [...found, ...parts, ...commands],
      query,
      (e) => `${e.label} ${e.keywords ?? ""}`,
    );
  }, [findings, refs, sections, actions, query, onOpenFinding, onOpenSection]);

  const choose = (e: Entry | undefined) => {
    if (!e) return;
    onClose();
    e.run();
  };

  return (
    <Dialog open={open} onClose={onClose} width={560} bare palette label="Search">
      <div className="flex items-center gap-2.5 border-b border-line px-3.5">
        <Search className="size-4 shrink-0 text-ink-faint" />
        <input
          data-autofocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, entries.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              choose(entries[active]);
            }
          }}
          placeholder="Jump to a finding or a section, or run a command"
          aria-label="Search findings and commands"
          spellCheck={false}
          autoComplete="off"
          className="h-12 min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-ink-faint"
        />
      </div>
      <ul className="max-h-[380px] overflow-y-auto p-1" aria-label="Results">
        {entries.length === 0 ? (
          <li className="px-3 py-6 text-center text-ui text-ink-faint">Nothing matches.</li>
        ) : null}
        {entries.map((e, i) => (
          <li key={e.id}>
            <button
              type="button"
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(e)}
              className={cx(
                "flex h-8 w-full items-center gap-2.5 rounded-[4px] px-2.5 text-left text-ui [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-ink-muted",
                i === active && "bg-hover",
              )}
            >
              {e.icon}
              <span className="min-w-0 flex-1 truncate">{e.label}</span>
              {e.detail}
              {i === active ? (
                <CornerDownLeft aria-hidden="true" className="!size-3.5 !text-ink-faint" />
              ) : (
                <span aria-hidden="true" className="w-3.5" />
              )}
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-4 border-t border-line px-3.5 py-2 text-small text-ink-faint">
        <span>↑↓ to move</span>
        <span>Enter to open</span>
        <span>Esc to close</span>
      </div>
    </Dialog>
  );
}

export const SWITCHER_ICONS = {
  newFinding: <FilePlus2 />,
  library: <BookOpen />,
  export: <FileDown />,
  project: <LayoutDashboard />,
  details: <FileText />,
  projects: <FolderOpen />,
  sidebar: <PanelLeft />,
  rail: <PanelRight />,
};
