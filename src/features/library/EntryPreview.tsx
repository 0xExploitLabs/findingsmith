import { ChevronLeft, Copy, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useMemo } from "react";
import type { CustomEntry } from "../../data/myLibrary";
import { formatScore } from "../../domain/cvss";
import { splitSections } from "../../markdown/sections";
import {
  Badge,
  Button,
  cx,
  IconButton,
  Menu,
  SEVERITY_CLASS,
  SeverityBadge,
} from "../../ui/primitives";
import { Preview } from "../editor/Preview";
import { type LibraryItem, placeOf } from "./items";

/**
 * The highlighted entry as a finding added from it will read: where it sits,
 * its title, rating and the sections that have text, in the write-up's type.
 */
export function EntryPreview({
  item,
  inReport,
  onBack,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  item: LibraryItem;
  inReport: boolean;
  onBack: () => void;
  onEdit: (entry: CustomEntry) => void;
  onDuplicate: () => void;
  onDelete: (entry: CustomEntry) => void;
}) {
  // The empty "Steps to reproduce" a built-in entry leaves for the tester is not shown.
  const text = useMemo(
    () =>
      splitSections(item.body)
        .map((s) => (s.title ? `## ${s.title}\n\n${s.markdown}` : s.markdown))
        .join("\n\n"),
    [item.body],
  );
  const where = [...placeOf(item), item.cwe].filter(Boolean);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <article className="mx-auto max-w-column px-5 pb-10 pt-4 sm:px-8 sm:pt-6">
        <button
          type="button"
          onClick={onBack}
          className="-ml-2 mb-3 flex h-control-sm items-center gap-1 rounded-control pl-1 pr-2 text-ui text-ink-muted transition-colors duration-(--dur-press) hover:bg-hover hover:text-ink md:hidden"
        >
          <ChevronLeft className="size-4" />
          All entries
        </button>
        <div className="flex min-h-control-sm items-center gap-2">
          <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 text-small text-ink-muted">
            {where.map((part, i) => (
              <span key={part} className={cx(part === item.cwe && "font-mono")}>
                {i > 0 ? <span className="mr-1.5 text-ink-faint">/</span> : null}
                {part}
              </span>
            ))}
            {item.source === "mine" ? <Badge className="ml-1">Mine</Badge> : null}
            {inReport ? <Badge className="ml-1">In report</Badge> : null}
          </p>
          {item.source === "builtin" ? (
            <Button size="sm" icon={<Copy />} onClick={onDuplicate}>
              Duplicate to my library
            </Button>
          ) : (
            <>
              <Button size="sm" icon={<Pencil />} onClick={() => onEdit(item.entry)}>
                Edit
              </Button>
              <Menu
                align="end"
                width={180}
                trigger={({ toggle, ref, open }) => (
                  <IconButton ref={ref} label="Entry actions" onClick={toggle} aria-expanded={open}>
                    <MoreHorizontal />
                  </IconButton>
                )}
                items={[
                  { value: "duplicate", label: "Duplicate", icon: <Copy /> },
                  { value: "delete", label: "Delete entry", icon: <Trash2 />, danger: true },
                ]}
                onSelect={(v) => (v === "duplicate" ? onDuplicate() : onDelete(item.entry))}
              />
            </>
          )}
        </div>
        <h2 className="mt-2 text-title text-balance">{item.title || "Untitled entry"}</h2>
        {item.score ? (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
            <SeverityBadge severity={item.score.severity} />
            <span
              className={cx(
                "font-mono text-ui font-semibold tabular-nums",
                SEVERITY_CLASS[item.score.severity].text,
              )}
            >
              {formatScore(item.score.score)}
            </span>
            <span className="break-all font-mono text-small text-ink-faint">{item.vector}</span>
          </div>
        ) : null}
        {text ? (
          <Preview source={text} className="prose-doc mt-6" />
        ) : (
          <p className="mt-6 text-ui text-ink-muted">This entry has no text yet.</p>
        )}
      </article>
    </div>
  );
}
